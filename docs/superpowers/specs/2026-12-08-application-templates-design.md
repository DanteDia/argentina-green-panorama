# Application templates: build an application in the call's own format

Date: 2026-12-08 · Status: proposed · First use: UTDT Programa de Artistas (Arte XIX), closes 2026-12-08 22:00

## Intent

Many calls ask for one PDF in a strict format and reject anything else. The UTDT instructivo is an example ("Cualquier solicitud que no responda a este formato será automáticamente rechazada"). It asks for:

- a cover page of personal and ID data;
- a page of CV sections;
- a page of free text;
- documentation pages with a technical sheet per image;
- a file name pattern and a size limit.

Most of this repeats from call to call. The artist should type each repeated fact once, ever. The platform fills the format from what it already knows. The parts that need the artist's voice right now (the text) are written together with the AI. The AI is informed by the program and its jury.

## Goals

- The artist uploads a call's instructions (PDF, or pasted text) on an application. Escena turns them into a **template**: the sections in order, with the fields, limits and rules each asks for.
- Every template field is resolved from stored data. What is missing is asked once and **saved for every later application**.
- Personal/ID data (DNI, full birth date, address, postal code, phones) is stored **privately**. Only its owner reads it, and it never goes to the AI, a public page or R2.
- CV sections are filled from the artist's CV, by the sub-fields the call asks for (institution, title, from/to; name, venue, date). The artist ticks which items go in.
- Free-text sections get an AI draft. The draft is built from the artist's statement, bios, works and CV, the program's description, and what the jury members do elsewhere (curated, direct, founded). The artist edits it and can ask for another version with a note ("shorter", "less academic"). A word limit, when the call sets one, is counted live.
- Works section: picks images within the call's limit and time window (UTDT: max 10, last 3 years, weighted to the last 2). Each image gets its technical sheet and an optional short description. Missing sheet data is flagged.
- One click gives a PDF in the call's order and page breaks. It is named by the call's pattern (`PA - APELLIDO, NOMBRE.pdf`), and its weight is checked against the limit.

## Non-goals

- Submitting the call's own online form (the artist does that; UTDT asks for it after the PDF).
- Secondary documents in this slice, such as UTDT's separate scholarship PDF. The same flow can take that instructivo later.
- Sharing one artist's extracted template with other artists applying to the same call. This waits until we trust extraction; a wrong template would mislead everyone.
- A visual design editor for the PDF.

## Anti-goals (failure even if it works)

- A text that reads as AI and not as the artist, or that flatters or names the jurors.
- Any private datum reaching the model, a log line, a public page or R2.
- A PDF that breaks the call's format: wrong order, missing section, wrong name, over the size limit. Some calls reject on format alone.
- Asking the artist again for something Escena already has.

## Constraints

- Next.js 16.2.1 app in `frontend/` (read `node_modules/next/dist/docs/` before writing routes or actions). Supabase on the free plan (Nano): keep queries few.
- Claude through the official SDK (`lib/arte/llm.ts`, `ANTHROPIC_API_KEY` in Production only, model `claude-opus-5-5`). Every model call claims the daily cap `claim_arte_ai`.
- Production schema changes need the owner's explicit OK. Migrations are re-runnable and applied by hand (`CLAUDE.md`).
- PRs of about 400 lines or fewer.
- Strict TDD for the pure logic.

## Approaches

| | Approach | Trade-off |
|---|---|---|
| **A (chosen)** | Instructions → template JSON read by Claude, mapped to a fixed field vocabulary, filled from stored data, rendered to PDF | Works for any call with no code per call. Costs one model call per uploaded instructivo, and the template has to be checked by the artist. |
| B | Write the UTDT format by hand in code | Fastest tonight, but every new call starts from zero. It defeats the purpose. |
| C | Show a filled form the artist copies by hand | Easy, but does not produce the PDF, which is the slow part. |

The owner picked A on 2026-12-08.

## Design

### Template (what Claude extracts)

```ts
interface AppTemplate {
  file_name?: string;          // pattern with tokens: "PA - {LAST}, {FIRST}"
  max_mb?: number;
  notes: string[];             // rules worth showing ("cada imagen con su ficha técnica")
  sections: Section[];         // in the call's order
}
type Section = { title: string; new_page: boolean } & (
  | { kind: "fields"; fields: { key: FieldKey | `custom:${string}`; label: string; optional?: boolean }[] }
  | { kind: "cv"; groups: { key: CvGroup; label: string; columns: string[] }[] }
  | { kind: "text"; prompts: string[]; max_words?: number }
  | { kind: "works"; max_images?: number; since_years?: number; sheet: boolean; note?: string; links?: { label: string; max_minutes?: number }[] }
  | { kind: "links"; items: { label: string; max_minutes?: number; optional?: boolean }[] }
);
```

- **FieldKey vocabulary**: `legal_name`, `chosen_name`, `age`, `id_type`, `id_number`, `birth_date`, `birth_country`, `birth_province`, `birth_city`, `address`, `city`, `province`, `postal_code`, `phone`, `mobile`, `email`, `nationality`, `website`, `instagram`. Anything else is `custom:<snake_case>` and is stored under that key too, so it is also asked only once.
- **CvGroup vocabulary**: `degree`, `postgrad`, `course` (courses, workshops, clinics), `residency`, `award` (prizes, grants, distinctions), `solo`, `group`, `project` (research, collaborations), `collection`, `press`.
- Claude reads the PDF as a document block and answers through a JSON schema (structured output). `parseTemplate` validates the answer in code and drops unknown kinds and keys. The artist sees the template before anything is filled, and can re-read it.

