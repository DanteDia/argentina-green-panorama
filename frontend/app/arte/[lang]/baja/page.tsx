// The weekly mail's unsubscribe page. It acts only on a button press: mail scanners open links, and a link that
// unsubscribed by itself would unsubscribe artists who never asked.
import Link from "next/link";
import { setDigest } from "./actions";
import { asLang, tr } from "@/lib/arte/i18n";

export default async function Baja({ params, searchParams }: { params: Promise<{ lang: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const t = tr(asLang((await params).lang));
  const ok = sp.u && sp.t && !sp.error;
  return (
    <main className="mx-auto max-w-md px-5 py-16">
      <Link href="/arte" className="eyebrow">← Escena</Link>
      <div className="card mt-6 p-6">
        <h1 className="display text-2xl">{t("El mail de los lunes", "The Monday email")}</h1>
        {!ok ? (
          <p className="mt-3 muted">{t("Este link no es válido. Abrí el último mail que te llegó y usá el link de abajo de todo.", "This link is not valid. Open the last email you got and use the link at the very bottom.")}</p>
        ) : sp.listo === "baja" ? (
          <>
            <p className="mt-3">{t("Listo, no te lo mandamos más. Las oportunidades siguen en tu cuenta.", "Done, we won't send it anymore. The opportunities are still in your account.")}</p>
            <form action={setDigest} className="mt-4"><input type="hidden" name="u" value={sp.u} /><input type="hidden" name="t" value={sp.t} /><button className="btn btn-ghost">{t("Volver a recibirlo", "Get it again")}</button></form>
          </>
        ) : (
          <>
            <p className="mt-3">{sp.listo === "alta" ? t("Listo, te lo volvemos a mandar cada lunes.", "Done, we'll send it again every Monday.") : t("Cada lunes te mandamos las convocatorias nuevas para tu perfil y las que cierran pronto.", "Every Monday we send you the new calls for your profile and the ones closing soon.")}</p>
            {sp.listo !== "alta" && (
              <form action={setDigest} className="mt-4"><input type="hidden" name="u" value={sp.u} /><input type="hidden" name="t" value={sp.t} /><input type="hidden" name="off" value="1" /><button className="btn btn-primary">{t("No recibir más este mail", "Stop getting this email")}</button></form>
            )}
          </>
        )}
      </div>
    </main>
  );
}
