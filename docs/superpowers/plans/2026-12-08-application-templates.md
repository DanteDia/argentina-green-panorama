# Application Templates Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (this machine runs work inline, per the owner's CLAUDE.md). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An artist uploads a call's instructions. Escena builds the application PDF in that exact format, filled from stored data, with AI help on the free text.

**Architecture:**
- Claude reads the instructions into a validated `AppTemplate` JSON, stored on the application.
- Pure functions resolve the fields, CV rows and works from the studio and a private owner-only store.
- A fill page edits what is missing.
- A react-pdf document renders the sections in order.

**Tech Stack:** Next.js 16.2.1 (server actions; read `node_modules/next/dist/docs/` first), Supabase, `@anthropic-ai/sdk`, `@react-pdf/renderer`, `sharp`, and vitest (`lib/**/__tests__/**/*.test.ts`, one file at a time: `npx vitest run <file> --maxWorkers=1`).

**Spec:** `docs/superpowers/specs/2026-12-08-application-templates-design.md`

## Global Constraints

- Private data (the `arte_private.data` values) never reaches the model, a log line, a public page or R2.
- Every model call first claims `claim_arte_ai`. Over the cap, the action says so and makes no call.
- Production migrations are re-runnable and applied by hand with the owner's OK (given 2026-12-08).
- One PR per slice, about 400 changed lines or fewer. Run tsc + eslint on changed files and the single test files before each commit. Conventional commits, with no AI attribution.
- UI copy is Spanish with English through `t(es, en)`, as the app does today. Code and comments are in English.

## Review Focus

1. **Claude returns a partial or malformed template.** `parseTemplate` keeps the valid sections and returns `null` when none are left. The page then offers "pegá el texto del instructivo". Test in Task 2.
2. **No birth date stored.** `age` resolves as `missing`, never `NaN`. Test in Task 2.
3. **Legal name missing or with compound surnames.** The file name uses the last word as the surname only when there is no comma ("Arola, Dante" form wins). With no legal name it falls back to the profile name, never `undefined`. Test in Task 2.
4. **No works inside the time window, or works without a year.** Fall back to the most recent works with images, and flag that they are outside the window. Never an empty section in silence. Test in Task 6.
5. **A private value leaking into the AI prompt.** `buildTextPrompt` output must not contain any `arte_private` value. Test in Task 8.

---

## PR 1 · Data

### Task 1: Migration

**Files:** Create `frontend/supabase/migrations/20261208000000_arte_application_templates.sql`

- [ ] Write it (idempotent):
  - `create table if not exists arte_private (user_id uuid primary key references auth.users(id) on delete cascade, data jsonb not null default '{}', updated_at timestamptz default now())`;
  - enable RLS, then `drop policy if exists` and recreate `"arte_private own row"` as `for all using (user_id = auth.uid()) with check (user_id = auth.uid())`;
  - `revoke all on arte_private from anon`, `grant select, insert, update, delete on arte_private to authenticated`;
  - `alter table arte_cv_items add column if not exists until text`;
  - drop and re-add the kind check with `'postgrad','course','project'` added;
  - `alter table arte_applications add column if not exists template jsonb, add column if not exists answers jsonb not null default '{}'`.
- [ ] Apply to production (VPS, `ARTE_DATABASE_URL`, `psql -v ON_ERROR_STOP=1`), then check: `\d arte_private`, insert a `course` CV row in a rolled-back transaction.

### Task 2: Template types and pure resolution

**Files:**
- Create `frontend/lib/arte/template.ts`.
- Modify `lib/arte/types.ts`: add `"postgrad" | "course" | "project"` to `CvKind`, and `until: string | null` to `CvItem`.
- Modify `lib/arte/cv.ts`, adding labels in both languages: es "Posgrado", "Cursos, talleres y clínicas", "Proyectos e investigaciones"; en "Postgraduate studies", "Courses, workshops and clinics", "Projects and research".
- Test `lib/arte/__tests__/template.test.ts`.

**Interfaces (produces):**
```ts
export const FIELD_KEYS: readonly FieldKey[]   // the spec's vocabulary
export type FieldKey = "legal_name" | "chosen_name" | "age" | "id_type" | "id_number" | "birth_date" | "birth_country" | "birth_province" | "birth_city" | "address" | "city" | "province" | "postal_code" | "phone" | "mobile" | "email" | "nationality" | "website" | "instagram";
export type CvGroup = "degree" | "postgrad" | "course" | "residency" | "award" | "solo" | "group" | "project" | "collection" | "press";
export type AppTemplate, Section            // exactly as in the spec
export function parseTemplate(raw: unknown): AppTemplate | null
export const GROUP_KINDS: Record<CvGroup, CvKind[]>   // degree→education, award→prize+grant, others 1:1
export type FieldSource = "profile" | "private" | "derived" | "missing";
export function resolveFields(fields: { key: string; label: string; optional?: boolean }[], src: { profile: ArteProfile; priv: Record<string, string>; authEmail: string | null; closesAt: string | null }): { key: string; label: string; value: string; source: FieldSource; optional: boolean }[]
export function fileNameFor(pattern: string | undefined, legalName: string | undefined, fallback: string): string   // ends in ".pdf"
```

