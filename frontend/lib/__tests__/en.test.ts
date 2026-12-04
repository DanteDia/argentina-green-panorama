import { describe, expect, it } from "vitest";
import { en } from "@/lib/arte/en";

describe("en", () => {
  it("translates the app's own sentences, dates included", () => {
    expect(en("Cierra en 12 días · 15 dic")).toBe("Closes in 12 days · Dec 15");
    expect(en("Abre el 3 mar · cierra el 30 abr")).toBe("Opens Mar 3 · closes Apr 30");
    expect(en("Suele abrir en marzo (cierre ~abr) · la última cerró el 20 abr de 2025 · fecha a confirmar"))
      .toBe("It usually opens in March (cierre ~abr) · the last one closed Apr 20 2025 · date to be confirmed");
    expect(en("Su convocatoria suele ser en junio (junio) · fecha a confirmar")).toBe("Its call is usually in June (June) · date to be confirmed");
    expect(en("La organiza Fundación Andreani, que ya es parte de tu escena")).toBe("Organized by Fundación Andreani, already part of your scene");
    expect(en("obras (tenés 3, sumá hasta 6)")).toBe("works (you have 3, add up to 6)");
    expect(en("No pude leer tu Instagram (no existe esa cuenta). Podés completar a mano.")).toBe("Couldn't read your Instagram (no such account). You can fill it in by hand.");
    expect(en("Jurado de Salón 25 de mayo")).toBe("Juror of Salón 25 de mayo");
    expect(en("Trabaja en museo de arte moderno")).toBe("Works at museo de arte moderno");
    expect(en("Jurado de Premio 1 mar")).toBe("Juror of Premio 1 mar");
    expect(en("vínculo con museo Museo de la Mujer")).toBe("linked to the museum Museo de la Mujer");
    expect(en("próxima")).toBe("upcoming");
    expect(en("comparten galería Acéfala")).toBe("you share the gallery Acéfala");
    expect(en("Completar perfil: bio corta")).toBe("Complete profile: short bio");
    expect(en("Jurado de Premio Andreani (2024)")).toBe("Juror of Premio Andreani (2024)");
    expect(en("Un texto que no conoce")).toBe("Un texto que no conoce");
  });
});
