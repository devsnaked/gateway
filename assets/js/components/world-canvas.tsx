import { useEffect, useRef, type RefObject } from "react";

import { LIVE_REGIONS, type LiveEvent } from "@/lib/live-activity";
import { LAND_FINE } from "@/lib/world-dots";
import { isLandFine, MAP_WIDTH, projectToGrid } from "@/lib/world-map";

/**
 * Ondas somadas (número de onda em rad/px, velocidade em rad/s): duas longas cruzando em diagonais diferentes e uma
 * curta que dá a textura. Valem para o mar e para a terra.
 */
const WAVES = [
  { kx: 0.011, ky: 0.005, speed: 0.75, amp: 0.55 },
  { kx: 0.004, ky: -0.009, speed: 0.45, amp: 0.3 },
  { kx: 0.023, ky: 0.017, speed: 1.2, amp: 0.15 },
];

/**
 * As duas malhas: passo em células do mapa (a terra é mais densa que o mar), o tamanho do ponto em px e, por tema, o
 * alfa das linhas e dos pontos (base no vale e ganho na crista). Nos dois temas a terra se destaca do mar; no escuro
 * o mar fica quase preto, com ondas discretas, e a terra um pouco mais clara.
 */
const MESHES = {
  sea: {
    step: LAND_FINE.step,
    point: 1.3,
    light: { line: [0.1, 0.2], dot: [0.3, 0.35] },
    dark: { line: [0.02, 0.06], dot: [0.05, 0.13] },
  },
  land: {
    step: LAND_FINE.step / 1.5,
    point: 1.4,
    light: { line: [0.16, 0.22], dot: [0.5, 0.35] },
    dark: { line: [0.06, 0.05], dot: [0.17, 0.12] },
  },
} as const;
type Mesh = keyof typeof MESHES;
/** Buffers de uma malha na GPU e quantos pontos e índices de linha ela tem agora. */
type Layer = { vao: WebGLVertexArrayObject; buffer: WebGLBuffer; points: number; lines: number };

/** Ponto da grade do mapa → o ponto mais próximo da malha da terra (onde uma cidade acende e o tooltip aponta). */
export function snapToLandMesh({ x, y }: { x: number; y: number }) {
  const step = MESHES.land.step;
  return { x: (Math.round(x / step - 0.5) + 0.5) * step, y: (Math.round(y / step - 0.5) + 0.5) * step };
}

/** Floats por vértice: posição (2), fase de cada onda (3), quanto o ponto está "dentro" do seu continente/mar (1). */
const STRIDE = 6;
/** Raio, em células da máscara fina, da vizinhança usada para medir a distância à costa. */
const COAST_RADIUS = 2;
/** Quantas cidades acesas o shader recebe por quadro (as de maior volume recente). */
const MAX_HOT = 24;
/** A transação em destaque acende em ~300 ms. */
const FOCUS_FADE_MS = 300;

