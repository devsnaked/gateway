import {
  memo,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type PointerEvent,
  type ReactNode,
} from "react";

import { clamp, easeInOut, easeOut, FLOW_AT, flowProgress } from "@/components/flow-canvas";
import { GlobeCanvas } from "@/components/globe-canvas";
import { RequestFlow, type FlowAnchorProps } from "@/components/request-flow";
import { continentAt, continentCenter, type ContinentId } from "@/lib/continents";
import { onFrame } from "@/lib/frame-loop";
import {
  angleBetween,
  facing,
  GLOBE_CAMERA,
  project,
  rotate,
  rotationMatrix,
  slerp,
  toDir,
  type GlobeView,
  type Vec3,
} from "@/lib/globe";
import { FLOW_DURATION, LIVE_REGION_BY_NAME, type LiveEvent, type LiveFlow } from "@/lib/live-activity";
import type { LiveStore } from "@/lib/live-store";
import { PARTNER_LOCATIONS, requestRoute, SERVER_LOCATIONS } from "@/lib/partners";
import { cn } from "@/lib/utils";
import { loadBorders, type ContinentBorders } from "@/lib/world-borders";
import { gridToLatLng, projectToGrid } from "@/lib/world-map";

/** Raio do globo em fração do menor lado do contêiner, e quanto ele cresce com um continente tocado. */
const RADIUS = 0.44;
const FOCUS_ZOOM = 1.18;
/** Rotação automática (rad/s, para o leste) e quanto tempo ela espera depois de um gesto (ms). */
const AUTO_SPEED = 0.06;
const AUTO_RESUME_MS = 2_500;
/** Inércia do arrasto: a velocidade cai pela metade a cada ~`INERTIA_MS`. */
const INERTIA_MS = 320;
/** Constante de tempo da câmera indo até o continente tocado (ms). */
const FOCUS_MS = 260;
/** Abaixo disso (px) um toque é toque, não arrasto. */
const TAP_SLOP = 6;
/** Inclinação máxima (rad): o globo não vira de cabeça para baixo. */
const MAX_PITCH = 1.2;
/** Amostras por trecho de arco e altura dos arcos (fração do raio: base + o quanto cresce com a distância). */
const ARC_SAMPLES = 32;
const ARC_LIFT = { base: 0.04, perAngle: 0.28 };
/** Tamanhos na tela (px): partícula, anéis e marcadores. */
const DOT = { core: 2.2, halo: 5.5 };
const RING = { from: 2, grow: 16 };
const MARKER = 2.6;
/** Duração dos anéis (ms). */
const RING_MS = 650;

/**
 * Fronteiras do continente tocado (como no desktop): esperam o giro assentar, se revelam linha a linha em ~1,4 s e
 * somem em ~0,3 s ao soltar; o mesmo traço para países e estados, um pouco mais forte que no desktop porque os pontos
 * da terra no globo são maiores e mais densos.
 */
const BORDER = { delay: 350, reveal: 1_400, fade: 300, width: 1, alpha: { light: 0.55, dark: 0.45 } };

/**
 * Fronteiras de um continente na esfera: cada segmento com as duas direções e o ponto da revelação (as linhas entram
 * em sequência, cada uma do começo ao fim). Os dados vêm na grade do mapa plano e passam para lat/lng pela inversa da
 * projeção, uma vez por continente.
 */
function borderSegments({ countries, states }: ContinentBorders) {
  const lines = [...countries, ...states];
  const total = lines.reduce((sum, line) => sum + Math.max(0, line.length / 2 - 1), 0);
  const data = new Float32Array(total * 7);
  let o = 0;
  const dir = (line: number[], k: number) => {
    const { lat, lng } = gridToLatLng(line[k], line[k + 1]);
    return toDir(lat, lng);
  };
  lines.forEach((line, i) => {
    const start = (i / Math.max(1, lines.length)) * 0.5;
    let length = 0;
    for (let j = 2; j < line.length; j += 2) length += Math.hypot(line[j] - line[j - 2], line[j + 1] - line[j - 1]);
    let walked = 0;
    let a = dir(line, 0);
    for (let j = 2; j < line.length; j += 2) {
      const b = dir(line, j);
      walked += Math.hypot(line[j] - line[j - 2], line[j + 1] - line[j - 1]);
      data.set([...a, ...b, start + 0.45 * (length > 0 ? walked / length : 0)], o);
      o += 7;
      a = b;
    }
  });
  return data;
}

