# Escena MCP for artists: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: use superpowers:executing-plans. Implement every task yourself in this session and do not dispatch subagents. Steps use checkbox (`- [ ]`) syntax.

**Goal:** An artist pastes one secret URL into Claude.ai or ChatGPT as a custom connector. From then on their chat can read and update their Escena profile, works, images and CV, list the open calls that match them, and guide them through the platform.

**Architecture:**
- One stateless MCP route in the Next.js app, `app/api/arte/mcp/[token]/route.ts`, over streamable HTTP, built with `mcp-handler`.
- The token resolves to a user through a new `arte_mcp_tokens` table.
- Each tool is a small handler in `lib/arte/mcp/` that takes `(db, userId, input)`. Handlers are tested against a Supabase stub.
- A profile page issues and revokes tokens.
- A one-time upload page covers photos that are not online.

**Tech stack:**
- Next.js 16.2.1. Read `frontend/node_modules/next/dist/docs/` for route handlers.
- Supabase.
- zod. Use the version in `package.json`, or install it if it is missing.
- `mcp-handler` 2.x (2.5.0 as of today; its peer is `@modelcontextprotocol/server` ^2). After installing, read its README in `node_modules` and follow it, not older examples.
- sharp, which is already a dependency.
- Vitest. Run one file at a time with `npx vitest run <file> --maxWorkers=1`; it only picks up `lib/**/__tests__/**/*.test.ts`.

**Spec:** `docs/superpowers/specs/2026-12-08-artist-mcp-design.md`. Read it first.

## PRs
Merge in this order. Each PR stays under about 400 lines.

1. **PR 1, `feat/mcp-core` → `main`: Tasks 1 and 2** (token table migration, token helpers, tool handlers and their tests).
   - Nothing calls this code yet, so merging it is harmless, even before the migration is applied.
2. **PR 2, `feat/mcp-endpoint`: Task 3** (the MCP route, limits, safe image fetch).
   - It needs PR 1. Tonight, branch it from `feat/mcp-core` and open it as a **draft whose base is `feat/mcp-core`**, and write that in the body.
   - After PR 1 merges, Dante (from the Mac) merges `main` into it and retargets it to `main`. It must not merge before the migration is applied to production.
3. **PR 3, `feat/mcp-connect`: Tasks 4 and 5** (the connect page and the upload page).
   - Same arrangement: branch it from `feat/mcp-endpoint` and open it as a draft with that base. It is retargeted after PR 2 merges.

Do not push straight to `main`. Do not merge anything.

## Global constraints
- **Repo:** `~/work/artme/argentina-green-panorama` on the HP. The app is in `frontend/`.
  - Start with `git switch main && git pull`.
  - Push each branch as soon as it has its first commit.
  - Open each PR as a draft with `gh pr create --draft`. The body says what problem the PR solves, what evidence shows it works, and what it does not cover.
- **Never** merge, apply migrations to production, touch Supabase or Vercel settings, or create or copy `.env` files. No step needs the production database: tests use stubs.
- **Commits:** conventional commits, with **no `Co-Authored-By` and no AI attribution** in commits or PR bodies.
- **Private data:** `arte_private` and `loadPrivate` are **never** read by MCP code. Every query is scoped by the resolved `user_id`.
- **Language:** code, comments and identifiers in English. UI copy in Spanish, with English through `t(es, en)`. Server instructions in both languages.
- **Finish:**
  - Run `npx tsc --noEmit -p .` and eslint on the changed files, and run every new test file.
  - Write `~/logs/mcp-report.md`.
  - Stop any dev server you started.

## Review focus
1. **Token isolation:** a token for artist A can never read or write artist B's rows. Every write handler gets a test for this.
2. **SSRF in `add_work_image_from_url`:**
   - `localhost`, `169.254.169.254`, private IPs (including one behind a DNS name) and redirects to any of them are refused.
   - Non-image content types are refused.
   - Bodies over 15 MB are cut off.