const VERTEX = `#version 300 es
#define MAX_HOT ${MAX_HOT}
in vec2 a_pos;
in vec3 a_phase;
in float a_inland;
uniform vec2 u_size;
uniform float u_time;
uniform vec3 u_speed;
uniform vec3 u_amp;
uniform float u_lift;
uniform vec2 u_alpha;
uniform float u_point;
uniform vec3 u_color;
// cidades acesas: x, y (px, já encaixados num ponto da malha da terra) e intensidade 0..1
uniform vec3 u_hot[MAX_HOT];
uniform int u_hotCount;
uniform vec3 u_hotColor;
// transação em destaque: x, y (px, encaixados) e força 0..1 (0 sem destaque)
uniform vec3 u_focus;
uniform vec3 u_focusColor;
// meio passo da malha da terra, em px: só o ponto exatamente na cidade acende, não os vizinhos
uniform float u_pick;
// 1 na malha da terra no tema escuro: os pontos perto da costa esmaecem, escondendo o serrilhado do litoral
uniform float u_coastFade;
out float v_alpha;
out vec3 v_color;
void main() {
  float wave = dot(u_amp, sin(a_phase - u_time * u_speed));
  // quadrado suaviza as cristas: as ondas passam como faixas um pouco mais claras
  float crest = pow((wave + 1.0) * 0.5, 2.0);
  // só o vértice onde a cidade foi encaixada acende (e, com ele, as linhas que saem dele)
  float hot = 0.0;
  for (int i = 0; i < MAX_HOT; i++) {
    if (i >= u_hotCount) break;
    hot = max(hot, u_hot[i].z * step(length(a_pos - u_hot[i].xy), u_pick));
  }
  float focus = u_focus.z * step(length(a_pos - u_focus.xy), u_pick);
  float coast = mix(1.0, 0.2 + 0.8 * smoothstep(0.35, 0.95, a_inland), u_coastFade);
  v_alpha = min(1.0, (u_alpha.x + u_alpha.y * crest) * coast + 0.6 * hot + focus);
  v_color = mix(mix(u_color, u_hotColor, hot), u_focusColor, focus);
  // o ponto em destaque não sobe com a onda: fica parado sob a seta do tooltip
  vec2 clip = vec2(a_pos.x, a_pos.y - wave * u_lift * (1.0 - focus)) / u_size * 2.0 - 1.0;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
  gl_PointSize = u_point * (1.0 + 1.2 * hot + 2.6 * focus);
}`;

const FRAGMENT = `#version 300 es
precision mediump float;
// pontos saem redondos (com borda suave); nas linhas não há coordenada de ponto e o recorte fica desligado
uniform bool u_round;
in float v_alpha;
in vec3 v_color;
out vec4 color;
void main() {
  float alpha = v_alpha;
  if (u_round) {
    float d = length(gl_PointCoord - 0.5);
    alpha *= 1.0 - smoothstep(0.42, 0.5, d);
  }
  color = vec4(v_color * alpha, alpha);
}`;

let coverageCache: Float32Array | null = null;

/**
 * Fração de terra na vizinhança (2·COAST_RADIUS + 1)² de cada célula da máscara fina (fora da grade conta como mar).
 * Perto de 1 é interior do continente, perto de 0 é mar aberto; calculada uma vez, com soma de prefixos 2D.
 */
function landCoverage() {
  if (coverageCache) return coverageCache;
  const { rows, cols } = LAND_FINE;
  // somas de prefixo com uma linha/coluna extra de zeros: soma de qualquer retângulo em O(1)
  const sums = new Float64Array((rows + 1) * (cols + 1));
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      sums[(r + 1) * (cols + 1) + c + 1] =
        (isLandFine(r, c) ? 1 : 0) + sums[r * (cols + 1) + c + 1] + sums[(r + 1) * (cols + 1) + c] - sums[r * (cols + 1) + c];
    }
  }
  const at = (r: number, c: number) => sums[Math.min(rows, Math.max(0, r)) * (cols + 1) + Math.min(cols, Math.max(0, c))];
  const area = (2 * COAST_RADIUS + 1) ** 2;
  coverageCache = new Float32Array(rows * cols);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const r0 = r - COAST_RADIUS;
      const c0 = c - COAST_RADIUS;
      const r1 = r + COAST_RADIUS + 1;
      const c1 = c + COAST_RADIUS + 1;
      coverageCache[r * cols + c] = (at(r1, c1) - at(r0, c1) - at(r1, c0) + at(r0, c0)) / area;
    }
  }
  return coverageCache;
}

/** Cor CSS (inclusive oklch) → RGB 0..1, rasterizando um pixel. */
function cssColorToRgb(color: string): [number, number, number] {
  const probe = document.createElement("canvas");
  probe.width = probe.height = 1;
  const ctx = probe.getContext("2d", { willReadFrequently: true });
  if (!ctx) return [0.5, 0.5, 0.5];
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 1, 1);
  const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
  return [r / 255, g / 255, b / 255];
}

