# Escena for chat assistants (MCP) — design

**Date:** 2026-12-08 · **Status:** approved by Dante to plan; built after 22:00 on the HP node.

## Why
Almost every artist already uses ChatGPT, Claude or Gemini **in the web chat**, and most already have a portfolio (a site, Instagram, a PDF). Onboarding to Escena means retyping all that. If their chat assistant can talk to Escena, it can load their profile, works, photos and CV from what they already have, and then guide them through the platform. Escena's real value is the scraped database of calls, the alerts and the application flow. The MCP is the doorway that gets artists' data in, and it shows them that value.

## Goals
- An artist connects Escena to the web chat of Claude or ChatGPT in under 2 minutes, with no install.
- From the chat, they can:
  - read and update their profile (name, city, bio, statement, mediums, themes, links);
  - create and update works: title, year, technique, dimensions, series, technical description, conceptual description and link;
  - add images to works;
  - add CV entries;
  - see their matched open calls with deadlines;
  - see what is missing from their profile and what to do next on the platform.
- Images work from any web chat (see Images).

## Non-goals (first version)
- Private ID data (`arte_private`: DNI, address, birth date…). It is **never exposed through the MCP**, because the model on the other end is a third party. The design rule from the application-templates spec stands.
- Filling or submitting applications from the chat. The chat can list calls and link to the application page; the format and PDF flow stays on the site.
- Deleting works or CV entries from the chat. A wrong tool call must not destroy data; see the work-deleted incident of 2026-12-08.
- Gemini: its web app has no remote-MCP connectors that artists can add. Revisit when it does.
- Full OAuth sign-in (slice 2, below).

## Anti-goals
- The chat inventing works, prizes or shows. Tools save what the artist gives. Server instructions tell the model to confirm with the artist before saving and never to fill gaps with guesses.
- Anything that lets one artist's connection read or write another artist's data.

## Approaches considered
1. **Secret connector URL per artist (chosen for v1).**
   - How: Escena gives each artist a URL like `https://industriesverified.com/api/arte/mcp/<token>`. They paste it as a custom connector with "no authentication". Claude.ai custom connectors and ChatGPT developer-mode connectors both accept a no-auth remote server over streamable HTTP.
   - Token: a random 32-byte token, stored hashed. It can be revoked and regenerated from the profile page.
   - Pros: no change to Supabase auth settings, ships tonight, and works in both chats. Cons: whoever has the URL has the access, so it is shown once, revocable, and scoped to Escena data that is not private.
2. **OAuth 2.1 through Supabase Auth's OAuth server.**
   - What it needs:
     - turning on the OAuth server and dynamic client registration in the Supabase dashboard;
     - an **asymmetric JWT signing key**, a project-wide auth change that needs Dante's explicit OK and care so existing sessions survive;
     - a consent page;
     - protected-resource metadata.
   - This is the proper long-term path and the one a public "Escena" connector directory listing would need. It is **slice 2**, after v1 proves the tools.
3. Local MCP (stdio) or a desktop extension. Rejected: 99% of artists use the web chat.

## Design (v1)
**Endpoint.** `app/api/arte/mcp/[token]/route.ts`.
- MCP over streamable HTTP, stateless, Node runtime. Use the `mcp-handler` package; check its current major version and its peer `@modelcontextprotocol/*` package against its README before writing code.
- The token resolves to a `user_id` through `arte_mcp_tokens` (service role). Then every query runs as that artist: scope each query by `user_id`, or mint a per-request client that respects RLS. Never call a service-role query without the `user_id` filter.
- An unknown or revoked token gets 404 with no detail. Use a constant-time compare of hashes.

**Data.** New migration `arte_mcp_tokens`:
- Columns: `id`, `user_id` (references auth.users, on delete cascade), `token_hash text unique`, `label`, `created_at`, `last_used_at`, `revoked_at`.
- RLS: the owner can select and revoke. Only the service role inserts, through a server action.
- **Applying it to production needs Dante's OK.** The HP run writes it but does not apply it.

**Tools.** Thin wrappers over the same code the site uses; inputs are validated with zod.

| Tool | Does |
|---|---|
| `escena_status` | What's filled and what's missing (profile fields, number of works with and without images or sheets, CV size), plus the next 3 steps with site links. The guide's backbone. |
| `get_profile` / `update_profile` | Public profile fields only. |
| `list_works` / `create_work` / `update_work` | Includes `concept` and `link`. `link` goes through `webLink` in `lib/arte/guards.ts`. |
| `add_work_image_from_url` | Fetches a public image URL server-side: SSRF guard with `isPublicAddress` from guards, image/* only, ≤ 15 MB, re-encoded to JPEG with `sharp`. Uploads to `arte-private/<uid>/works/<uuid>.jpg` and appends it to the work. |
| `get_upload_link` | Returns a one-time, 30-minute link to `/arte/subir/<code>`, where the artist drops photos from their device into a chosen work. |
| `add_cv_items` | Bulk add with kind, title, org, year and until, flagged with source `"mcp"`. Duplicates (same kind and title, case-insensitive) are skipped. |
| `list_calls` | Open calls ranked for this artist (the same ranking as /arte/hoy), with deadline, fit reason and site link. |
| `get_call` | One call's details: requirements, deadline, jury if known. |

**Server instructions** are sent on initialize, in Spanish and English. The model:
- greets the artist;
- calls `escena_status` first;
- asks for their portfolio link or files;
- proposes what it will save and **asks before saving**;
- never invents data;
- never asks for ID data;
- for photos, prefers `add_work_image_from_url` when the image is online, otherwise sends the artist the `get_upload_link`.

**Images.** Web chats can't reliably hand an uploaded file to a remote tool. Claude's file-transfer extension is beta, and ChatGPT's behaviour isn't documented. So v1 uses two paths that work everywhere: a URL fetch, and a one-time upload page on Escena. The upload page uses the same storage upload as `WorkForm`, so codes are stored hashed, with a 30-minute expiry, single use, and bound to one user and one work.

**Site UI.** `/arte/perfil/conectar` ("Conectá tu asistente"):
- generate a token, shown once and then masked;
- copy the URL;
- step-by-step instructions for Claude.ai (Settings → Connectors → Add custom connector) and ChatGPT (Settings → Apps & Connectors → developer mode → create);
- the token list with last use and a revoke button;
- a sample first message: "Conectate a Escena y cargá mi portfolio desde <link>".

A card on /arte/perfil links to it.

**Limits.** Per token: 60 tool calls per minute and 200 image fetches per day, enforced in memory per instance plus a daily counter in the token row. This is enough to stop a runaway loop.

## What's left to the builder
- Copy, exact zod schemas, file layout under `lib/arte/mcp/`.
- How to unit-test tool handlers (inject a supabase stub).

## Slice 2 (not tonight)
- OAuth via Supabase OAuth server, with the dashboard change and the asymmetric key under Dante's OK.
- A directory listing.
- The file-transfer extension once it's out of beta.
- Gemini.
