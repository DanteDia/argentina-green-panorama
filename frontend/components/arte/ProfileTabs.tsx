"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLang, useTr } from "./LangProvider";
import { say } from "@/lib/arte/en";

const TABS = [["/arte/perfil", "Datos y textos", "Details and texts"], ["/arte/perfil/obras", "Obras", "Works"], ["/arte/perfil/cv", "CV", "CV"]] as const;

export function ProfileTabs() {
  const path = usePathname();
  const t = useTr();
  return (
    <div className="mt-6 flex gap-2 border-b border-[var(--line)]">
      {TABS.map(([href, es, en]) => (
        <Link key={href} href={href} className={`-mb-px border-b-2 px-3 py-2 text-sm ${path === href ? "border-[var(--ink)] font-medium" : "border-transparent muted hover:text-[var(--ink)]"}`}>{t(es, en)}</Link>
      ))}
    </div>
  );
}

export function Meter({ score, todo }: { score: number; todo: { label: string; href: string }[] }) {
  const t = useTr(), L = say(useLang());
  return (
    <div className="card p-5">
      {/* the score and bar are the obvious click target: send them to the next thing to complete */}
      <Link href={todo[0]?.href ?? "/arte/perfil"} className="block" aria-label={`${t("Completar perfil", "Complete profile")}: ${score}%`}>
        <div className="flex items-baseline justify-between">
          <p className="eyebrow">{t("Tu perfil para postular", "Your profile for applying")}</p>
          <p className="display text-3xl">{score}%</p>
        </div>
        <div className="mt-3 h-1.5 rounded-full bg-[var(--paper-2)]"><div className="h-1.5 rounded-full bg-[var(--ink)]" style={{ width: `${score}%` }} /></div>
      </Link>
      {todo.length > 0 && (
        <p className="mt-3 text-sm text-[var(--ink-2)]">{t("Siguiente:", "Next:")} <Link href={todo[0].href} className="font-medium underline decoration-[var(--line)] underline-offset-4 hover:decoration-[var(--ink)]">{L(todo[0].label)} →</Link></p>
      )}
      {todo.length > 1 && (
        <details className="mt-2 text-sm">
          <summary className="cursor-pointer muted">{t(`y ${todo.length - 1} más`, `and ${todo.length - 1} more`)}</summary>
          <ul className="mt-2 space-y-1">
            {todo.slice(1).map((x) => <li key={x.label}><Link href={x.href} className="hover:underline">→ {L(x.label)}</Link></li>)}
          </ul>
        </details>
      )}
    </div>
  );
}