function compile(gl: WebGL2RenderingContext) {
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      console.error(gl.getShaderInfoLog(shader));
      return null;
    }
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  return gl.getProgramParameter(program, gl.LINK_STATUS) ? program : null;
}

/** Cidade pelo nome → índice em `LIVE_REGIONS` (para achar a posição em px calculada no layout). */
const REGION_INDEX: Record<string, number> = Object.fromEntries(LIVE_REGIONS.map((region, i) => [region.name, i]));

type WorldCanvasProps = {
  mapRef: RefObject<HTMLDivElement | null>;
  /** Intensidade 0..1 por cidade, conforme o volume recente. */
  heat: Record<string, number>;
  /** Transação em destaque (a do tooltip): os pontos em volta dela acendem na cor do tipo. */
  spotlight: LiveEvent | null;
};

/**
 * Fundo vivo da home, em WebGL2: duas malhas de pontos ligados aos 8 vizinhos, alinhadas à grade do mapa e ondulando
 * juntas: o mar cobrindo todo o contêiner e a terra, mais densa e um pouco mais clara, nos continentes. Os próprios
 * pontos perto das cidades com volume recente acendem, e mais ainda os da transação em destaque. Ondas e brilhos são
 * calculados no shader: por quadro a CPU só atualiza alguns uniforms.
 */
