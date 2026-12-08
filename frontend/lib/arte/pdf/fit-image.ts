import sharp from "sharp";

/** Fit one image under `budget` bytes: shrink side and quality until it fits (JPEG); null when even the smallest is over. */
export async function fitImage(buf: ArrayBuffer, budget: number): Promise<Buffer | null> {
  for (const [side, q] of [[2000, 85], [1600, 80], [1300, 75], [1000, 70], [800, 62], [600, 55]] as const) {
    const out = await sharp(Buffer.from(buf)).rotate().resize(side, side, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: q, mozjpeg: true }).toBuffer();
    if (out.length <= budget) return out;
  }
  return null;
}