- [ ] **Write the failing tests:**
  - `parseTemplate` keeps a valid UTDT-shaped template. This is the fixture `UTDT` in the test file: the 16 cover fields, 7 CV groups, a text section with 3 prompts, works `{max_images:10, since_years:3, sheet:true}`, links, `file_name "PA - {LAST}, {FIRST}"`, `max_mb 10`.
  - It drops a section with an unknown `kind` and a field whose key is neither in the vocabulary nor `custom:`.
  - It returns `null` for `{}`, for `"x"`, and for a template with no valid sections.
  - `resolveFields`:
    - `age` is computed at `closesAt`: birth `1991-12-09` and closes `2026-12-08` give `"34"`;
    - with no `birth_date`, age has source `missing` and value `""`;
    - `email` falls back to `authEmail` with source `profile`;
    - `id_number` is read from `priv` with source `private`;
    - `instagram` is read from the profile.
  - `fileNameFor("PA - {LAST}, {FIRST}", "Arola, Dante", "x")` gives `"PA - AROLA, DANTE.pdf"`.
  - `fileNameFor(…, "Dante Arola", "x")` gives `"PA - AROLA, DANTE.pdf"`.
  - `fileNameFor(…, undefined, "Dante Arola")` gives `"PA - AROLA, DANTE.pdf"`.
  - `fileNameFor(undefined, …)` gives `"<fallback>.pdf"`.
- [ ] **Run:** FAIL (module missing).
- [ ] **Implement.** No library: plain type guards.
- [ ] **Run:** PASS. Run tsc to fix every `Record<CvKind, …>` the new kinds break.
- [ ] **Commit:** `feat(arte): application template types, field resolution and file names`

### Task 3: Private store

**Files:** Create `frontend/lib/arte/private-data.ts`

**Interfaces (produces):**
- `loadPrivate(supabase, userId): Promise<Record<string, string>>`, which returns `{}` when there is no row;
- `savePrivate(supabase, userId, patch: Record<string, string>): Promise<void>`, which upserts, merges, and deletes keys with an empty value.

