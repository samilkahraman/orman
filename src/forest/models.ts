import * as THREE from "three";

const TRUNK_TOP = 0.24;

function lathe(points: [number, number][], segments = 40) {
  const g = new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), segments);
  g.computeVertexNormals();
  return g;
}

function arc(from: number, to: number, steps: number, fn: (t: number) => [number, number]) {
  return Array.from({ length: steps + 1 }, (_, i) => fn(from + ((to - from) * i) / steps));
}

/** Tornadan çıkmış oyuncak ağaç taçları. Yükseklik 1 birim, taban y=0. */
export function crownGeometries(): THREE.BufferGeometry[] {
  const b = TRUNK_TOP;
  const cone = lathe([[0, b], [0.24, b], [0.27, b + 0.015], [0.275, b + 0.04], [0.03, 0.98], [0.015, 0.995], [0, 1]]);

  const tier = (y: number, r: number, h: number): [number, number][] => [
    [r * 0.35, y], [r - 0.015, y], [r, y + 0.018], [r - 0.01, y + 0.04], [r * 0.36, y + h],
  ];
  const tiers = lathe([
    [0, b], ...tier(b, 0.29, 0.27), ...tier(b + 0.25, 0.23, 0.24), ...tier(b + 0.47, 0.165, 0.2), [0.02, 0.985], [0, 1],
  ]);

  const mid = (1 + b) / 2;
  const half = (1 - b) / 2;
  const egg = lathe(arc(-Math.PI / 2, Math.PI / 2, 22, (t) => [Math.cos(t) * (0.25 - Math.sin(t) * 0.045), mid + Math.sin(t) * half]));

  const discs: [number, number][] = [[0, b]];
  const n = 6;
  const step = (1 - b) / n;
  for (let i = 0; i < n; i++) {
    const r = 0.29 - i * 0.042;
    const y = b + i * step;
    const t = step * 0.72;
    discs.push([0.05, y], [r - 0.02, y], [r, y + 0.02], [r, y + t - 0.02], [r - 0.02, y + t], [0.05, y + t]);
  }
  discs.push([0.05, 0.99], [0, 1]);

  const ball = lathe([
    [0, 0.3], [0.04, 0.3], [0.04, 0.42],
    ...arc(-Math.PI / 2 + 0.14, Math.PI / 2, 24, (t) => [Math.cos(t) * 0.3, 0.7 + Math.sin(t) * 0.3]),
  ]);

  const cypress = lathe(arc(0, 1, 22, (t) => [0.175 * Math.sin(Math.PI * Math.pow(t, 0.62)) + 0.001, b * 0.7 + t * (1 - b * 0.7)]));

  return [cone, tiers, egg, lathe(discs), ball, cypress];
}

export const trunkGeometry = () => lathe([[0, 0], [0.058, 0], [0.062, 0.012], [0.05, 0.05], [0.042, 0.34], [0, 0.34]], 20);

function canvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return [c, c.getContext("2d")!] as const;
}

/** Ton üstüne çarpılan açık damar dokusu. */
export function grainTexture() {
  const [c, g] = canvas(512, 512);
  g.fillStyle = "#fff";
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 150; i++) {
    const y = Math.random() * 512;
    const amp = 2 + Math.random() * 7;
    const waves = 1 + Math.floor(Math.random() * 3);
    const phase = Math.random() * 6.28;
    g.strokeStyle = `rgba(70,42,20,${0.03 + Math.random() * 0.13})`;
    g.lineWidth = 0.6 + Math.random() * 2.6;
    g.beginPath();
    for (let x = 0; x <= 512; x += 16) g.lineTo(x, y + Math.sin((x / 512) * Math.PI * 2 * waves + phase) * amp);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

/** Zemin: enine kesilmiş kütüğün yaş halkaları. */
export function ringsTexture() {
  const size = 2048;
  const [c, g] = canvas(size, size);
  const m = size / 2;
  const fill = g.createRadialGradient(m, m, 0, m, m, m);
  fill.addColorStop(0, "#d9b98f");
  fill.addColorStop(0.25, "#e6cfae");
  fill.addColorStop(0.9, "#ead8bd");
  fill.addColorStop(1, "#d8bd97");
  g.fillStyle = fill;
  g.fillRect(0, 0, size, size);

  const wobble = (a: number, r: number) =>
    r * (1 + 0.018 * Math.sin(a * 2 + 0.6) + 0.012 * Math.sin(a * 3 + 2.1 + r * 0.002) + 0.006 * Math.sin(a * 7 + r * 0.01));
  let r = 10;
  while (r < m * 1.03) {
    g.strokeStyle = `rgba(139,96,54,${0.1 + Math.random() * 0.3})`;
    g.lineWidth = 0.8 + Math.random() * 2.6;
    g.beginPath();
    for (let i = 0; i <= 180; i++) {
      const a = (i / 180) * Math.PI * 2;
      const d = wobble(a, r);
      g.lineTo(m + Math.cos(a) * d, m + Math.sin(a) * d);
    }
    g.stroke();
    r += 7 + Math.random() * 19;
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Ağaç diplerindeki yumuşak temas gölgesi. */
export function blobTexture() {
  const [c, g] = canvas(128, 128);
  const f = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  f.addColorStop(0, "rgba(60,36,14,.55)");
  f.addColorStop(0.5, "rgba(60,36,14,.2)");
  f.addColorStop(1, "rgba(60,36,14,0)");
  g.fillStyle = f;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}
