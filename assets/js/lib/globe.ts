// Geometria do globo 3D da home no celular: direções na esfera, rotação, projeção na tela e arcos entre dois pontos.

/** Vetor 3D. */
export type Vec3 = [number, number, number];

/**
 * Câmera do globo (mutável, escrita pelo gesto e lida pelo desenho a cada quadro): rotação em torno do eixo vertical
 * (`yaw`, rad) e do horizontal (`pitch`, rad), centro e raio na tela (px) e a matriz de rotação do quadro (calculada
 * uma vez por quadro a partir de `yaw`/`pitch`).
 */
export type GlobeView = { yaw: number; pitch: number; cx: number; cy: number; radius: number; matrix: Float32Array };

/** Distância da câmera, em raios: perspectiva leve (o centro do globo fica um pouco mais perto que as bordas). */
const CAMERA = 3.2;

/** Latitude e longitude (graus) → direção unitária na esfera (y para o norte, z para quem olha em lng = 0). */
export function toDir(lat: number, lng: number): Vec3 {
  const phi = (lat * Math.PI) / 180;
  const lambda = (lng * Math.PI) / 180;
  return [Math.cos(phi) * Math.sin(lambda), Math.sin(phi), Math.cos(phi) * Math.cos(lambda)];
}

/**
 * Matriz de rotação da câmera (3x3, por colunas, como o WebGL espera): primeiro gira em torno do eixo vertical
 * (`yaw`), depois inclina em torno do horizontal (`pitch`).
 */
export function rotationMatrix(view: GlobeView): Float32Array {
  const cy = Math.cos(view.yaw);
  const sy = Math.sin(view.yaw);
  const cp = Math.cos(view.pitch);
  const sp = Math.sin(view.pitch);
  // R = Rx(pitch) · Ry(yaw)
  return new Float32Array([cy, sp * sy, -cp * sy, 0, cp, sp, sy, -sp * cy, cp * cy]);
}

/** Aplica a matriz (por colunas) a uma direção. */
export function rotate(m: Float32Array, [x, y, z]: Vec3): Vec3 {
  return [m[0] * x + m[3] * y + m[6] * z, m[1] * x + m[4] * y + m[7] * z, m[2] * x + m[5] * y + m[8] * z];
}

/**
 * Ponto já rotacionado (na esfera de raio 1 + `lift`) → tela: x, y em px e `z` (> 0 é o lado de frente). A mesma
 * perspectiva do shader.
 */
export function project(view: GlobeView, [x, y, z]: Vec3, lift = 0) {
  const r = 1 + lift;
  const scale = CAMERA / (CAMERA - z * r);
  return { x: view.cx + x * r * view.radius * scale, y: view.cy - y * r * view.radius * scale, z: z * r };
}

/** A distância da câmera do shader (precisa ser a mesma de `project`). */
export const GLOBE_CAMERA = CAMERA;

/** Interpolação esférica entre duas direções unitárias (`t` de 0 a 1). */
export function slerp(a: Vec3, b: Vec3, t: number): Vec3 {
  const dot = Math.min(1, Math.max(-1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]));
  const angle = Math.acos(dot);
  if (angle < 1e-5) return a;
  const s = Math.sin(angle);
  const wa = Math.sin((1 - t) * angle) / s;
  const wb = Math.sin(t * angle) / s;
  return [a[0] * wa + b[0] * wb, a[1] * wa + b[1] * wb, a[2] * wa + b[2] * wb];
}

/** Ângulo entre duas direções unitárias (rad). */
export function angleBetween(a: Vec3, b: Vec3) {
  return Math.acos(Math.min(1, Math.max(-1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])));
}

/** Rotação (yaw, pitch) que traz a direção de `lat`/`lng` para o centro da tela. */
export function facing(lat: number, lng: number) {
  return { yaw: (-lng * Math.PI) / 180, pitch: (lat * Math.PI) / 180 };
}
