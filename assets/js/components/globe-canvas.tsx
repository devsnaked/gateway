import { useEffect, useRef } from "react";

import { CONTINENT_IDS, continentAt, type ContinentId } from "@/lib/continents";
import { onFrame } from "@/lib/frame-loop";
import { GLOBE_CAMERA, toDir, type GlobeView, type Vec3 } from "@/lib/globe";
import { LIVE_REGION_BY_NAME, type LiveEvent } from "@/lib/live-activity";
import { LAND_FINE } from "@/lib/world-dots";
import { isLandFine, projectToGrid } from "@/lib/world-map";

/** Pontos amostrados na esfera (espiral de Fibonacci): todos os da terra entram; do mar, um a cada `SEA_EVERY`. */
const SAMPLES = 70_000;
const SEA_EVERY = 3;
/** Ondas na esfera: vetor de onda (rad por unidade do raio), velocidade (rad/s) e amplitude; e quanto elevam o ponto. */
const WAVES = [
  { k: [9, 4, 3] as Vec3, speed: 0.75, amp: 0.55 },
  { k: [-3, 7, 6] as Vec3, speed: 0.45, amp: 0.3 },
  { k: [17, 12, -9] as Vec3, speed: 1.2, amp: 0.15 },
];
const WAVE_LIFT = 0.006;
/** Alfa dos pontos (base no vale e ganho na crista), por tema e tipo: como no mapa plano. */
const ALPHA = {
  light: { land: [0.55, 0.35], sea: [0.28, 0.3] },
  dark: { land: [0.22, 0.14], sea: [0.07, 0.13] },
};
/** Tamanho do ponto (px antes do dpr). */
const POINT = 1.5;
/** Quantas cidades acesas o shader recebe por quadro e a entrada (ms) do globo e da transação em destaque. */
const MAX_HOT = 24;
const INTRO_MS = 1_600;
const FOCUS_FADE_MS = 300;
/** Destaque do continente tocado: entra em ~200 ms e sai em ~150 ms. */
const HOVER_IN_MS = 200;
const HOVER_OUT_MS = 150;

const VERTEX = `#version 300 es
#define MAX_HOT ${MAX_HOT}
in vec3 a_dir;
in float a_land;
in float a_continent;
uniform mat3 u_rot;
uniform vec2 u_center;
uniform float u_radius;
uniform vec2 u_size;
uniform float u_camera;
uniform float u_time;
uniform vec3 u_speed;
uniform vec3 u_amp;
uniform vec3 u_k0;
uniform vec3 u_k1;
uniform vec3 u_k2;
uniform float u_lift;
// cidades acesas (direção e intensidade) e a transação em destaque (direção e força)
uniform vec4 u_hot[MAX_HOT];
uniform int u_hotCount;
uniform vec4 u_focus;
// continente tocado: índice + 1 e força 0..1
uniform vec2 u_hover;
uniform vec2 u_alphaLand;
uniform vec2 u_alphaSea;
uniform float u_point;
uniform float u_intro;
uniform vec3 u_color;
uniform vec3 u_hotColor;
uniform vec3 u_focusColor;
out float v_alpha;
out vec3 v_color;
void main() {
  vec3 phase = vec3(dot(a_dir, u_k0), dot(a_dir, u_k1), dot(a_dir, u_k2));
  float wave = dot(u_amp, sin(phase - u_time * u_speed));
  float crest = pow((wave + 1.0) * 0.5, 2.0);
  // só os pontos bem em cima da cidade acendem (como no mapa plano)
  float hot = 0.0;
  for (int i = 0; i < MAX_HOT; i++) {
    if (i >= u_hotCount) break;
    hot = max(hot, u_hot[i].w * smoothstep(0.99975, 0.99995, dot(a_dir, u_hot[i].xyz)));
  }
  float focus = u_focus.w * smoothstep(0.9997, 0.99995, dot(a_dir, u_focus.xyz));
  float hovered = u_hover.y * a_land * (1.0 - step(0.5, abs(a_continent - u_hover.x)));
  // as ondas levantam o ponto para fora da esfera
  vec3 p = u_rot * (a_dir * (1.0 + wave * u_lift));
  float scale = u_camera / (u_camera - p.z);
  vec2 screen = u_center + vec2(p.x, -p.y) * u_radius * scale;
  vec2 clip = screen / u_size * 2.0 - 1.0;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
  // o lado de trás some e a borda escurece (a esfera iluminada de frente)
  float front = smoothstep(-0.02, 0.2, p.z);
  float limb = 0.3 + 0.7 * clamp(p.z, 0.0, 1.0);
  vec2 alpha = mix(u_alphaSea, u_alphaLand, a_land);
  float base = (alpha.x + alpha.y * crest) * (1.0 + 0.9 * hovered);
  v_alpha = min(1.0, base + 0.7 * hot + focus) * front * limb * u_intro;
  v_color = mix(mix(u_color, u_hotColor, max(hot, 0.35 * hovered)), u_focusColor, focus);
  gl_PointSize = u_point * scale * (1.0 + 1.3 * hot + 2.4 * focus) * (0.4 + 0.6 * u_intro);
}`;

