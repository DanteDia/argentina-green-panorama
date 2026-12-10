import { describe, expect, it } from "vitest";
import { NEUTRAL_ACCENT, accentFromPixels } from "../pdf/palette";

const fill = (n: number, rgb: [number, number, number]) => Uint8Array.from({ length: n * 3 }, (_, i) => rgb[i % 3]);
const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

describe("accentFromPixels", () => {
  it("[caso:utdt-2027] keeps the neutral ink for black, white and grey work", () => {
    expect(accentFromPixels([fill(500, [10, 10, 10]), fill(500, [240, 240, 238]), fill(500, [128, 128, 128])])).toBe(NEUTRAL_ACCENT);
  });
  it("[caso:utdt-2027] takes the hue that carries the most color", () => {
    const [r, g, b] = channels(accentFromPixels([fill(400, [20, 20, 20]), fill(300, [40, 150, 140]), fill(50, [200, 40, 40])]));
    expect(g > r && b > r).toBe(true);
    const [r2, g2, b2] = channels(accentFromPixels([fill(400, [200, 60, 40])]));
    expect(r2 > g2 && r2 > b2).toBe(true);
  });
  it("[caso:utdt-2027] is dark enough to read as text on white", () => {
    const [r, g, b] = channels(accentFromPixels([fill(100, [255, 230, 0])]));
    expect(0.2126 * r + 0.7152 * g + 0.0722 * b).toBeLessThan(110);
  });
  it("[caso:utdt-2027] handles no images", () => {
    expect(accentFromPixels([])).toBe(NEUTRAL_ACCENT);
  });
});