3. **The model saving invented data:** the server instructions say to ask the artist before saving. Handlers trim values, cap lengths and drop empties.
4. **Revoked or unknown tokens:** answer 404 with no hint. Hashes are compared in constant time.
5. **Duplicate CV entries:** if the chat calls `add_cv_items` twice, entries with the same kind and title (case-insensitive) are skipped.

---

### Task 1: Tokens (PR 1)

**Files:**
- Create `frontend/supabase/migrations/20261209000000_arte_mcp_tokens.sql`. It must be re-runnable.
  - The table as described in the spec.
  - Plus `upload_code_hash text`, `upload_work_id uuid` and `upload_expires_at timestamptz` for Task 5.
  - Plus `day text` and `day_count int default 0` for the daily limit.
  - RLS: the owner can select the row and update `revoked_at`.
  - Grants: `revoke all … from anon, authenticated`, then grant select and update to `authenticated` and all to `service_role`. This copies the pattern in `20261208000000_arte_application_templates.sql`.
- Create `frontend/lib/arte/mcp/tokens.ts` with:
  - `newToken(): { token: string; hash: string }`: 32 random bytes as base64url, hashed with sha256 hex.
  - `hashToken(token: string): string`
  - `resolveToken(db, token): Promise<string | null>`: returns the user id, or null when the token is revoked or unknown. It also sets `last_used_at`.
- Test `frontend/lib/arte/__tests__/mcp-tokens.test.ts`:
  - the hash is stable;
  - 1000 draws give 1000 distinct tokens;
  - `resolveToken` returns null for a revoked row and for an unknown hash.

- [ ] Write the tests and see them fail. Implement, then see them pass.
- [ ] Commit `feat(arte): MCP connector tokens`, push `feat/mcp-core`, and open the PR 1 draft.

### Task 2: Tool handlers (PR 1)

**File:** `frontend/lib/arte/mcp/tools.ts`. Each export has the form `async (db, userId, input) => result`, and its zod input schema is exported next to it.

- `escena_status`
  - Reads `loadStudio(db, userId)` from `lib/arte/data.ts`.
  - Returns the missing public profile fields.
  - Returns counts: works, works without images, works missing technique, year or dimensions, and CV items.
  - Returns `next`: up to 3 `{ step, url }`, with URLs under `https://industriesverified.com/arte/...`.
- `get_profile` and `update_profile`
  - Public fields only.
  - Reuse `mergeProfile` and `upsertProfile`, the way `saveProfile` in `app/arte/[lang]/(app)/perfil/actions.ts` does. You may move shared code into `lib/arte/` as long as behavior does not change.
- `list_works`, `create_work` and `update_work`
  - Fields: title, year, technique, dimensions, series, `description` (technical), `concept`, `link` (passed through `webLink` from `lib/arte/guards.ts`) and `public`.
  - Caps: title 200 characters, texts 4000.
  - `update_work` checks that the work belongs to `userId`.
- `add_cv_items`
  - Kinds come from `CvKind` in `lib/arte/types.ts`.
  - Skips duplicates; sets `source: "mcp"` and `confirmed: true`.
  - Mirrors `addCvItems` in perfil/actions.
- `list_calls`
  - Uses the same ranking as `app/arte/[lang]/(app)/hoy/page.tsx`: `rankPrograms` from `lib/arte/match.ts`, then `lastCallsFirst` and `fitsDiscipline`. Read how that page builds the context and the program list, and reuse it.
  - Returns at most 15 items of `{ id, name, organizer, closes_at, reasons, url }`.
- `get_call`
  - Returns one program with its requirements.
  - Adds the jury when there is a history, through `loadHistory` as used in `postulaciones/[id]/formato/actions.ts`.

**Test** `frontend/lib/arte/__tests__/mcp-tools.test.ts`, with a stub `db` that records queries:
- `update_work` on another user's work is refused;
- `create_work` drops a `javascript:` link and caps the title;
- `add_cv_items` skips a duplicate;
- `escena_status` lists the statement as missing when it is empty.

- [ ] Write the tests and see them fail. Implement, then see them pass.
- [ ] Commit `feat(arte): MCP tool handlers` and push.

### Task 3: The MCP route (PR 2)