export function WorldCanvas({ mapRef, heat, spotlight }: WorldCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // só para ler as cores dos tokens dos brilhos: primary (cidades), positive (recebimento), negative (pagamento)
  const tokensRef = useRef<HTMLSpanElement>(null);
  // o efeito roda uma vez; o quadro lê sempre os valores mais recentes daqui
  const live = useRef({ heat, spotlight });
  live.current = { heat, spotlight };

  useEffect(() => {
    const canvas = canvasRef.current;
    const map = mapRef.current;
    const gl = canvas?.getContext("webgl2", { antialias: true, premultipliedAlpha: true });
    if (!canvas || !map || !gl) return;
    const program = compile(gl);
    if (!program) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    gl.useProgram(program);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const uniform = (name: string) => gl.getUniformLocation(program, name);
    const u = {
      size: uniform("u_size"),
      time: uniform("u_time"),
      speed: uniform("u_speed"),
      amp: uniform("u_amp"),
      lift: uniform("u_lift"),
      alpha: uniform("u_alpha"),
      point: uniform("u_point"),
      color: uniform("u_color"),
      hot: uniform("u_hot"),
      hotCount: uniform("u_hotCount"),
      hotColor: uniform("u_hotColor"),
      focus: uniform("u_focus"),
      focusColor: uniform("u_focusColor"),
      pick: uniform("u_pick"),
      coastFade: uniform("u_coastFade"),
      round: uniform("u_round"),
    };
    gl.uniform3f(u.speed, WAVES[0].speed, WAVES[1].speed, WAVES[2].speed);
    gl.uniform3f(u.amp, WAVES[0].amp, WAVES[1].amp, WAVES[2].amp);

    // um VAO por malha, com os vértices (pontos) e os índices dos pares (linhas)
    const layer = () => {
      const vao = gl.createVertexArray();
      const buffer = gl.createBuffer();
      const indices = gl.createBuffer();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      for (const [name, count, offset] of [
        ["a_pos", 2, 0],
        ["a_phase", 3, 2],
        ["a_inland", 1, 5],
      ] as const) {
        const location = gl.getAttribLocation(program, name);
        gl.enableVertexAttribArray(location);
        gl.vertexAttribPointer(location, count, gl.FLOAT, false, STRIDE * 4, offset * 4);
      }
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indices);
      gl.bindVertexArray(null);
      return { vao, buffer, points: 0, lines: 0 };
    };
    const layers: Record<Mesh, Layer> = { sea: layer(), land: layer() };
    let width = 0;
    let height = 0;
    let dpr = 1;
    let cell = 0;
    // posição em px de cada cidade de `LIVE_REGIONS`, refeita no layout
    let cities = new Float32Array(LIVE_REGIONS.length * 2);
    const hotData = new Float32Array(MAX_HOT * 3);

    /**
     * Uma malha retangular de passo `step` (células do mapa) cobrindo o contêiner, só com os pontos do tipo pedido
     * (terra ou mar, pela máscara fina), cada um ligado aos vizinhos do mesmo tipo nas 8 direções.
     */
    const build = (mesh: Mesh, ox: number, oy: number) => {
      const { step } = MESHES[mesh];
      const px = cell * step;
      const i0 = Math.floor(-ox / px) - 1;
      const j0 = Math.floor(-oy / px) - 1;
      const cols = Math.ceil((width - ox) / px) - i0 + 1;
      const rows = Math.ceil((height - oy) / px) - j0 + 1;
      const index = new Int32Array(cols * rows).fill(-1);
      const data = new Float32Array(cols * rows * STRIDE);
      const ratio = LAND_FINE.step / step;
      const coverage = landCoverage();
      let n = 0;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const gx = (i0 + c + 0.5) * step;
          const gy = (j0 + r + 0.5) * step;
          // célula da máscara fina que contém o ponto
          const fr = Math.floor((j0 + r + 0.5) / ratio);
          const fc = Math.floor((i0 + c + 0.5) / ratio);
          const land = isLandFine(fr, fc);
          if (land !== (mesh === "land")) continue;
          const x = ox + gx * cell;
          const y = oy + gy * cell;
          const o = n * STRIDE;
          data[o] = x;
          data[o + 1] = y;
          for (let w = 0; w < WAVES.length; w++) data[o + 2 + w] = x * WAVES[w].kx + y * WAVES[w].ky;
          const covered = fr >= 0 && fr < LAND_FINE.rows && fc >= 0 && fc < LAND_FINE.cols ? coverage[fr * LAND_FINE.cols + fc] : 0;
          data[o + 5] = land ? covered : 1 - covered;
          index[r * cols + c] = n++;
        }
      }
      // à direita, abaixo e as duas diagonais de baixo: cobre os 8 vizinhos de cada ponto sem repetir pares
      const pairs = new Uint32Array(n * 8);
      let p = 0;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const a = index[r * cols + c];
          if (a < 0) continue;
          const neighbors = [
            c + 1 < cols ? index[r * cols + c + 1] : -1,
            r + 1 < rows ? index[(r + 1) * cols + c] : -1,
            r + 1 < rows && c + 1 < cols ? index[(r + 1) * cols + c + 1] : -1,
            r + 1 < rows && c > 0 ? index[(r + 1) * cols + c - 1] : -1,
          ];
          for (const b of neighbors) if (b >= 0) (pairs[p++] = a), (pairs[p++] = b);
        }
      }
      const target = layers[mesh];
      gl.bindVertexArray(target.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, target.buffer);
      gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, n * STRIDE), gl.STATIC_DRAW);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, pairs.subarray(0, p), gl.STATIC_DRAW);
      gl.bindVertexArray(null);
      target.points = n;
      target.lines = p;
    };

    // vértices e índices: refeitos só quando o tamanho muda
    const layout = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const box = canvas.getBoundingClientRect();
      const mapBox = map.getBoundingClientRect();
      width = box.width;
      height = box.height;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      cell = mapBox.width / MAP_WIDTH;
      if (cell <= 0) return;
      const ox = mapBox.left - box.left;
      const oy = mapBox.top - box.top;
      build("sea", ox, oy);
      build("land", ox, oy);
      // cada cidade encaixada no ponto mais próximo da malha da terra: é esse ponto que acende
      cities = Float32Array.from(
        LIVE_REGIONS.flatMap((region) => {
          const point = snapToLandMesh(projectToGrid(region.lat, region.lng));
          return [ox + point.x * cell, oy + point.y * cell];
        }),
      );
    };

    let color: [number, number, number] = [0.5, 0.5, 0.5];
    let palette: [number, number, number][] = [color, color, color];
    let colorSource = "";
    let colorAtMs = -Infinity;

    const draw = (ms: number) => {
      // o tema muda raramente: as cores dos tokens são relidas uma vez por segundo
      if (ms - colorAtMs >= 1000) {
        colorAtMs = ms;
        const spans = Array.from(tokensRef.current?.children ?? []);
        const css = [canvas, ...spans].map((element) => getComputedStyle(element).color);
        if (css.join() !== colorSource) {
          colorSource = css.join();
          [color, ...palette] = css.map(cssColorToRgb);
        }
      }

      // as cidades mais quentes (até MAX_HOT) e a transação em destaque, em px
      const { heat: heatNow, spotlight: focusNow } = live.current;
      const hottest = Object.entries(heatNow)
        .sort((a, b) => b[1] - a[1])
        .slice(0, MAX_HOT);
      let hotCount = 0;
      for (const [name, intensity] of hottest) {
        const i = REGION_INDEX[name];
        if (i === undefined) continue;
        hotData.set([cities[i * 2], cities[i * 2 + 1], intensity], hotCount++ * 3);
      }
      const focusIndex = focusNow ? REGION_INDEX[focusNow.region] : undefined;
      const focusStrength = focusNow && focusIndex !== undefined ? Math.min(1, (Date.now() - focusNow.at) / FOCUS_FADE_MS) : 0;

      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(u.size, width, height);
      gl.uniform1f(u.time, still ? 0 : ms / 1000);
      gl.uniform1f(u.lift, cell * 0.75);
      gl.uniform3f(u.color, ...color);
      gl.uniform3fv(u.hot, hotData);
      gl.uniform1i(u.hotCount, hotCount);
      gl.uniform3f(u.hotColor, ...palette[0]);
      gl.uniform3f(u.focus, cities[(focusIndex ?? 0) * 2], cities[(focusIndex ?? 0) * 2 + 1], focusStrength);
      gl.uniform3f(u.focusColor, ...(focusNow?.kind === "payout" ? palette[2] : palette[1]));
      gl.uniform1f(u.pick, (cell * MESHES.land.step) / 2);
      const dark = document.documentElement.classList.contains("dark");

      for (const mesh of ["sea", "land"] as const) {
        const { point } = MESHES[mesh];
        const { line, dot } = MESHES[mesh][dark ? "dark" : "light"];
        // só a terra esmaece na costa: no mar isso desenhava uma faixa preta em volta dos continentes
        gl.uniform1f(u.coastFade, dark && mesh === "land" ? 1 : 0);
        const target = layers[mesh];
        gl.bindVertexArray(target.vao);
        gl.uniform2fv(u.alpha, line);
        gl.uniform1i(u.round, 0);
        gl.drawElements(gl.LINES, target.lines, gl.UNSIGNED_INT, 0);
        gl.uniform2fv(u.alpha, dot);
        gl.uniform1f(u.point, point * dpr);
        gl.uniform1i(u.round, 1);
        gl.drawArrays(gl.POINTS, 0, target.points);
      }
      gl.bindVertexArray(null);
    };

    let raf = 0;
    let timer = 0;
    const loop = (ms: number) => {
      draw(ms);
      raf = requestAnimationFrame(loop);
    };

    const observer = new ResizeObserver(() => {
      layout();
      draw(performance.now());
    });
    observer.observe(canvas);
    observer.observe(map);
    layout();
    if (still) {
      // sem animação: só acompanha o tema
      draw(performance.now());
      timer = window.setInterval(() => draw(performance.now()), 1000);
    } else {
      raf = requestAnimationFrame(loop);
    }

    return () => {
      observer.disconnect();
      cancelAnimationFrame(raf);
      clearInterval(timer);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    };
  }, [mapRef]);

  return (
    <>
      <canvas ref={canvasRef} aria-hidden className="pointer-events-none absolute inset-0 size-full text-muted-foreground" />
      <span ref={tokensRef} aria-hidden className="hidden">
        <span className="text-primary" />
        <span className="text-positive" />
        <span className="text-negative" />
      </span>
    </>
  );
}
