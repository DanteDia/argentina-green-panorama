// The dated career of an artist or a curator: each line with its year, what it was and a link to the post or site it was read from.
import Link from "next/link";
import type { LinkedLine } from "@/lib/arte/career";
import { tr, type Lang } from "@/lib/arte/i18n";

const FIRST = 12;

export function Career({ lines, lang }: { lines: LinkedLine[]; lang: Lang }) {
  const t = tr(lang), rest = lines.slice(FIRST);
  const rows = (some: LinkedLine[]) => (
    <ul className="mt-3 space-y-2 text-sm">
      {some.map((l, i) => (
        <li key={i} className="grid grid-cols-[3rem_minmax(0,1fr)] gap-x-3">
          <span className="muted tabular-nums">{l.year === some[i - 1]?.year ? "" : l.year || <abbr title={t("sin fecha", "no date")} className="no-underline">{t("s/f", "n.d.")}</abbr>}</span>
          <span className="min-w-0 break-words"><span className="muted">{l.label} · </span>
            <span lang="es">{l.pieces.map((x, k) => typeof x === "string" ? x : <Link key={k} href={`/arte/escena/${x.id}`} className="underline decoration-[var(--line)] underline-offset-2 hover:decoration-current">{x.name}</Link>)}</span>
            {" "}<a href={l.href} target="_blank" rel="noopener noreferrer nofollow" className="ml-1 text-[11px] muted underline">{t("fuente", "source")}</a></span>
        </li>
      ))}
    </ul>
  );
  return (
    <section className="card p-5">
      <h2 className="eyebrow">{t("Trayectoria", "Career")}</h2>
      {rows(lines.slice(0, FIRST))}
      {!!rest.length && <details className="mt-3"><summary className="cursor-pointer text-sm underline">{t(`Ver ${rest.length} más`, `See ${rest.length} more`)}</summary>{rows(rest)}</details>}
    </section>
  );
}
