// The weekly mail, "Lo nuevo para vos": calls that appeared since the artist's last mail and fit their profile, and
// calls closing in the next three weeks they have not applied to. Built from the same ranking as Oportunidades
// (rankPrograms already drops applied, closed and ineligible calls), so the mail never says something the tool doesn't.
import { createHmac, timingSafeEqual } from "node:crypto";
import { dueDate, formatDay } from "./dates";
import { say } from "./en";
import { tr, type Lang } from "./i18n";
import { bestReason, fitsDiscipline, type Ranked } from "./match";

/** `ultimos`: closing within LAST_DAYS and not among the best fits. They do not take a place from `cierran`. */
export interface Digest { nuevas: Ranked[]; cierran: Ranked[]; ultimos: Ranked[] }

const SENDABLE = ["abierta", "cierra hoy", "próxima"];
const MAX = 5;
const SOON_DAYS = 21;
const LAST_DAYS = 3;   // the next weekly mail comes after they close

const addDays = (day: string, n: number) => new Date(Date.parse(day + "T12:00:00Z") + n * 864e5).toISOString().slice(0, 10);

/** null when there is nothing to say: no mail is better than an empty one. */
export function buildDigest(all: Ranked[], since: string, today: string): Digest | null {
  const ranked = all.filter(fitsDiscipline);   // a call that asks for what the artist does not do is on the site, not in their inbox
  const nuevas = ranked
    .filter((r) => r.program.first_seen_at && r.program.first_seen_at >= since && SENDABLE.includes(r.state.label))
    .slice(0, MAX);
  const ids = new Set(nuevas.map((r) => r.program.id));
  const limit = addDays(today, SOON_DAYS);
  const soonest = (a: Ranked, b: Ranked) => a.program.closes_at!.localeCompare(b.program.closes_at!);
  const closing = ranked
    .filter((r) => !ids.has(r.program.id) && !(r.program.opens_at && r.program.opens_at > today))
    .filter((r) => { const d = dueDate(r.program, today); return d !== null && d <= limit; });
  // the best fits, since the first to close are the same for everybody; then in the order they close
  const cierran = closing.slice(0, MAX).sort(soonest);
  const ultimos = closing.slice(MAX).filter((r) => r.program.closes_at! <= addDays(today, LAST_DAYS)).slice(0, MAX).sort(soonest);
  return nuevas.length || cierran.length ? { nuevas, cierran, ultimos } : null;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function renderDigestEmail(d: Digest, o: { name: string; baseUrl: string; unsubscribeUrl: string; lang?: Lang }) {
  const lang = o.lang ?? "es";
  const t = tr(lang);
  const first = o.name.trim().split(/\s+/)[0];
  const hola = first ? t(`Hola, ${first}`, `Hi, ${first}`) : t("Hola", "Hi");
  const n = d.nuevas.length;
  const c = d.cierran.length;
  const subject = n
    ? t(`${n} convocatoria${n > 1 ? "s nuevas" : " nueva"} para vos`, `${n} new open call${n > 1 ? "s" : ""} for you`)
    : t(`${c} cierre${c > 1 ? "s" : ""} en las próximas semanas`, `${c} call${c > 1 ? "s" : ""} closing in the coming weeks`);
  // /arte/en/... opens the tool in English and remembers it (proxy.ts)
  const site = `${o.baseUrl}/arte${lang === "en" ? "/en" : ""}`;
  const link = (r: Ranked) => `${site}/oportunidades/${encodeURIComponent(r.program.id)}`;
  const when = (r: Ranked) => (r.program.closes_at ? t(`cierra el ${formatDay(r.program.closes_at)}`, `closes ${formatDay(r.program.closes_at, "en")}`) : say(lang)(r.state.text));
  const line = (r: Ranked) => [r.program.name, r.program.organizer, when(r)].filter(Boolean).join(" · ");
  const why = (r: Ranked) => { const best = bestReason(r.reasons); return best && say(lang)(best); };
  const item = (r: Ranked) => [`- ${line(r)}`, why(r), link(r)].filter(Boolean).join("\n  ");
  const intro = t("Esto es lo que encontramos esta semana para tu perfil, sin las que ya postulaste.", "Here's what we found for your profile this week, minus the calls you've already applied to.");
  const [NUEVAS, CIERRAN] = [t("Nuevas para vos", "New for you"), t("Cierran pronto", "Closing soon")];
  const [ULTIMOS, pocas] = [t("Últimos días", "Last days"), t("Cierran en tres días o menos. Coinciden menos con tu perfil que las de arriba.", "They close within three days. They match your profile less than the ones above.")];
  const [todas, baja] = [t("Ver todas", "See all"), t("No recibir más este mail", "Unsubscribe")];

  const heading = (title: string) => `<h2 style="font:600 13px system-ui,sans-serif;letter-spacing:.12em;text-transform:uppercase;color:#175c41;margin:28px 0 8px">${title}</h2>`;
  const lastDays = !d.ultimos.length ? "" : `
    ${heading(ULTIMOS)}
    <p style="margin:0 0 8px;font:14px/1.45 system-ui,sans-serif;color:#4d5c52">${pocas}</p>
    ${d.ultimos.map((r) => `<p style="margin:0 0 8px;font:14px/1.45 system-ui,sans-serif;color:#4d5c52"><a href="${esc(link(r))}" style="color:#17231c">${esc(r.program.name)}</a> · ${esc([r.program.organizer, when(r)].filter(Boolean).join(" · "))}</p>`).join("\n    ")}`;
  const block = (title: string, list: Ranked[]) => !list.length ? "" : `
    ${heading(title)}
    ${list.map((r) => `
    <p style="margin:0 0 14px;font:15px/1.45 system-ui,sans-serif;color:#17231c">
      <a href="${esc(link(r))}" style="color:#17231c;font-weight:600">${esc(r.program.name)}</a><br>
      <span style="color:#4d5c52">${esc([r.program.organizer, when(r)].filter(Boolean).join(" · "))}</span>${why(r) ? `<br>
      <span style="color:#175c41">${esc(why(r)!)}</span>` : ""}
    </p>`).join("")}`;

  const html = `<!doctype html><html><body style="margin:0;background:#dfe9e1;padding:24px">
  <div style="max-width:560px;margin:0 auto;background:#fff;border-radius:16px;padding:28px">
    <p style="font:15px/1.45 system-ui,sans-serif;color:#17231c;margin:0">${esc(hola)}. ${esc(intro)}</p>
    ${block(NUEVAS, d.nuevas)}
    ${block(CIERRAN, d.cierran)}${lastDays}
    <p style="margin:28px 0 0"><a href="${esc(site)}/oportunidades" style="display:inline-block;background:#175c41;color:#fff;border-radius:999px;padding:10px 18px;font:500 14px system-ui,sans-serif;text-decoration:none">${todas}</a></p>
  </div>
  <p style="max-width:560px;margin:14px auto 0;font:12px system-ui,sans-serif;color:#4d5c52">${t("Te llega cada lunes porque tenés cuenta en Escena", "You get this every Monday because you have an Escena account")} · <a href="${esc(o.unsubscribeUrl)}" style="color:#4d5c52">${baja}</a></p>
</body></html>`;

  const text = [
    `${hola}. ${intro}`,
    ...(d.nuevas.length ? ["", NUEVAS.toUpperCase(), ...d.nuevas.map(item)] : []),
    ...(d.cierran.length ? ["", CIERRAN.toUpperCase(), ...d.cierran.map(item)] : []),
    ...(d.ultimos.length ? ["", ULTIMOS.toUpperCase(), pocas, ...d.ultimos.map((r) => `- ${line(r)}\n  ${link(r)}`)] : []),
    "", `${todas}: ${site}/oportunidades`, "", `${baja}: ${o.unsubscribeUrl}`,
  ].join("\n");
  return { subject, html, text };
}

/** The unsubscribe link works without logging in, so it carries a signature only the server can make. */
export const unsubscribeToken = (userId: string, secret: string) => createHmac("sha256", secret).update("arte-baja:" + userId).digest("hex").slice(0, 32);

export function validUnsubscribe(userId: string, token: string, secret: string): boolean {
  const want = Buffer.from(unsubscribeToken(userId, secret));
  const got = Buffer.from(token || "");
  return got.length === want.length && timingSafeEqual(got, want);
}