const FRAGMENT = `#version 300 es
precision mediump float;
in float v_alpha;
in vec3 v_color;
out vec4 color;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float alpha = v_alpha * (1.0 - smoothstep(0.42, 0.5, d));
  color = vec4(v_color * alpha, alpha);
}`;

/**
 * Pontos do globo: direção (3), terra ou mar (1) e o continente do ponto da terra (1: índice em `CONTINENT_IDS` + 1;
 * 0 no mar). Calculados uma vez: a esfera é a mesma em qualquer tamanho de tela.
 */
function buildPoints() {
  const data: number[] = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < SAMPLES; i++) {
    const y = 1 - (2 * (i + 0.5)) / SAMPLES;
    const lat = (Math.asin(y) * 180) / Math.PI;
    const lng = ((((i * golden * 180) / Math.PI) % 360) + 540) % 360 - 180;
    const grid = projectToGrid(lat, lng);
    const land = isLandFine(Math.floor(grid.y / LAND_FINE.step), Math.floor(grid.x / LAND_FINE.step));
    if (!land && i % SEA_EVERY !== 0) continue;
    const continent = land ? continentAt(grid) : null;
    data.push(...toDir(lat, lng), land ? 1 : 0, continent ? CONTINENT_IDS.indexOf(continent) + 1 : 0);
  }
  return new Float32Array(data);
}

let pointsCache: Float32Array | null = null;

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

/** Cor CSS (inclusive oklch) → RGB 0..1, rasterizando um pixel. */
function cssColorToRgb(color: string): [number, number, number] {
  const probe = new OffscreenCanvas(1, 1).getContext("2d", { willReadFrequently: true });
  if (!probe) return [0.5, 0.5, 0.5];
  probe.fillStyle = color;
  probe.fillRect(0, 0, 1, 1);
  const [r, g, b] = probe.getImageData(0, 0, 1, 1).data;
  return [r / 255, g / 255, b / 255];
}

type GlobeCanvasProps = {
  /** Câmera do globo (rotação, centro e raio), escrita pelo gesto/rotação automática a cada quadro. */
  view: GlobeView;
  /** Intensidade 0..1 por cidade (objeto vivo da store). */
  heat: Record<string, number>;
  /** Transação em destaque (a do tooltip mais novo): o ponto dela acende na cor do tipo. */
  spotlight: LiveEvent | null;
  /** Continente tocado: acende. */
  focus: ContinentId | null;
};

/**
 * Globo 3D da home no celular, em WebGL2: a mesma terra de pontos do mapa plano numa esfera em perspectiva leve, com o
 * mar em pontos mais esparsos, as mesmas ondas (os pontos sobem para fora da esfera) e as cidades com volume recente
 * acendendo. O lado de trás some e a borda escurece. Um desenho por quadro no relógio único (`frame-loop`); por quadro
 * a CPU só atualiza alguns uniforms.
 */
