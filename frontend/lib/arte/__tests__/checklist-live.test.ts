import { describe, expect, it } from "vitest";
import { liveGaps } from "../checklist";

describe("liveGaps", () => {
  const items = [
    { key: "gap:fichas técnicas (2 obras sin técnica o medidas)", label: "Completar perfil: fichas técnicas (2 obras sin técnica o medidas)", done: false },
    { key: "gap:imágenes en todas las obras", label: "Completar perfil: imágenes en todas las obras", done: false },
    { key: "bases", label: "Leer las bases oficiales", done: false },
  ];
  it("[caso:utdt-2027] marks a gap done once the profile no longer misses it", () => {
    const out = liveGaps(items, ["imágenes en todas las obras"]);
    expect(out[0].done).toBe(true);
    expect(out[1].done).toBe(false);
  });
  it("[caso:utdt-2027] updates the count while the gap is still open", () => {
    expect(liveGaps(items, ["fichas técnicas (1 obras sin técnica o medidas)"])[0].label).toBe("Completar perfil: fichas técnicas (1 obras sin técnica o medidas)");
  });
  it("[caso:utdt-2027] leaves the other steps alone", () => {
    expect(liveGaps(items, [])[2]).toEqual(items[2]);
  });
});
