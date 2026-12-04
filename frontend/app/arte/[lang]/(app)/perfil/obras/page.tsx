import Link from "next/link";
import { requireUser } from "@/lib/arte/supabase-server";
import { loadStudio, signedUrls } from "@/lib/arte/data";
import { ProfileTabs } from "@/components/arte/ProfileTabs";
import { WorkGrid } from "@/components/arte/WorkGrid";
import { asLang, tr } from "@/lib/arte/i18n";

export default async function Obras({ params }: { params: Promise<{ lang: string }> }) {
  const t = tr(asLang((await params).lang));
  const { user, supabase } = await requireUser();
  const { works } = await loadStudio(supabase, user.id);
  const previews = await signedUrls(supabase, works.flatMap((w) => w.images));
  return (
    <div className="max-w-5xl">
      <p className="eyebrow">{t("Perfil", "Profile")}</p>
      <h1 className="display mt-2 text-4xl">{t("Obras", "Works")}</h1>
      <p className="mt-2 muted">{t(`${works.length} obras · con ficha técnica completa podemos armar cualquier dossier. ¿Tu obra está en Instagram o en tu web?`, `${works.length} works · with full technical details we can build any dossier. Is your work on Instagram or your website?`)} <Link href="/arte/onboarding" className="underline">{t("Traela de ahí", "Bring it from there")}</Link>.</p>
      <ProfileTabs />
      <WorkGrid userId={user.id} works={works} previews={previews} />
    </div>
  );
}