/** Um fluxo em andamento no globo: a transação e as direções da cidade, do cliente e do servidor. */
type GlobeFlow = { flow: LiveFlow; from: Vec3; client: Vec3; server: Vec3 };

// clientes/parceiros e servidores na esfera (desenhados como marcadores pequenos)
const PARTNER_DIRS = PARTNER_LOCATIONS.map((location) => ({ kind: location.kind, dir: toDir(location.lat, location.lng) }));
const SERVER_DIRS = SERVER_LOCATIONS.map((location) => toDir(location.lat, location.lng));

/** Visibilidade 0..1 de um ponto rotacionado: some atrás da esfera (com uma borda suave). */
const frontness = (z: number) => clamp((z + 0.02) / 0.22);

/**
 * Âncora numa cidade do globo: acompanha a rotação a cada quadro (posição na tela) e some quando a cidade passa para
 * trás. O conteúdo se posiciona a partir dela (como a `WaveAnchor` do mapa plano).
 */
function GlobeAnchor({ dir, view, ref, className, children }: FlowAnchorProps & { dir: Vec3; view: GlobeView }) {
  const outer = useRef<HTMLSpanElement>(null);
  // posiciona já na montagem (o tooltip mede a âncora para não sair da tela) e depois a cada quadro
  useLayoutEffect(() => {
    const place = () => {
      const element = outer.current;
      if (!element) return;
      const p = rotate(view.matrix, dir);
      const screen = project(view, p);
      element.style.transform = `translate(${screen.x}px, ${screen.y}px)`;
      element.style.opacity = String(frontness(p[2]));
    };
    place();
    return onFrame("write", place);
  }, [dir, view]);
  return (
    <span ref={outer} className={cn("absolute top-0 left-0 size-0 will-change-transform", className)}>
      <span ref={ref} className="absolute size-0">
        {children}
      </span>
    </span>
  );
}

type LiveGlobeProps = {
  /** Estado ao vivo: os fluxos (assinados aqui) e o calor das regiões (lido pelo canvas). */
  store: LiveStore;
  /** Conteúdo do tooltip de uma transação (já traduzido pela página): em processamento ou com o resultado. */
  renderTooltip: (event: LiveEvent, resolved: boolean) => ReactNode;
  /** Chamado quando a resposta de sucesso de um fluxo com tooltip volta à cidade, com a posição dela na tela. */
  onFlowEnd?: (event: LiveEvent, from: { x: number; y: number }) => void;
  label: string;
  className?: string;
  style?: CSSProperties;
};

/**
 * Globo 3D da home no celular (no lugar do mapa plano): a terra de pontos girando devagar para o leste, arrastável com
 * inércia; tocar num continente gira o globo até ele e o acende, tocar no oceano solta. Cada transação em fluxo mostra
 * o caminho da requisição à API em arcos que saem da superfície (cidade → cliente → servidor e a resposta de volta),
 * com o mesmo tooltip de intent do mapa plano. Tudo anima no relógio único (`frame-loop`).
 */
