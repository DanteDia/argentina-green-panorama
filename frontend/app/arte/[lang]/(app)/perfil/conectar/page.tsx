import Link from "next/link";
import { requireUser } from "@/lib/arte/supabase-server";
import { asLang, tr } from "@/lib/arte/i18n";
import { ConnectAssistant, type TokenRow } from "@/components/arte/ConnectAssistant";

export default async function Conectar({ params }: { params: Promise<{ lang: string }> }) {
  const lang = asLang((await params).lang);
  const t = tr(lang);
  const { user, supabase } = await requireUser();
  const { data } = await supabase.from("arte_mcp_tokens").select("id, label, created_at, last_used_at")
    .eq("user_id", user.id).is("revoked_at", null).order("created_at", { ascending: false });
  return (
    <div className="max-w-3xl">
      <p className="eyebrow"><Link href="/arte/perfil" className="hover:underline">{t("Perfil", "Profile")}</Link></p>
      <h1 className="display mt-2 text-4xl">{t("Conectá tu asistente", "Connect your assistant")}</h1>
      <p className="mt-2 text-[var(--ink-2)]">{t(
        "Si ya usás Claude o ChatGPT, conectalo a Escena: le pasás el link de tu web, tu Instagram o tu PDF y carga tu perfil, tus obras, tus fotos y tu CV. Te pregunta antes de guardar cada cosa.",
        "If you already use Claude or ChatGPT, connect it to Escena: give it your website, Instagram or PDF and it loads your profile, works, photos and CV. It asks you before saving anything.")}</p>
      <p className="mt-2 text-sm muted">{t(
        "Tu asistente no ve tus datos privados (DNI, domicilio, fecha de nacimiento) y no puede borrar nada.",
        "Your assistant can't see your private data (ID, address, birth date) and can't delete anything.")}</p>
      <ConnectAssistant tokens={(data ?? []) as TokenRow[]} />
    </div>
  );
}