- [ ] Implement. Merge by reading the row and writing it back (one user, one row; a race only loses the user's own concurrent edit).
- [ ] tsc + eslint. Commit `feat(arte): owner-only private data store`.
- [ ] **PR 1:** fresh-context review, open the PR, merge.

## PR 2 · Instructions → template

### Task 4: Claude reads the instructions

**Files:** Modify `frontend/lib/arte/llm.ts`. Create `frontend/lib/arte/template-schema.ts`, which holds the JSON schema object mirroring `AppTemplate`.

**Interfaces (produces):** `readInstructions(input: { pdf?: Buffer; text?: string }): Promise<unknown | null>`

- [ ] Load the `claude-api` skill and check the current structured-output and PDF document-block syntax for `@anthropic-ai/sdk` before writing.
- [ ] Implement with `CLAUDE_MODEL`:
  - send the PDF as a base64 `document` block, or the text as-is;
  - the system prompt maps each requested datum to the vocabulary, else `custom:<snake_case>`, keeps the call's order and labels verbatim, and records the limits;
  - output is constrained by the schema.
- [ ] Without `ANTHROPIC_API_KEY`, return `null` (preview deployments).
- [ ] Log only the status and stop reason, never the content.
- [ ] Commit `feat(arte): read a call's instructions into a template with Claude`.

### Task 5: Upload and preview

**Files:**
- Create `app/arte/[lang]/(app)/postulaciones/[id]/formato/actions.ts` and `…/formato/page.tsx`.
- Modify `…/postulaciones/[id]/page.tsx`: add an aside card "Armar con el formato de la convocatoria →".

**Interfaces (produces):**
- `setTemplate(applicationId: string, form: FormData): Promise<{ ok: boolean; error?: string }>`. It reads `file` (application/pdf, ≤ 5 MB) or `text` (≤ 30 000 chars), claims the AI cap, then calls `readInstructions` and `parseTemplate`, and saves `arte_applications.template`.
- The page shows the upload form when `template` is null. Otherwise it shows the section titles and notes, plus "Releer instructivo".

- [ ] Implement. Use `PendingButton` (`components/arte/PendingButton.tsx`) for the submit, with "Leyendo el instructivo…".
- [ ] Verify in production with the UTDT PDF: the template shows 5 sections in order.
- [ ] Commit, review, PR, merge.

## PR 3 · Fill page

### Task 6: Pure selection of CV rows and works

**Files:** Modify `lib/arte/template.ts`. Test `lib/arte/__tests__/template.test.ts`.

**Interfaces (produces):**
- `cvRows(cv: CvItem[], group: CvGroup, chosen?: string[]): { item: CvItem; checked: boolean }[]`. When `chosen` is undefined, every confirmed item is checked. Rows are ordered by year, newest first.
- `pickWorks(works: ArteWork[], sec: { max_images?: number; since_years?: number }, closesAt: string | null, chosen?: string[]): { works: ArteWork[]; outsideWindow: boolean }`

- [ ] **Failing tests:**
  - `cvRows` with `award` returns both prize and grant items;
  - `pickWorks`:
    - keeps works dated within 3 years of 2026 (≥ 2023);
    - caps at `max_images`;
    - honours `chosen` order;
    - falls back to the most recent works with images and `outsideWindow: true` when none are in the window;
    - skips works with no image.
- [ ] Implement, run PASS, commit.

### Task 7: The page

**Files:** Modify `…/formato/page.tsx` and `…/formato/actions.ts`. Create `components/arte/TemplateForm.tsx` (client).

**Interfaces (produces), all server actions:**
- `savePrivateField(key: string, value: string)`
- `saveAnswers(applicationId: string, patch: Partial<Answers>)`
- `addCvItem(item: { kind: CvKind; title: string; org?: string; year?: string; until?: string })`

**Interfaces (types):** `Answers = { texts?: Record<number, string>; cv?: Partial<Record<CvGroup, string[]>>; works?: string[]; links?: Record<string, string> }`, where `texts` is keyed by section index.

- [ ] Render sections in order, as in the spec's sketch:
  - fields show their source chip, and missing ones are inputs that save on blur;
  - CV groups are checkbox lists plus an inline add form;
  - works show image thumbs (`signedUrls`), the sheet, a ⚠ for missing technique/dimensions/year, and up/down/remove;
  - links are inputs;
  - the text section is a placeholder until PR 4.
- [ ] Add "Borrar mis datos privados", which calls `savePrivate` with every key empty.
- [ ] Verify in production on the UTDT application. Commit, review, PR, merge.

## PR 4 · AI text

### Task 8: Draft and regenerate

**Files:** Create `lib/arte/template-text.ts` and test `lib/arte/__tests__/template-text.test.ts`. Modify the formato actions and `TemplateForm.tsx`.

**Interfaces (produces):**
- `buildTextPrompt(ctx: { studio: Pick<Studio,"profile"|"works"|"cv"|"texts">; program: Program; jury: { name: string; context: string[] }[]; section: TextSection; current?: string; note?: string }): { system: string; prompt: string }`
- `draftText(applicationId: string, sectionIndex: number, note?: string): Promise<{ text: string; capped: boolean }>` (server action, `maxTokens` 1500)

- [ ] **Failing tests:**
  - the prompt contains each of the section's prompts, the program name and each juror's context;
  - the system prompt contains "No nombres" for jurors and the word limit when set;
  - given a studio and a `priv` object with `id_number: "30111222"`, `address: "Calle Falsa 123"`, the output contains neither value (and `buildTextPrompt` takes no `priv` argument at all);
  - with `current` and `note`, the prompt carries both.
- [ ] Implement:
  - build the jury from `loadHistory(program.id, profile)`: take the latest jury year's people and their context labels;
  - `draftText` claims the cap, calls `complete`, and saves into `answers.texts[sectionIndex]`;
  - the UI has "Escribir un borrador con IA", a textarea that saves on blur, a live word count against `max_words`, and a note box with "Rehacer".
- [ ] Commit, review, PR, merge.

## PR 5 · PDF

### Task 9: Renderer and route

**Files:**
- Create `lib/arte/pdf/TemplateDocument.tsx` and `app/api/arte/formato/[applicationId]/route.ts`.
- Move `fit()` from the dossier route into `lib/arte/pdf/fit-image.ts` and import it from both routes.

**Interfaces (produces):** `GET /api/arte/formato/:applicationId` returns `application/pdf`, with `content-disposition` from `fileNameFor`, plus `x-formato-bytes` and `x-formato-limit-bytes`.

- [ ] The renderer covers, in order:
  - `fields`: "Label: value" lines;
  - `cv`: the group label, then the checked rows as "title · org · year–until";
  - `text`: the answer;
  - `works`: one image per page, with the sheet under it and the description as the memoria;
  - `links`: label and URL.
- [ ] `new_page` starts a new `<Page>`. Use A4, Helvetica and plain headings.
- [ ] Set the image budget to 90 % of `max_mb`, split per image.
- [ ] The fill page shows "Descargar PDF · <file name>". After download, it shows the size and a warning when over the limit.
- [ ] Verify in production: download the UTDT PDF. Check that it opens, the order matches the instructivo, the name is correct and it is under 10 MB.
- [ ] Commit, review, PR, merge.
