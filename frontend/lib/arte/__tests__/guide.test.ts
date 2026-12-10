import { describe, expect, it } from "vitest";
import { buildAssemblePrompt, buildGuidePrompt, parseGuide } from "../guide";
import type { TextCtx } from "../template-text";

const ctx: TextCtx & { alumni: { name: string; context: string[] }[] } = {
  profile: { name: "Dante Arola", base_city: "Buenos Aires", mediums: ["instalación"], themes: ["identidad"] },
  works: [], cv: [], texts: { statement: { en: "I work with images that are not mine." } },
  program: { name: "GlogauAIR On-line Residency", organizer: "GlogauAIR", description: "Three months online, studio visits.", benefit: null },
  jury: [{ name: "Jurado Uno", context: ["curated X"] }],
  alumni: [{ name: "Artista Previa", context: ["video, archive"] }],
  section: { kind: "text", title: "Share with us what you expect from the program. Which are your goals?", prompts: ["This helps us understand your motivations"], max_words: 100, new_page: false },
};

describe("buildGuidePrompt", () => {
  it("[caso:glogauair-online] asks for tips and small personal questions, never for the text itself", () => {
    const { system, prompt } = buildGuidePrompt(ctx);
    expect(system).toMatch(/no escribas el texto/i);
    expect(system).toMatch(/CONSEJOS:/);
    expect(system).toMatch(/PREGUNTAS:/);
    expect(prompt).toContain("Which are your goals?");
    expect(prompt).toContain("Artista Previa");   // past participants tell what the program takes
    expect(prompt).toContain("Jurado Uno");
  });
});

describe("parseGuide", () => {
  it("[caso:glogauair-online] reads the tips and questions, and caps them", () => {
    const g = parseGuide("CONSEJOS:\n- Sé concreto con los tres meses.\n- Nombrá una obra.\n- a\n- b\nPREGUNTAS:\n1. ¿Qué querés que cambie para marzo?\n2) ¿Qué no podés hacer solo?\n- ¿Con qué obra?\n- q4\n- q5\n- q6");
    expect(g).toEqual({
      tips: ["Sé concreto con los tres meses.", "Nombrá una obra.", "a"],
      questions: ["¿Qué querés que cambie para marzo?", "¿Qué no podés hacer solo?", "¿Con qué obra?", "q4", "q5"],
    });
  });
  it("[caso:glogauair-online] reads markdown headings and questions on the heading line", () => {
    expect(parseGuide("**CONSEJOS:**\n- x\n**PREGUNTAS:** ¿Uno?\n- ¿Dos?")?.questions).toEqual(["¿Uno?", "¿Dos?"]);
  });
  it("is null without questions", () => {
    expect(parseGuide("CONSEJOS:\n- x")).toBeNull();
    expect(parseGuide("")).toBeNull();
  });
});

describe("buildAssemblePrompt", () => {
  it("[caso:glogauair-online] joins only the artist's answers, in their words, within the limit", () => {
    const { system, prompt } = buildAssemblePrompt(ctx.section, ["¿Qué querés que cambie?", "¿Qué no podés hacer solo?"], ["terminar la serie de viento", ""]);
    expect(system).toMatch(/solo lo que el artista respondió/i);
    expect(system).toMatch(/no agregues ideas/i);
    expect(system).toContain("100");
    expect(system).toMatch(/preguntas son solo contexto/i);   // "sí" to an AI question must not put the AI's idea in the text
    expect(prompt).toContain("terminar la serie de viento");
    expect(prompt).not.toContain("¿Qué no podés hacer solo?");   // an unanswered question adds nothing
  });
});
