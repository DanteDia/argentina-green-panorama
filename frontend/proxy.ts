import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { DEFAULT_TIPO, isTipo } from "@/lib/arte/escena";

// Public pages need no session: skipping the auth round trip keeps them fast and cacheable.
const PUBLIC = /^\/arte(\/?$|\/(escena|datos|baja)(\/|$)|\/a\/)/;

// Keeps the Supabase session fresh for the Arte career tool (cookie refresh before render).
export async function proxy(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;
  // The scene directory without a search is the same for everyone: serve the cached page for its type.
  if (pathname === "/arte/escena" && !searchParams.get("q")) {
    const tipo = searchParams.get("tipo");
    return NextResponse.rewrite(new URL(`/arte/escena/tipo/${isTipo(tipo) ? tipo : DEFAULT_TIPO}`, request.url));
  }
  if (PUBLIC.test(pathname)) return NextResponse.next();
  let response = NextResponse.next({ request });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return response;
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });
  // refreshes the session cookie; getClaims checks the token locally when it can instead of calling Auth every click
  await supabase.auth.getClaims();
  return response;
}

export const config = { matcher: ["/arte/:path*"] };
