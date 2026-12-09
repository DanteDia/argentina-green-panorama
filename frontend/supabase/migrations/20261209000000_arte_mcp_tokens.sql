-- Escena for chat assistants (MCP): one secret connector URL per artist, stored only as its sha256.
-- Re-runnable. See docs/superpowers/specs/2026-12-08-artist-mcp-design.md

create table if not exists arte_mcp_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  token_hash text not null unique,
  label text,
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz,
  -- one-time photo upload link (/arte/subir/<code>): the code's sha256, the work it adds to, and when it stops working
  upload_code_hash text,
  upload_work_id uuid references arte_works(id) on delete set null,
  upload_expires_at timestamptz,
  -- image fetches today (day = YYYY-MM-DD), for the daily cap
  day text,
  day_count int not null default 0
);
alter table arte_mcp_tokens add column if not exists upload_code_hash text;
alter table arte_mcp_tokens add column if not exists upload_work_id uuid references arte_works(id) on delete set null;
alter table arte_mcp_tokens add column if not exists upload_expires_at timestamptz;
alter table arte_mcp_tokens add column if not exists day text;
alter table arte_mcp_tokens add column if not exists day_count int not null default 0;
create index if not exists idx_arte_mcp_tokens_user on arte_mcp_tokens (user_id);
create unique index if not exists idx_arte_mcp_tokens_upload on arte_mcp_tokens (upload_code_hash) where upload_code_hash is not null;

-- The owner sees their tokens and can revoke them. Tokens are created only by the service role (a server action).
alter table arte_mcp_tokens enable row level security;
drop policy if exists "arte_mcp_tokens own select" on arte_mcp_tokens;
create policy "arte_mcp_tokens own select" on arte_mcp_tokens for select using (user_id = auth.uid());
drop policy if exists "arte_mcp_tokens own revoke" on arte_mcp_tokens;
create policy "arte_mcp_tokens own revoke" on arte_mcp_tokens for update using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke all on arte_mcp_tokens from anon, authenticated;   -- Supabase default privileges also grant truncate
grant select on arte_mcp_tokens to authenticated;
grant update (revoked_at) on arte_mcp_tokens to authenticated;   -- the artist may only revoke; nothing else on the row
grant all on arte_mcp_tokens to service_role;