export const LiveGlobe = memo(function LiveGlobe({ store, renderTooltip, onFlowEnd, label, className, style }: LiveGlobeProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const flows = useSyncExternalStore(store.subscribe, () => store.flows);
  // começa olhando para o Brasil
  const [view] = useState<GlobeView>(() => {
    const start = facing(-14, -52);
    return { ...start, cx: 0, cy: 0, radius: 0, matrix: rotationMatrix({ ...start, cx: 0, cy: 0, radius: 0, matrix: new Float32Array(9) }) };
  });
  const [focus, setFocus] = useState<ContinentId | null>(null);
  const focusRef = useRef(focus);
  focusRef.current = focus;
  const gesture = useRef({ dragging: false, moved: 0, lastX: 0, lastY: 0, vx: 0, vy: 0, lastInput: -Infinity });

  // rota e início de cada fluxo: sorteada uma vez por transação; o início é o primeiro quadro em que ele aparece
  const routes = useRef(new Map<number, { client: Vec3; server: Vec3 }>());
  const [starts] = useState(() => new Map<number, number>());
  for (const id of routes.current.keys()) {
    if (flows.some((flow) => flow.id === id)) continue;
    routes.current.delete(id);
    starts.delete(id);
  }
  const active: GlobeFlow[] = flows.flatMap((flow) => {
    const region = LIVE_REGION_BY_NAME[flow.region];
    if (!region) return [];
    if (!routes.current.has(flow.id)) {
      const route = requestRoute(projectToGrid(region.lat, region.lng));
      routes.current.set(flow.id, { client: toDir(route.client.lat, route.client.lng), server: toDir(route.server.lat, route.server.lng) });
    }
    const route = routes.current.get(flow.id)!;
    return [{ flow, from: toDir(region.lat, region.lng), ...route }];
  });
  const activeRef = useRef(active);
  activeRef.current = active;

  useEffect(() => {
    const root = rootRef.current;
    const overlay = overlayRef.current;
    const ctx = overlay?.getContext("2d");
    if (!root || !overlay || !ctx) return;
    const size = { width: 0, height: 0, dpr: 1 };
    const measure = () => {
      size.width = root.clientWidth;
      size.height = root.clientHeight;
      size.dpr = Math.min(window.devicePixelRatio || 1, 2);
      overlay.width = Math.round(size.width * size.dpr);
      overlay.height = Math.round(size.height * size.dpr);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    measure();

    // câmera: rotação automática, inércia do arrasto e ida até o continente tocado
    let zoom = 1;
    const stopUpdate = onFrame("update", (now, dt) => {
      const g = gesture.current;
      const continent = focusRef.current;
      if (continent) {
        const target = continentCenter(continent);
        const goal = facing(target.lat, target.lng);
        const k = 1 - Math.exp(-dt / FOCUS_MS);
        // menor caminho em torno do globo
        const dyaw = ((((goal.yaw - view.yaw) % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI)) - Math.PI;
        if (!g.dragging) {
          view.yaw += dyaw * k;
          view.pitch += (Math.min(MAX_PITCH, goal.pitch) - view.pitch) * k;
        }
      } else if (!g.dragging) {
        // inércia, e depois de um tempo sem gesto a rotação automática volta
        const decay = Math.pow(0.5, dt / INERTIA_MS);
        g.vx *= decay;
        g.vy *= decay;
        view.yaw += g.vx * dt;
        view.pitch = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, view.pitch + g.vy * dt));
        if (now - g.lastInput > AUTO_RESUME_MS) view.yaw -= (AUTO_SPEED * dt) / 1000;
      }
      zoom += ((continent ? FOCUS_ZOOM : 1) - zoom) * (1 - Math.exp(-dt / FOCUS_MS));
      view.cx = size.width / 2;
      view.cy = size.height / 2;
      view.radius = Math.min(size.width, size.height) * RADIUS * zoom;
      view.matrix = rotationMatrix(view);
      for (const { flow } of activeRef.current) if (!starts.has(flow.id)) starts.set(flow.id, now);
    });

    // camada 2D: brilho da atmosfera, marcadores e os arcos, partículas e anéis dos fluxos
    const colors = { primary: "", positive: "", negative: "", at: -Infinity };
    // fronteiras: dados por continente (carregados no primeiro toque em cada um), segmentos na esfera e revelação
    const borderCache: Partial<Record<ContinentId, Float32Array>> = {};
    const borderLoading = new Set<ContinentId>();
    const border = { continent: null as ContinentId | null, since: 0, fade: 0 };
    const stopDraw = onFrame("write", (now, dt) => {
      const { dpr } = size;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, overlay.width, overlay.height);
      if (!view.radius) return;
      if (now - colors.at > 1000) {
        const css = getComputedStyle(document.documentElement);
        colors.primary = css.getPropertyValue("--primary").trim();
        colors.positive = css.getPropertyValue("--positive").trim();
        colors.negative = css.getPropertyValue("--negative").trim();
        colors.at = now;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.lineCap = "round";

      // atmosfera: um halo fino em volta da esfera
      const halo = ctx.createRadialGradient(view.cx, view.cy, view.radius * 0.98, view.cx, view.cy, view.radius * 1.14);
      halo.addColorStop(0, colors.primary);
      halo.addColorStop(1, "transparent");
      ctx.globalAlpha = 0.14;
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(view.cx, view.cy, view.radius * 1.14, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;

      // fronteiras do continente tocado: só os segmentos de frente, até o ponto da revelação
      const continent = focusRef.current;
      if (continent && !borderCache[continent] && !borderLoading.has(continent)) {
        borderLoading.add(continent);
        void loadBorders(continent).then((data) => {
          borderCache[continent] = borderSegments(data);
        });
      }
      if (continent && borderCache[continent] && border.continent !== continent) {
        border.continent = continent;
        border.since = now;
      }
      border.fade = continent ? Math.min(1, border.fade + dt / 120) : Math.max(0, border.fade - dt / BORDER.fade);
      const segments = border.continent ? borderCache[border.continent] : undefined;
      if (segments && border.fade > 0) {
        const reveal = clamp((now - border.since - BORDER.delay) / BORDER.reveal);
        const dark = document.documentElement.classList.contains("dark");
        ctx.strokeStyle = colors.primary;
        ctx.lineWidth = BORDER.width;
        ctx.globalAlpha = BORDER.alpha[dark ? "dark" : "light"] * border.fade;
        ctx.beginPath();
        // rotação e projeção inline (milhares de segmentos por quadro: nada de vetores novos)
        const m = view.matrix;
        const screen = (x: number, y: number, z: number, axis: 0 | 1) => {
          const rx = m[0] * x + m[3] * y + m[6] * z;
          const ry = m[1] * x + m[4] * y + m[7] * z;
          const rz = m[2] * x + m[5] * y + m[8] * z;
          const scale = GLOBE_CAMERA / (GLOBE_CAMERA - rz);
          return axis === 0 ? view.cx + rx * view.radius * scale : view.cy - ry * view.radius * scale;
        };
        for (let o = 0; o < segments.length; o += 7) {
          if (segments[o + 6] > reveal) continue;
          const az = m[2] * segments[o] + m[5] * segments[o + 1] + m[8] * segments[o + 2];
          const bz = m[2] * segments[o + 3] + m[5] * segments[o + 4] + m[8] * segments[o + 5];
          if (az < 0.02 || bz < 0.02) continue;
          ctx.moveTo(screen(segments[o], segments[o + 1], segments[o + 2], 0), screen(segments[o], segments[o + 1], segments[o + 2], 1));
          ctx.lineTo(screen(segments[o + 3], segments[o + 4], segments[o + 5], 0), screen(segments[o + 3], segments[o + 4], segments[o + 5], 1));
        }
        ctx.stroke();
        ctx.globalAlpha = 1;
      } else if (!continent && border.fade === 0) {
        // soltou: o próximo toque revela de novo, mesmo que seja o mesmo continente
        border.continent = null;
      }

      // marcadores: clientes (cheios), parceiros (vazados) e servidores (quadrados)
      ctx.lineWidth = 1;
      for (const { kind, dir } of PARTNER_DIRS) {
        const p = rotate(view.matrix, dir);
        const alpha = frontness(p[2]);
        if (alpha <= 0) continue;
        const s = project(view, p);
        ctx.globalAlpha = alpha * 0.9;
        ctx.beginPath();
        ctx.arc(s.x, s.y, MARKER, 0, Math.PI * 2);
        if (kind === "client") {
          ctx.fillStyle = colors.primary;
          ctx.fill();
        } else {
          ctx.strokeStyle = colors.primary;
          ctx.stroke();
        }
      }
      for (const dir of SERVER_DIRS) {
        const p = rotate(view.matrix, dir);
        const alpha = frontness(p[2]);
        if (alpha <= 0) continue;
        const s = project(view, p);
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = colors.primary;
        ctx.strokeRect(s.x - MARKER * 1.5, s.y - MARKER * 1.5, MARKER * 3, MARKER * 3);
      }

      // um trecho de arco entre duas direções, de t0 a t1, elevado acima da superfície (pula o que está atrás)
      const leg = (a: Vec3, b: Vec3, t0: number, t1: number) => {
        if (t1 <= t0) return;
        const lift = ARC_LIFT.base + (ARC_LIFT.perAngle * angleBetween(a, b)) / Math.PI;
        const steps = Math.max(2, Math.ceil(ARC_SAMPLES * (t1 - t0)));
        ctx.beginPath();
        let drawing = false;
        for (let i = 0; i <= steps; i++) {
          const t = t0 + ((t1 - t0) * i) / steps;
          const p = rotate(view.matrix, slerp(a, b, t));
          const s = project(view, p, lift * Math.sin(Math.PI * t));
          const visible = s.z >= 0 || Math.hypot(s.x - view.cx, s.y - view.cy) > view.radius;
          if (!visible) {
            drawing = false;
            continue;
          }
          if (drawing) ctx.lineTo(s.x, s.y);
          else ctx.moveTo(s.x, s.y);
          drawing = true;
        }
        ctx.stroke();
      };
      // ponto de um trecho de arco em t (para a partícula)
      const pointOn = (a: Vec3, b: Vec3, t: number) => {
        const lift = ARC_LIFT.base + (ARC_LIFT.perAngle * angleBetween(a, b)) / Math.PI;
        const p = rotate(view.matrix, slerp(a, b, t));
        return project(view, p, lift * Math.sin(Math.PI * t));
      };

      for (const { flow, from, client, server } of activeRef.current) {
        const start = starts.get(flow.id);
        if (start === undefined) continue;
        const elapsed = now - start;
        if (elapsed < 0 || elapsed > FLOW_DURATION) continue;
        const response = flow.status === "succeeded" ? colors.positive : colors.negative;
        const toClient = easeInOut(flowProgress(elapsed, "toClient"));
        const toServer = easeInOut(flowProgress(elapsed, "toServer"));
        const backToClient = easeInOut(flowProgress(elapsed, "backToClient"));
        const backToUser = easeInOut(flowProgress(elapsed, "backToUser"));
        const fade = 1 - easeOut(flowProgress(elapsed, "fade"));

        // ida (requisição, cor da marca) e volta (resposta, cor do resultado) pelo mesmo caminho
        ctx.strokeStyle = colors.primary;
        ctx.lineWidth = 1;
        ctx.globalAlpha = fade * 0.5;
        leg(from, client, 0, toClient);
        ctx.lineWidth = 1.25;
        ctx.globalAlpha = fade * 0.6;
        leg(client, server, 0, toServer);
        ctx.strokeStyle = response;
        ctx.globalAlpha = fade * 0.75;
        leg(client, server, 1 - backToClient, 1);
        ctx.lineWidth = 1;
        leg(from, client, 1 - backToUser, 1);

        // anéis: cliente quando a requisição chega, servidor processando, cidade quando a resposta volta
        const ring = (dir: Vec3, since: number, color: string) => {
          if (since <= 0 || since >= RING_MS) return;
          const p = rotate(view.matrix, dir);
          const alpha = frontness(p[2]);
          if (alpha <= 0) return;
          const s = project(view, p);
          const t = since / RING_MS;
          ctx.globalAlpha = fade * alpha * (1 - t);
          ctx.strokeStyle = color;
          ctx.lineWidth = 1.25;
          ctx.beginPath();
          ctx.arc(s.x, s.y, RING.from + easeOut(t) * RING.grow, 0, Math.PI * 2);
          ctx.stroke();
        };
        ring(client, elapsed - FLOW_AT.toServer, colors.primary);
        ring(server, elapsed - FLOW_AT.processing, colors.primary);
        ring(from, elapsed - FLOW_AT.result, response);

        // partícula: sai da cidade, percorre ida e volta e se apaga quando a resposta chega
        if (elapsed >= FLOW_AT.toClient && elapsed < FLOW_AT.result) {
          let s;
          if (toClient < 1) s = pointOn(from, client, toClient);
          else if (toServer < 1) s = pointOn(client, server, toServer);
          else if (backToClient < 1) s = pointOn(client, server, 1 - backToClient);
          else s = pointOn(from, client, 1 - backToUser);
          if (s.z >= 0 || Math.hypot(s.x - view.cx, s.y - view.cy) > view.radius) {
            const born = clamp((elapsed - FLOW_AT.toClient) / 150);
            ctx.fillStyle = elapsed >= FLOW_AT.backToClient ? response : colors.primary;
            ctx.globalAlpha = fade * born * 0.2;
            ctx.beginPath();
            ctx.arc(s.x, s.y, DOT.halo, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = fade * born;
            ctx.beginPath();
            ctx.arc(s.x, s.y, DOT.core, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
      ctx.globalAlpha = 1;
    });

    return () => {
      observer.disconnect();
      stopUpdate();
      stopDraw();
    };
  }, [view, starts]);

  // gesto: arrastar gira (com inércia); tocar escolhe o continente sob o dedo (ou solta, no oceano)
  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    // a captura falha se o ponteiro já não está ativo (dedo que saiu); o gesto segue sem ela
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // sem captura: os movimentos fora do globo não chegam, e só
    }
    gesture.current = { ...gesture.current, dragging: true, moved: 0, lastX: event.clientX, lastY: event.clientY, vx: 0, vy: 0 };
  };
  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const g = gesture.current;
    if (!g.dragging || !view.radius) return;
    const dx = event.clientX - g.lastX;
    const dy = event.clientY - g.lastY;
    g.lastX = event.clientX;
    g.lastY = event.clientY;
    g.moved += Math.hypot(dx, dy);
    const dt = Math.max(1, event.timeStamp - g.lastInput);
    g.lastInput = event.timeStamp;
    view.yaw += dx / view.radius;
    view.pitch = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, view.pitch + dy / view.radius));
    g.vx = dx / view.radius / dt;
    g.vy = dy / view.radius / dt;
    // arrastar solta o continente tocado
    if (g.moved > TAP_SLOP && focusRef.current) setFocus(null);
  };
  const handlePointerUp = (event: PointerEvent<HTMLDivElement>) => {
    const g = gesture.current;
    g.dragging = false;
    g.lastInput = event.timeStamp;
    if (g.moved > TAP_SLOP) return;
    // toque: a direção sob o dedo (inverte a rotação da câmera) → continente
    const box = event.currentTarget.getBoundingClientRect();
    const nx = (event.clientX - box.left - view.cx) / view.radius;
    const ny = -(event.clientY - box.top - view.cy) / view.radius;
    const r2 = nx * nx + ny * ny;
    if (r2 > 1) {
      setFocus(null);
      return;
    }
    const p: Vec3 = [nx, ny, Math.sqrt(1 - r2)];
    const m = view.matrix;
    // transposta da rotação: da câmera de volta para o globo
    const world: Vec3 = [m[0] * p[0] + m[1] * p[1] + m[2] * p[2], m[3] * p[0] + m[4] * p[1] + m[5] * p[2], m[6] * p[0] + m[7] * p[1] + m[8] * p[2]];
    const lat = (Math.asin(world[1]) * 180) / Math.PI;
    const lng = (Math.atan2(world[0], world[2]) * 180) / Math.PI;
    const continent = continentAt(projectToGrid(lat, lng));
    setFocus((current) => (continent && continent !== current ? continent : null));
  };

  // o canvas acende a cidade do fluxo com tooltip mais novo
  const spotlight = flows.filter((flow) => flow.tooltip).at(-1) ?? null;

  return (
    <div
      ref={rootRef}
      role="img"
      aria-label={label}
      data-testid="live-globe"
      className={cn("relative touch-none select-none", className)}
      style={style}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={() => (gesture.current.dragging = false)}
    >
      <GlobeCanvas view={view} heat={store.heat} spotlight={spotlight} focus={focus} />
      <canvas ref={overlayRef} aria-hidden className="pointer-events-none absolute inset-0 size-full" />
      {active.map(({ flow, from }) => (
        <RequestFlow
          key={flow.id}
          event={flow}
          anchor={(props) => <GlobeAnchor dir={from} view={view} {...props} />}
          starts={starts}
          tooltip={flow.tooltip ? (resolved) => renderTooltip(flow, resolved) : undefined}
          onEnd={flow.tooltip ? onFlowEnd : undefined}
        />
      ))}
    </div>
  );
});