export function GlobeCanvas({ view, heat, spotlight, focus }: GlobeCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const live = useRef({ heat, spotlight, focus });
  live.current = { heat, spotlight, focus };

  useEffect(() => {
    const canvas = canvasRef.current;
    const gl = canvas?.getContext("webgl2", { antialias: true, premultipliedAlpha: true });
    if (!canvas || !gl) return;
    const program = compile(gl);
    if (!program) return;
    gl.useProgram(program);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const names = [
      "rot", "center", "radius", "size", "camera", "time", "speed", "amp", "k0", "k1", "k2", "lift", "hot", "hotCount",
      "focus", "hover", "alphaLand", "alphaSea", "point", "intro", "color", "hotColor", "focusColor",
    ];
    const u = Object.fromEntries(names.map((name) => [name, gl.getUniformLocation(program, `u_${name}`)])) as Record<string, WebGLUniformLocation | null>;
    gl.uniform3f(u.speed, WAVES[0].speed, WAVES[1].speed, WAVES[2].speed);
    gl.uniform3f(u.amp, WAVES[0].amp, WAVES[1].amp, WAVES[2].amp);
    gl.uniform3f(u.k0, ...WAVES[0].k);
    gl.uniform3f(u.k1, ...WAVES[1].k);
    gl.uniform3f(u.k2, ...WAVES[2].k);
    gl.uniform1f(u.lift, WAVE_LIFT);
    gl.uniform1f(u.camera, GLOBE_CAMERA);

    pointsCache ??= buildPoints();
    const points = pointsCache;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, points, gl.STATIC_DRAW);
    for (const [name, count, offset] of [
      ["a_dir", 3, 0],
      ["a_land", 1, 3],
      ["a_continent", 1, 4],
    ] as const) {
      const location = gl.getAttribLocation(program, name);
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, count, gl.FLOAT, false, 20, offset * 4);
    }
    gl.bindVertexArray(null);
    const count = points.length / 5;

    let dpr = 1;
    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(canvas.clientWidth * dpr);
      canvas.height = Math.round(canvas.clientHeight * dpr);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();

    const hotData = new Float32Array(MAX_HOT * 4);
    const hover = { id: 0, strength: 0 };
    let colors = { base: [0.5, 0.5, 0.5], hot: [0.5, 0.5, 0.5], positive: [0.5, 0.5, 0.5], negative: [0.5, 0.5, 0.5] };
    let colorsAt = -Infinity;
    let start = -1;

    const stop = onFrame("write", (now, dt) => {
      if (start < 0) start = now;
      const { heat: heatNow, spotlight: focusNow, focus: continent } = live.current;
      // o tema muda raramente: as cores dos tokens são relidas uma vez por segundo
      if (now - colorsAt > 1000) {
        colorsAt = now;
        const root = getComputedStyle(document.documentElement);
        const token = (name: string) => cssColorToRgb(root.getPropertyValue(name).trim());
        colors = { base: token("--muted-foreground"), hot: token("--primary"), positive: token("--positive"), negative: token("--negative") };
      }
      const hottest = Object.entries(heatNow)
        .filter(([, intensity]) => intensity > 0.01)
        .sort((a, b) => b[1] - a[1])
        .slice(0, MAX_HOT);
      let hotCount = 0;
      for (const [name, intensity] of hottest) {
        const region = LIVE_REGION_BY_NAME[name];
        if (!region) continue;
        hotData.set([...toDir(region.lat, region.lng), intensity], hotCount++ * 4);
      }
      const focusRegion = focusNow ? LIVE_REGION_BY_NAME[focusNow.region] : undefined;
      const focusStrength = focusNow && focusRegion ? Math.min(1, (Date.now() - focusNow.at) / FOCUS_FADE_MS) : 0;
      // continente tocado: o que sai apaga antes de o novo acender
      const wanted = continent ? CONTINENT_IDS.indexOf(continent) + 1 : 0;
      if (hover.id !== wanted) {
        hover.strength = Math.max(0, hover.strength - dt / HOVER_OUT_MS);
        if (hover.strength === 0) hover.id = wanted;
      } else {
        hover.strength = Math.min(wanted ? 1 : 0, hover.strength + (wanted ? dt / HOVER_IN_MS : -dt / HOVER_OUT_MS));
        hover.strength = Math.max(0, hover.strength);
      }
      const dark = document.documentElement.classList.contains("dark");
      const alpha = ALPHA[dark ? "dark" : "light"];
      const intro = Math.min(1, (now - start) / INTRO_MS);

      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniformMatrix3fv(u.rot, false, view.matrix);
      gl.uniform2f(u.center, view.cx, view.cy);
      gl.uniform1f(u.radius, view.radius);
      gl.uniform2f(u.size, canvas.clientWidth, canvas.clientHeight);
      gl.uniform1f(u.time, now / 1000);
      gl.uniform4fv(u.hot, hotData);
      gl.uniform1i(u.hotCount, hotCount);
      gl.uniform4f(u.focus, ...(focusRegion ? toDir(focusRegion.lat, focusRegion.lng) : ([0, 0, 1] as Vec3)), focusStrength);
      gl.uniform2f(u.hover, hover.id, hover.strength);
      gl.uniform2f(u.alphaLand, alpha.land[0], alpha.land[1]);
      gl.uniform2f(u.alphaSea, alpha.sea[0], alpha.sea[1]);
      gl.uniform1f(u.point, POINT * dpr);
      gl.uniform1f(u.intro, 1 - (1 - intro) ** 3);
      gl.uniform3f(u.color, colors.base[0], colors.base[1], colors.base[2]);
      gl.uniform3f(u.hotColor, colors.hot[0], colors.hot[1], colors.hot[2]);
      const focusColor = focusNow?.kind === "payout" ? colors.negative : colors.positive;
      gl.uniform3f(u.focusColor, focusColor[0], focusColor[1], focusColor[2]);
      gl.bindVertexArray(vao);
      gl.drawArrays(gl.POINTS, 0, count);
      gl.bindVertexArray(null);
    });

    return () => {
      stop();
      observer.disconnect();
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    };
  }, [view]);

  return <canvas ref={canvasRef} aria-hidden className="pointer-events-none absolute inset-0 size-full" />;
}
