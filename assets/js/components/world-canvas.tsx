import { useEffect, useRef, type RefObject } from "react";

import { CONTINENT_IDS, continentAt, type ContinentId } from "@/lib/continents";
import { onFrame } from "@/lib/frame-loop";
import { LIVE_REGIONS, type LiveEvent } from "@/lib/live-activity";
import { loadBorders, type ContinentBorders } from "@/lib/world-borders";
import { LAND_FINE } from "@/lib/world-dots";
import { isLandFine, MAP_WIDTH, projectToGrid } from "@/lib/world-map";

/**
 * Ondas somadas (número de onda em rad/px, velocidade em rad/s): duas longas cruzando em diagonais diferentes e uma
 * curta que dá a textura. Valem para o mar, a terra, as fronteiras e os elementos sobre o mapa.
 */
const WAVES = [
  { kx: 0.011, ky: 0.005, speed: 0.75, amp: 0.55 },
  { kx: 0.004, ky: -0.009, speed: 0.45, amp: 0.3 },
  { kx: 0.023, ky: 0.017, speed: 1.2, amp: 0.15 },
];

/** Quanto as ondas levantam os pontos, em células do mapa (o uniforme `u_lift` em px é isto vezes a célula). */
const WAVE_LIFT = 0.75;

/**
 * Onde a grade do mapa está no canvas no layout atual (px): origem da grade e tamanho da célula. Atualizado pelo
 * `WorldCanvas` a cada layout, para os elementos sobre o mapa calcularem a mesma onda que o shader aplica aos pontos.
 */
export const waveField = { ox: 0, oy: 0, cell: 0 };

/**
 * Deslocamento vertical (px de tela, para baixo positivo) que as ondas dão ao ponto da grade `point` no instante `ms`
 * (relógio do `requestAnimationFrame`): a mesma conta do vertex shader, para pinos, tooltips e traços balançarem junto
 * com os pontos embaixo deles.
 */
export function waveOffset(point: { x: number; y: number }, ms: number) {
  const x = waveField.ox + point.x * waveField.cell;
  const y = waveField.oy + point.y * waveField.cell;
  let wave = 0;
  for (const w of WAVES) wave += w.amp * Math.sin(x * w.kx + y * w.ky - (ms / 1000) * w.speed);
  return -wave * waveField.cell * WAVE_LIFT;
}

/**
 * Onde o contêiner do mapa está agora (escala e posição em px dentro da área do canvas, com o zoom em CSS) e os
 * continentes sob o mouse e aproximado. O `LiveWorldMap` preenche na fase de leitura do quadro; o canvas e os fluxos
 * leem na de escrita, sem medir o DOM de novo.
 */
export type MapView = { scale: number; left: number; top: number; hover: ContinentId | null; zoom: ContinentId | null };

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

/** Fronteiras por tema: alfa das linhas entre países e entre estados (iguais: os estados com o mesmo traço suave). */
const BORDER_ALPHA = { light: { country: 0.32, state: 0.32 }, dark: { country: 0.28, state: 0.28 } };
/** Revelação das fronteiras ao aproximar: espera o zoom assentar, desenha em ~1,4 s e some em ~0,3 s ao voltar. */
const BORDER_DELAY_MS = 350;
const BORDER_REVEAL_MS = 1_400;
const BORDER_FADE_MS = 300;
/** Destaque do continente sob o mouse e esmaecimento dos outros com zoom: entra em ~200 ms e sai em ~150 ms. */
const HOVER_IN_MS = 200;
const HOVER_OUT_MS = 150;

/** Ponto da grade do mapa → o ponto mais próximo da malha da terra (onde uma cidade acende e o tooltip aponta). */
export function snapToLandMesh({ x, y }: { x: number; y: number }) {
  const step = MESHES.land.step;
  return { x: (Math.round(x / step - 0.5) + 0.5) * step, y: (Math.round(y / step - 0.5) + 0.5) * step };
}

