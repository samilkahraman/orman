export interface Spot {
  x: number;
  z: number;
  height: number;
  shape: number;
  tone: number;
  turn: number;
}

export const SHAPES = 6;
export const TONES = [
  "#5f7a5c", "#7f9775", "#45604a", "#9aab86", "#6d8a72", // renklendirilmiş ahşap
  "#dcb98a", "#c99a63", "#8d6244", "#e6cfa9", // akçaağaç, meşe, ceviz, huş
];

const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const SPACING = 1.5;

function rng(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

/** Ağaçlar ortadan dışa, dikilme sırasıyla ayçiçeği sarmalında durur. Biçim kimliğe bağlı, hep aynıdır. */
export function spotFor(id: string, index: number): Spot {
  const r = rng(id);
  const radius = SPACING * Math.sqrt(index + 0.6);
  const angle = index * GOLDEN;
  return {
    x: Math.cos(angle) * radius + (r() - 0.5) * 0.45,
    z: Math.sin(angle) * radius + (r() - 0.5) * 0.45,
    height: 1.7 + r() * 1.5,
    shape: Math.floor(r() * SHAPES),
    tone: Math.floor(r() * TONES.length),
    turn: r() * Math.PI * 2,
  };
}

export const forestRadius = (count: number) => SPACING * Math.sqrt(count + 0.6) + 1.6;
