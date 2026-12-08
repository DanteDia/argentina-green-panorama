import sharp from "sharp";

/** Fallback when the works are all black, white and grey: a warm ink that sits with any photo. */
export const NEUTRAL_ACCENT = "#7a2e22";

const hsl = (r: number, g: number, b: number) => {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  if (!d) return [0, 0, l] as const;
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l] as const;
};
const hex = (h: number, s: number, l: number) => {
  const k = (n: number) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = (n: number) => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))));
  return `#${[f(0), f(8), f(4)].map((x) => x.toString(16).padStart(2, "0")).join("")}`;
};

/**
 * The accent of the artist's recent work: the hue that carries the most color across their images (RGB triplets),
 * darkened so it reads as text on white paper. Near-greyscale work keeps the neutral ink.
 */
export function accentFromPixels(images: Uint8Array[]): string {
  const bins = new Array(12).fill(0);
  let colored = 0, total = 0;
  for (const px of images) {
    for (let i = 0; i + 2 < px.length; i += 3) {
      total++;
      const [h, s, l] = hsl(px[i], px[i + 1], px[i + 2]);
      if (s < 0.22 || l < 0.12 || l > 0.9) continue;
      colored++;
      const b = Math.floor(((h + 15) % 360) / 30);   // bins centered on red, so 355° and 5° count together
      bins[b] += s;
    }
  }
  // ponytail: under 4% colored pixels the hue is noise (a reflection, a cable), not the work's palette
  if (!total || colored / total < 0.04) return NEUTRAL_ACCENT;
  const best = bins.indexOf(Math.max(...bins));
  return hex(best * 30, 0.5, 0.28);   // mid saturation, dark: legible as small text, never neon
}

/** Small RGB samples of the images, for `accentFromPixels`; unreadable images are skipped. */
export async function accentOf(images: (Buffer | null)[]): Promise<string> {
  const px = await Promise.all(images.filter((b): b is Buffer => !!b).map((b) =>
    sharp(b).resize(48, 48, { fit: "inside" }).removeAlpha().raw().toBuffer().then((x) => new Uint8Array(x)).catch(() => null)));
  return accentFromPixels(px.flatMap((x) => (x ? [x] : [])));
}