/**
 * Floats por vértice: posição (2), fase de cada onda (3), quanto o ponto está "dentro" do seu continente/mar (1) e o
 * continente do ponto da terra (1: índice em `CONTINENT_IDS` + 1; 0 no mar).
 */
const STRIDE = 7;
/** Raio, em células da máscara fina, da vizinhança usada para medir a distância à costa. */
const COAST_RADIUS = 2;
/** Quantas cidades acesas o shader recebe por quadro (as de maior volume recente). */
const MAX_HOT = 24;
/** A transação em destaque acende em ~300 ms. */
const FOCUS_FADE_MS = 300;
/** Duração da entrada do mapa ao abrir a página (ms): a onda que revela os pontos a partir de São Paulo. */
const INTRO_MS = 2_400;
/** Atraso da malha do mar na entrada, em fração da onda: a terra se desenha primeiro. */
const INTRO_SEA_DELAY = 0.22;

const VERTEX = `#version 300 es
#define MAX_HOT ${MAX_HOT}
in vec2 a_pos;
in vec3 a_phase;
in float a_inland;
in float a_continent;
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
// entrada: progresso 0..1, origem da onda (px), maior distância até ela (px) e o atraso desta malha
uniform float u_intro;
uniform vec2 u_introOrigin;
uniform float u_introReach;
uniform float u_introDelay;
// zoom: escala e translação (px) que o contêiner do mapa tem agora sobre o layout base (1, 0, 0 sem zoom)
uniform vec3 u_view;
// continente sob o mouse (acende) e continente aproximado (os outros esmaecem): índice + 1 e força 0..1
uniform vec2 u_hover;
uniform vec2 u_zoomed;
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
  // entrada: cada ponto aparece quando a onda (que sai da origem) passa por ele; cresce e sobe até o lugar
  float delay = 0.68 * length(a_pos - u_introOrigin) / u_introReach + u_introDelay;
  // 1,02 = maior atraso (0,68 + 0,22 do mar) + a largura da borda da onda: em u_intro = 1 tudo está à vista
  float reveal = smoothstep(delay, delay + 0.12, u_intro * 1.02 + 0.0001);
  float land = step(0.5, a_continent);
  float hovered = u_hover.y * land * (1.0 - step(0.5, abs(a_continent - u_hover.x)));
  float dimmed = u_zoomed.y * land * step(0.5, abs(a_continent - u_zoomed.x));
  float base = (u_alpha.x + u_alpha.y * crest) * coast * (1.0 + 0.9 * hovered) * (1.0 - 0.5 * dimmed);
  v_alpha = min(1.0, base + 0.6 * hot + focus) * reveal;
  v_color = mix(mix(mix(u_color, u_hotColor, 0.35 * hovered), u_hotColor, hot), u_focusColor, focus);
  // todos os pontos sobem com a onda, inclusive o em destaque: o tooltip acima dele acompanha a mesma onda
  float rise = (1.0 - reveal) * u_lift * 2.5;
  vec2 lifted = vec2(a_pos.x, a_pos.y - wave * u_lift + rise);
  vec2 clip = (lifted * u_view.x + u_view.yz) / u_size * 2.0 - 1.0;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
  // com zoom os pontos crescem menos que o mapa (raiz da escala): a malha abre, sem virar bolas
  gl_PointSize = u_point * (1.0 + 1.2 * hot + 2.6 * focus) * (0.3 + 0.7 * reveal) * sqrt(u_view.x);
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

/**
 * Fronteiras do continente aproximado: segmentos em px do layout base, balançando com as mesmas ondas; cada vértice
 * tem o seu ponto da revelação (as linhas entram em sequência, cada uma do começo ao fim) e o nível (país ou estado).
 */
const BORDER_VERTEX = `#version 300 es
in vec2 a_pos;
in float a_progress;
in float a_level;
uniform vec2 u_size;
uniform vec3 u_view;
uniform float u_time;
uniform vec3 u_speed;
uniform vec3 u_amp;
uniform vec3 u_kx;
uniform vec3 u_ky;
uniform float u_lift;
uniform float u_reveal;
uniform vec2 u_alpha;
out float v_alpha;
void main() {
  float wave = dot(u_amp, sin(a_pos.x * u_kx + a_pos.y * u_ky - u_time * u_speed));
  vec2 lifted = vec2(a_pos.x, a_pos.y - wave * u_lift);
  vec2 clip = (lifted * u_view.x + u_view.yz) / u_size * 2.0 - 1.0;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
  v_alpha = mix(u_alpha.x, u_alpha.y, a_level) * smoothstep(a_progress, a_progress + 0.03, u_reveal);
}`;

const BORDER_FRAGMENT = `#version 300 es
precision mediump float;
uniform vec3 u_color;
uniform float u_fade;
in float v_alpha;
out vec4 color;
void main() {
  float alpha = v_alpha * u_fade;
  color = vec4(u_color * alpha, alpha);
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

function compile(gl: WebGL2RenderingContext, vertex: string, fragment: string) {
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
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

/** Aproxima `value` de `target` em passos de `dt` com as durações de subida e descida dadas (ms). */
function approach(value: number, target: number, dt: number, upMs: number, downMs: number) {
  return target > value ? Math.min(target, value + dt / upMs) : Math.max(target, value - dt / downMs);
}

/** Cidade pelo nome → índice em `LIVE_REGIONS` (para achar a posição em px calculada no layout). */
const REGION_INDEX: Record<string, number> = Object.fromEntries(LIVE_REGIONS.map((region, i) => [region.name, i]));
/** Continente → índice + 1, o valor do atributo `a_continent` e dos uniforms de destaque. */
const continentIndex = (id: ContinentId | null) => (id ? CONTINENT_IDS.indexOf(id) + 1 : 0);

type WorldCanvasProps = {
  mapRef: RefObject<HTMLDivElement | null>;
  /** Intensidade 0..1 por cidade (objeto vivo, atualizado a cada quadro pela store). */
  heat: Record<string, number>;
  /** Transação em destaque (a do tooltip mais novo): os pontos em volta dela acendem na cor do tipo. */
  spotlight: LiveEvent | null;
  /** Posição atual do mapa e continentes sob o mouse/aproximado, medidos pelo `LiveWorldMap` a cada quadro. */
  view: MapView;
};

/**
 * Fundo vivo da home, em WebGL2: duas malhas de pontos ligados aos 8 vizinhos, alinhadas à grade do mapa e ondulando
 * juntas: o mar cobrindo todo o contêiner e a terra, mais densa e um pouco mais clara, nos continentes. Os pontos perto
 * das cidades com volume recente acendem, e mais ainda os da transação em destaque; o continente sob o mouse se
 * acende e, com zoom, as fronteiras do continente aproximado se desenham. Ondas, brilhos e zoom são calculados no
 * shader: por quadro a CPU só atualiza alguns uniforms, no relógio único (`frame-loop`).
 */
export function WorldCanvas({ mapRef, heat, spotlight, view }: WorldCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // só para ler as cores dos tokens dos brilhos: primary (cidades), positive (recebimento), negative (pagamento)
  const tokensRef = useRef<HTMLSpanElement>(null);
  // o efeito roda uma vez; o quadro lê sempre os valores mais recentes daqui
  const live = useRef({ heat, spotlight, view });
  live.current = { heat, spotlight, view };

  useEffect(() => {
    const canvas = canvasRef.current;
    const map = mapRef.current;
    const gl = canvas?.getContext("webgl2", { antialias: true, premultipliedAlpha: true });
    if (!canvas || !map || !gl) return;
    const program = compile(gl, VERTEX, FRAGMENT);
    const borderProgram = compile(gl, BORDER_VERTEX, BORDER_FRAGMENT);
    if (!program || !borderProgram) return;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const uniforms = (target: WebGLProgram, names: string[]) =>
      Object.fromEntries(names.map((name) => [name, gl.getUniformLocation(target, `u_${name}`)])) as Record<string, WebGLUniformLocation | null>;
    const u = uniforms(program, [
      "size", "time", "speed", "amp", "lift", "alpha", "point", "color", "hot", "hotCount", "hotColor", "focus", "focusColor",
      "pick", "coastFade", "round", "intro", "introOrigin", "introReach", "introDelay", "view", "hover", "zoomed",
    ]);
    const ub = uniforms(borderProgram, ["size", "view", "time", "speed", "amp", "kx", "ky", "lift", "reveal", "alpha", "color", "fade"]);
    const waveVector = (key: "speed" | "amp" | "kx" | "ky") => [WAVES[0][key], WAVES[1][key], WAVES[2][key]] as const;
    gl.useProgram(borderProgram);
    gl.uniform3f(ub.speed, ...waveVector("speed"));
    gl.uniform3f(ub.amp, ...waveVector("amp"));
    gl.uniform3f(ub.kx, ...waveVector("kx"));
    gl.uniform3f(ub.ky, ...waveVector("ky"));
    gl.useProgram(program);
    gl.uniform3f(u.speed, ...waveVector("speed"));
    gl.uniform3f(u.amp, ...waveVector("amp"));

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
        ["a_continent", 1, 6],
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

    // fronteiras: posição (2), ponto da revelação (1) e nível (1), em segmentos soltos (gl.LINES)
    const borderVao = gl.createVertexArray();
    const borderBuffer = gl.createBuffer();
    gl.bindVertexArray(borderVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, borderBuffer);
    for (const [name, count, offset] of [
      ["a_pos", 2, 0],
      ["a_progress", 1, 2],
      ["a_level", 1, 3],
    ] as const) {
      const location = gl.getAttribLocation(borderProgram, name);
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, count, gl.FLOAT, false, 16, offset * 4);
    }
    gl.bindVertexArray(null);

    let width = 0;
    let height = 0;
    let dpr = 1;
    let cell = 0;
    // origem da grade no canvas no layout base (sem o zoom): o quadro compara com a posição atual do contêiner
    let baseX = 0;
    let baseY = 0;
    // posição em px de cada cidade de `LIVE_REGIONS`, refeita no layout
    let cities = new Float32Array(LIVE_REGIONS.length * 2);
    // origem da onda de entrada (São Paulo, em px) e a maior distância dela até um canto do canvas
    let introOrigin = { x: 0, y: 0 };
    let introReach = 1;
    let introStart = -1;
    const hotData = new Float32Array(MAX_HOT * 3);
    // destaques animados: continente sob o mouse e aproximado (o que está na tela e a força 0..1)
    const hover = { id: 0, strength: 0 };
    const zoomed = { id: 0, strength: 0 };
    // fronteiras: dados por continente (carregados sob demanda no primeiro zoom em cada um), continente na GPU,
    // revelação e esmaecimento
    const borderCache: Partial<Record<ContinentId, ContinentBorders>> = {};
    const borderLoading = new Set<ContinentId>();
    const border = { continent: null as ContinentId | null, vertices: 0, since: 0, fade: 0 };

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
          data[o + 6] = land ? continentIndex(continentAt({ x: gx, y: gy })) : 0;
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

    /**
     * Fronteiras do continente na GPU, em px do layout base: cada polilinha vira segmentos; as linhas entram em
     * sequência (a i-ésima começa em i/N da primeira metade da revelação) e cada uma se desenha do começo ao fim.
     */
    const buildBorders = (continent: ContinentId) => {
      const borders = borderCache[continent];
      if (!borders) return;
      const { countries, states } = borders;
      const lines = [...countries.map((line) => ({ line, level: 0 })), ...states.map((line) => ({ line, level: 1 }))];
      const segments = lines.reduce((sum, { line }) => sum + Math.max(0, line.length / 2 - 1), 0);
      const data = new Float32Array(segments * 2 * 4);
      let o = 0;
      lines.forEach(({ line, level }, i) => {
        const start = (i / Math.max(1, lines.length)) * 0.5;
        let total = 0;
        for (let j = 2; j < line.length; j += 2) total += Math.hypot(line[j] - line[j - 2], line[j + 1] - line[j - 1]);
        let walked = 0;
        for (let j = 2; j < line.length; j += 2) {
          const length = Math.hypot(line[j] - line[j - 2], line[j + 1] - line[j - 1]);
          for (const [k, along] of [
            [j - 2, walked],
            [j, walked + length],
          ] as const) {
            data[o++] = baseX + line[k] * cell;
            data[o++] = baseY + line[k + 1] * cell;
            data[o++] = start + 0.45 * (total > 0 ? along / total : 0);
            data[o++] = level;
          }
          walked += length;
        }
      });
      gl.bindBuffer(gl.ARRAY_BUFFER, borderBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      border.vertices = o / 4;
    };

    // vértices e índices: refeitos só quando o tamanho muda
    const layout = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const box = canvas.getBoundingClientRect();
      width = box.width;
      height = box.height;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      // medidas sem transformação (offset*): o zoom é um transform CSS no contêiner, aplicado a cada quadro
      cell = map.offsetWidth / MAP_WIDTH;
      if (cell <= 0) return;
      baseX = map.offsetLeft - canvas.offsetLeft;
      baseY = map.offsetTop - canvas.offsetTop;
      Object.assign(waveField, { ox: baseX, oy: baseY, cell });
      build("sea", baseX, baseY);
      build("land", baseX, baseY);
      if (border.continent) buildBorders(border.continent);
      const origin = projectToGrid(-23.55, -46.63);
      introOrigin = { x: baseX + origin.x * cell, y: baseY + origin.y * cell };
      introReach = Math.max(
        ...[
          [0, 0],
          [width, 0],
          [0, height],
          [width, height],
        ].map(([x, y]) => Math.hypot(x - introOrigin.x, y - introOrigin.y)),
      );
      // cada cidade encaixada no ponto mais próximo da malha da terra: é esse ponto que acende
      cities = Float32Array.from(
        LIVE_REGIONS.flatMap((region) => {
          const point = snapToLandMesh(projectToGrid(region.lat, region.lng));
          return [baseX + point.x * cell, baseY + point.y * cell];
        }),
      );
    };

    let color: [number, number, number] = [0.5, 0.5, 0.5];
    let palette: [number, number, number][] = [color, color, color];
    let colorSource = "";
    let colorAtMs = -Infinity;

    const draw = (ms: number, dt: number) => {
      if (introStart < 0) introStart = ms;
      const { heat: heatNow, spotlight: focusNow, view } = live.current;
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
      const hottest = Object.entries(heatNow)
        .filter(([, intensity]) => intensity > 0.01)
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

      // destaques: o que sai apaga antes de o novo acender
      const fadeTo = (state: { id: number; strength: number }, wanted: number) => {
        if (state.id !== wanted) {
          state.strength = approach(state.strength, 0, dt, HOVER_IN_MS, HOVER_OUT_MS);
          if (state.strength === 0) state.id = wanted;
        } else {
          state.strength = approach(state.strength, wanted ? 1 : 0, dt, HOVER_IN_MS, HOVER_OUT_MS);
        }
      };
      fadeTo(hover, view.zoom ? 0 : continentIndex(view.hover));
      fadeTo(zoomed, continentIndex(view.zoom));

      // zoom: o contêiner do mapa está transformado em CSS; o canvas aplica a mesma escala e translação
      const viewUniform = [view.scale, view.left - baseX * view.scale, view.top - baseY * view.scale] as const;
      const dark = document.documentElement.classList.contains("dark");

      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(program);
      gl.uniform3f(u.view, ...viewUniform);
      gl.uniform2f(u.hover, hover.id, hover.strength);
      gl.uniform2f(u.zoomed, zoomed.id, zoomed.strength);
      gl.uniform2f(u.size, width, height);
      // as ondas andam sempre (movimento lento de fundo); "reduzir movimento" só pula a entrada
      gl.uniform1f(u.time, ms / 1000);
      gl.uniform1f(u.lift, cell * WAVE_LIFT);
      gl.uniform3f(u.color, ...color);
      gl.uniform3fv(u.hot, hotData);
      gl.uniform1i(u.hotCount, hotCount);
      gl.uniform3f(u.hotColor, ...palette[0]);
      gl.uniform3f(u.focus, cities[(focusIndex ?? 0) * 2], cities[(focusIndex ?? 0) * 2 + 1], focusStrength);
      gl.uniform3f(u.focusColor, ...(focusNow?.kind === "payout" ? palette[2] : palette[1]));
      gl.uniform1f(u.pick, (cell * MESHES.land.step) / 2);
      // entrada com ease-out: a onda começa rápida e assenta devagar nas bordas (sempre, como o resto da home)
      const intro = Math.min(1, (ms - introStart) / INTRO_MS);
      gl.uniform1f(u.intro, 1 - (1 - intro) ** 2);
      gl.uniform2f(u.introOrigin, introOrigin.x, introOrigin.y);
      gl.uniform1f(u.introReach, introReach);

      for (const mesh of ["sea", "land"] as const) {
        const { point } = MESHES[mesh];
        const { line, dot } = MESHES[mesh][dark ? "dark" : "light"];
        // só a terra esmaece na costa: no mar isso desenhava uma faixa preta em volta dos continentes
        gl.uniform1f(u.coastFade, dark && mesh === "land" ? 1 : 0);
        gl.uniform1f(u.introDelay, mesh === "sea" ? INTRO_SEA_DELAY : 0);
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

      // fronteiras do continente aproximado: carregadas no primeiro zoom; trocam quando o continente muda e somem
      // devagar quando o zoom sai
      if (view.zoom && !borderCache[view.zoom] && !borderLoading.has(view.zoom)) {
        const continent = view.zoom;
        borderLoading.add(continent);
        void loadBorders(continent).then((data) => {
          borderCache[continent] = data;
        });
      }
      if (view.zoom && borderCache[view.zoom] && border.continent !== view.zoom) {
        border.continent = view.zoom;
        border.since = ms;
        buildBorders(view.zoom);
      }
      border.fade = approach(border.fade, view.zoom ? 1 : 0, dt, 1, BORDER_FADE_MS);
      if (border.continent && border.fade > 0 && border.vertices > 0) {
        const alpha = BORDER_ALPHA[dark ? "dark" : "light"];
        gl.useProgram(borderProgram);
        gl.uniform2f(ub.size, width, height);
        gl.uniform3f(ub.view, ...viewUniform);
        gl.uniform1f(ub.time, ms / 1000);
        gl.uniform1f(ub.lift, cell * WAVE_LIFT);
        gl.uniform1f(ub.reveal, Math.min(1, Math.max(0, (ms - border.since - BORDER_DELAY_MS) / BORDER_REVEAL_MS)));
        gl.uniform2f(ub.alpha, alpha.country, alpha.state);
        gl.uniform3f(ub.color, ...palette[0]);
        gl.uniform1f(ub.fade, border.fade);
        gl.bindVertexArray(borderVao);
        gl.drawArrays(gl.LINES, 0, border.vertices);
      } else if (!view.zoom && border.fade === 0) {
        // saiu do zoom: a próxima aproximação revela de novo, mesmo que seja o mesmo continente
        border.continent = null;
      }
      gl.bindVertexArray(null);
    };

    const observer = new ResizeObserver(() => layout());
    observer.observe(canvas);
    observer.observe(map);
    layout();
    const stop = onFrame("write", draw);

    return () => {
      stop();
      observer.disconnect();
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
