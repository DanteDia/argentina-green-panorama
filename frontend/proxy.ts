import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { DEFAULT_TIPO, isTipo } from "@/lib/arte/escena";
import { asLang, LANG_COOKIE } from "@/lib/arte/i18n";

// Public pages need no session: skipping the auth round trip keeps them fast and cacheable.
const PUBLIC = /^\/arte(\/?$|\/(escena|datos|baja|subir)(\/|$)|\/a\/)/;

// Keeps the Supabase session fresh for the Arte career tool (cookie refresh before render).
export async function proxy(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;
  if (pathname.startsWith("/arte/auth/")) return NextResponse.next();
  // /arte/en/... is a shareable link to the English site: remember the choice and drop the prefix
  const pref = pathname.match(/^\/arte\/(es|en)(\/.*)?$/);
  if (pref) {
    const to = request.nextUrl.clone();
    to.pathname = `/arte${pref[2] || ""}`;
    const r = NextResponse.redirect(to);
    r.cookies.set(LANG_COOKIE, pref[1], { path: "/", maxAge: 31536000, sameSite: "lax" });
    return r;
  }
  // every page is served from app/arte/[lang]: same URL, one cached copy per language
  const lang = asLang(request.cookies.get(LANG_COOKIE)?.value);
  const target = request.nextUrl.clone();
  target.pathname = `/arte/${lang}${pathname.slice("/arte".length)}`;
  // The scene directory without a search or a filter is the same for everyone: serve the cached page for its type.
  if (pathname === "/arte/escena" && !["q", "disciplina", "ciudad"].some((k) => searchParams.get(k))) {
    const tipo = searchParams.get("tipo");
    return NextResponse.rewrite(new URL(`/arte/${lang}/escena/tipo/${isTipo(tipo) ? tipo : DEFAULT_TIPO}`, request.url));
  }
  if (PUBLIC.test(pathname)) return NextResponse.rewrite(target);
  let response = NextResponse.rewrite(target, { request });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return response;
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.rewrite(target, { request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });
  // refreshes the session cookie; getClaims checks the token locally when it can instead of calling Auth every click
  await supabase.auth.getClaims();
  return response;
}

export const config = { matcher: ["/arte/:path*"] };
