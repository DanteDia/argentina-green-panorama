"use client";
import { createContext, useContext } from "react";
import { LANG_COOKIE, tr, type Lang } from "@/lib/arte/i18n";

const Ctx = createContext<Lang>("es");
export const LangProvider = ({ lang, children }: { lang: Lang; children: React.ReactNode }) => <Ctx.Provider value={lang}>{children}</Ctx.Provider>;
export const useLang = () => useContext(Ctx);
/** Client components: `const t = useTr(); t("Guardar", "Save")`. */
export const useTr = () => tr(useContext(Ctx));

export function LangToggle() {
  const lang = useLang();
  const set = (l: Lang) => {
    if (l === lang) return;
    document.cookie = `${LANG_COOKIE}=${l}; path=/; max-age=31536000; samesite=lax`;
    window.location.reload();   // the proxy picks the cookie up and serves the page in the other language
  };
  return (
    <div className="fixed bottom-4 right-4 z-50 flex rounded-full border border-[var(--line)] bg-white/90 p-0.5 text-xs shadow-sm backdrop-blur" role="group" aria-label="Idioma / Language">
      {(["es", "en"] as const).map((l) => (
        <button key={l} type="button" onClick={() => set(l)} aria-pressed={l === lang}
          className={`rounded-full px-2.5 py-1 uppercase ${l === lang ? "bg-[var(--ink)] font-medium text-[#f1f7f2]" : "text-[var(--ink-2)]"}`}>{l}</button>
      ))}
    </div>
  );
}