**Files:**
- `frontend/app/api/arte/mcp/[token]/route.ts`
  - `runtime = "nodejs"`, `maxDuration = 60`.
  - Resolve the token first, and answer 404 when it is unknown.
  - Then build the server with `mcp-handler`. Register each Task 2 tool with its zod schema and a one-line description in English and Spanish.
  - Server instructions in English and Spanish, exactly as the spec's "Server instructions" section says.
  - Handle the HTTP methods the library requires.
- `frontend/lib/arte/mcp/limits.ts`
  - At most 60 calls per minute per token, counted in memory.
  - The daily count of image fetches lives on the token row.
- `frontend/lib/arte/mcp/fetch-image.ts`, with `fetchImage(url): Promise<Buffer>`:
  - resolve DNS and check every address with `isPublicAddress` from `lib/arte/guards.ts`;
  - follow at most 3 redirects by hand, checking each one;
  - require an image/* content type;
  - stream the body with a 15 MB cap;
  - re-encode with sharp to JPEG, longest side at most 2400 px.
- The `add_work_image_from_url` tool
  - Calls `fetchImage`.
  - Uploads the result to `arte-private` at `${userId}/works/${uuid}.jpg` through the service client.
  - Appends the path to `images` of a work that `userId` owns.

**Test** `frontend/lib/arte/__tests__/mcp-fetch-image.test.ts`, with DNS and fetch stubbed:
- `localhost`, `169.254.169.254`, `10.0.0.5` and a redirect to `127.0.0.1` are refused;
- `text/html` is refused;
- a body over the cap is refused.

**Local check:**
- Run `cd frontend && npm run dev`.
- POST an MCP `initialize` to `http://localhost:3000/api/arte/mcp/<fake>` with curl. With no database, the token lookup fails and the route must answer 404. That is the expected result.
- Stop the dev server.

- [ ] Write the tests and see them fail. Implement, then see them pass. Run the local check.
- [ ] Commit `feat(arte): MCP endpoint for chat assistants`, push `feat/mcp-endpoint`, and open the PR 2 draft with base `feat/mcp-core`.

### Task 4: Connect page (PR 3)

**Files:**
- `frontend/app/arte/[lang]/(app)/perfil/conectar/page.tsx` and its `actions.ts`
  - `createToken(label)` returns the plain token once.
  - `revokeToken(id)` revokes it.
- A small client component that:
  - shows `https://industriesverified.com/api/arte/mcp/<token>` once, with a copy button;
  - lists tokens with when each was last used, and a revoke button that asks for confirmation;
  - gives step-by-step instructions for Claude.ai and for ChatGPT, as in the spec;
  - shows a sample first message.
- A link card on `/arte/perfil`.

- [ ] Run tsc and eslint. Commit `feat(arte): connect your chat assistant to Escena` and push `feat/mcp-connect`.

### Task 5: Upload page (PR 3)

**Files:**
- The `get_upload_link` tool in `lib/arte/mcp/tools.ts`: a one-time code bound to the user and the work, stored hashed on the token row, valid for 30 minutes.
- `frontend/app/arte/[lang]/subir/[code]/page.tsx`
  - It checks the code on the server and shows the work's title.
  - It accepts image files and uploads them through a server action that checks the code again, consumes it, and appends the paths with `ownPaths`.
  - The page needs no login: the code is the credential, which is why it is single-use and short-lived.
- **Test** in `mcp-tools.test.ts`: the code expires and works only once.

- [ ] Write the tests and see them fail. Implement, then see them pass.
- [ ] Commit `feat(arte): one-time photo upload link for chat assistants`, push, and open the PR 3 draft with base `feat/mcp-endpoint`.

### Task 6: Report
- [ ] Write `~/logs/mcp-report.md` with:
  - the PR links in merge order;
  - the test and tsc results;
  - Dante's steps: apply `20261209000000_arte_mcp_tokens.sql` to production with his OK, merge PR 1, retarget and merge PRs 2 and 3, then try the connector in Claude.ai with a real token;
  - open questions;
  - every deviation from this plan, and why.
