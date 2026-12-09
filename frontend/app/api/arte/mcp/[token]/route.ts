// Escena for chat assistants: an MCP server over streamable HTTP, one secret URL per artist
// (https://industriesverified.com/api/arte/mcp/<token>), added as a custom connector in Claude.ai or ChatGPT.
// Stateless: every request resolves the token and builds the server for that artist.
import { createMcpHandler } from "mcp-handler";
import { createAdminSupabase } from "@/lib/arte/supabase-server";
import { hashToken, resolveToken } from "@/lib/arte/mcp/tokens";
import { INSTRUCTIONS, registerTools, SERVER_INFO } from "@/lib/arte/mcp/server";

export const runtime = "nodejs";
export const maxDuration = 60;

const notFound = () => new Response("Not found", { status: 404 });

async function handle(req: Request, ctx: { params: Promise<{ token: string }> }): Promise<Response> {
  const { token } = await ctx.params;
  let db, userId: string | null = null;
  try {
    db = createAdminSupabase();
    userId = await resolveToken(db, token);
  } catch {
    userId = null;   // no database (or it failed): same answer as an unknown token, no detail
  }
  if (!db || !userId) return notFound();
  const uid = userId, client = db;
  const handler = createMcpHandler((server) => registerTools(server, client, uid, hashToken(token)), { serverInfo: SERVER_INFO, instructions: INSTRUCTIONS });
  return handler(req);
}

export { handle as GET, handle as POST, handle as DELETE };
