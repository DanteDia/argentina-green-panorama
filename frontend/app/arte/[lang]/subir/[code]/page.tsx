// The one-time photo upload page a chat assistant sends (get_upload_link). No login: the code in the URL is the
// credential, so it is single use, lasts 30 minutes and is bound to one artist and one work.
import Link from "next/link";
import { connection } from "next/server";
import { createAdminSupabase } from "@/lib/arte/supabase-server";
import { checkUploadCode } from "@/lib/arte/mcp/upload";
import { asLang, tr } from "@/lib/arte/i18n";
import { UploadPhotos } from "@/components/arte/UploadPhotos";

export const metadata = { robots: { index: false, follow: false } };

export default async function Subir({ params }: { params: Promise<{ lang: string; code: string }> }) {
  await connection();
  const { lang, code } = await params;
  const t = tr(asLang(lang));
  const live = await (async () => checkUploadCode(createAdminSupabase(), code))().catch(() => null);   // no database: the same "not valid" page
  return (
    <main className="mx-auto max-w-md px-5 py-16">
      <Link href="/arte" className="eyebrow">← Escena</Link>
      <div className="card mt-6 p-6">
        <h1 className="display text-2xl">{t("Subí tus fotos", "Upload your photos")}</h1>
        {live ? (
          <>
            <p className="mt-3">{t("Se suman a tu obra", "They are added to your work")} <strong>{live.title}</strong>.</p>
            <UploadPhotos code={code} />
          </>
        ) : (
          <p className="mt-3 muted">{t("Este link ya se usó o venció (dura 30 minutos). Pedile uno nuevo a tu asistente, o subí las fotos desde tu perfil.",
            "This link was already used or has expired (it lasts 30 minutes). Ask your assistant for a new one, or upload the photos from your profile.")}</p>
        )}
      </div>
    </main>
  );
}