### Data

One migration (re-runnable):

- `arte_private (user_id uuid primary key references auth.users on delete cascade, data jsonb not null default '{}', updated_at timestamptz)`. RLS lets the owner select, insert, update and delete their own row. It is granted to `authenticated` only and never to `anon`. Keys are the FieldKey vocabulary plus `custom:*`.
- `arte_cv_items`: the kind check adds `postgrad`, `course` and `project`. The new column `until text` holds the end year; `year` stays as the start or single date. `education` is `degree`.
- `arte_applications`: add `template jsonb` (the extracted template) and `answers jsonb`. `answers` holds the text per section, the chosen CV item ids per group, the chosen work ids, and link values.

### Field resolution (pure, tested)

`resolveFields(template, { profile, private, authEmail, closesAt })` returns each field with its value and source (`profile` | `private` | `derived` | `missing`).

- Public facts come from the profile: website, instagram, nationality, and birth city/country from `birth_place` when private has none.
- `age` is derived from `birth_date` at the call's closing date.
- `email` falls back to the login email.
- Anything else comes from `arte_private`.

Saving a missing field writes `arte_private` and never the public profile.

### The fill page: `/arte/postulaciones/[id]/formato`

One column, in the template's order. A sketch:

```
Programa de Artistas UTDT · formato de la convocatoria        [Releer instructivo]
Reglas: PDF "PA - APELLIDO, NOMBRE" · máx 10 MB · cada imagen con su ficha técnica

CARÁTULA                                                       14/16 completos
  Nombre/s y apellido/s (como en tu DNI)   Dante Arola            · privado
  Edad                                     34                     · calculado
  Tipo y número de DNI                     [ DNI ][__________]    · falta → se guarda para siempre
1.ª PÁGINA
  Estudios de grado      ☑ UBA · Lic. en Artes · 2010–2015   [+ agregar]
  Cursos / talleres      ☐ ...                                [+ agregar]
2.ª PÁGINA · texto
  Consignas: práctica · obsesiones · proyecciones
  [Escribir un borrador con IA]   [ textarea ]   312 palabras
  [Rehacer con una indicación: ________ ]
3.ª PÁGINA en adelante · obras (8/10, 2023–2026)
  [img] Título · 2025 · técnica · medidas    ⚠ faltan medidas
OPTATIVO · links          [ video para el jurado (≤1 min) ________ ]

                                    [Descargar PDF · PA - AROLA, DANTE.pdf]
```

Edits save on blur, through server actions, the same way the dossier page saves today.

### AI text

`draftSectionText(ctx, section, note?)` in `lib/arte/`. It reuses `complete` and the `claim_arte_ai` cap, like `regenerateLetter`.

- **Input:** the section's prompts and word limit, the artist's statement, bios, works (titles, techniques, series, descriptions) and CV, the program's name and description, and the jury from `loadHistory`. The jury input is the latest jury's names with what each curated, directs or founded.
- **The system prompt says:**
  - write in first person, in the artist's own register (use their statement's phrasing);
  - answer each prompt;
  - never mention the jurors, and use them only to know what this jury pays attention to;
  - no invented facts;
  - respect the limit.
- **Excluded:** private data.

### Works

Candidates are works with images, a year at or after `closesYear - since_years`, and the most recent first. Ties are broken by the existing `rankWorks` overlap with the call text. The default is up to `max_images`. The artist reorders, swaps or removes. A sheet is title, year, technique and dimensions, plus `description` as the short memoria when present. Missing parts are flagged on the page, not invented.

### PDF

`lib/arte/pdf/TemplateDocument.tsx` (react-pdf, already installed) renders sections in order, with a new page where `new_page`. The look is plain and typographic (A4, one sans face, the call's labels as headings). The route sits next to the dossier route and reuses its image-budget compression, so the file stays under `max_mb`. The file name comes from the pattern, using the legal name (surname uppercase). If the result is over the limit, the page says so with the size.

### Privacy

- Owner-only RLS on `arte_private`.
- The model only ever sees the instructivo and the artist's public material, which is the same material letters use today.
- Logs never print field values.
- The page has "Borrar mis datos privados", and the data page (`/arte/datos`) covers it.

## Delivery

Each slice is one PR of about 400 lines or fewer, tested and merged in order:

1. **Data:** migration, types, vocabulary, `parseTemplate`, `resolveFields`, private store read/write, plus tests. The prod migration needs the owner's OK.
2. **Instructions → template:** upload/paste on the application, the Claude structured read, and template preview.
3. **Fill page:** fields, CV groups (with `until` and the new kinds), works, links.
4. **AI text:** draft, a regenerate-with-note option, and a word count.
5. **PDF:** renderer, route, name, and weight check.

Target: UTDT usable by mid-afternoon on 2026-12-08, leaving the artist hours to write and review before 22:00.

## Left to the builder

- Exact prompts.
- Layout details within the sketch.
- Image compression thresholds.
- Error copy.

## Calls made without asking (check these)

- Templates are per application, not shared across artists (see Non-goals).
- Private data lives in one owner-only jsonb row, not in typed columns, so a new field a call asks for needs no migration.
- New personal fields go only to the private store, even ones that look public (phone, address).
- CV dates: the existing `year` is the start, plus a new `until`; no month precision.
- The PDF look is plain and typographic. UTDT judges content, and the format rules are about order and naming.
