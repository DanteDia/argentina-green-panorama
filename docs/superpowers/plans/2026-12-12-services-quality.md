# Services quality: build plan

**Spec:** `docs/superpowers/specs/2026-12-12-services-quality-design.md` (approved by Dante, 2026-12-12). Read it first.
**Goal:** make the existing Escena pages clearly better with data already collected. No new tools, pages or systems.

Two repos. **S** = this one (`DanteDia/argentina-green-panorama`, app in `frontend/`). **P** = `DanteDia/escena-arte`.

## Global constraints

- One task, one PR, at most 400 changed lines. Test first: see it fail, then pass. Fresh review by a subagent before each PR.
- Read the open items in the repo's cases README before changing anything (`docs/arte/casos/` in S, `docs/casos/` in P).
- No HikerAPI calls. No new paid API use: anything recurring that would call Claude through the API key needs Dante's OK
  with a cost estimate, so build it switched off and write the estimate.
- No production migrations and no messages to artists. Never print or commit secrets.
- Only facts with a public source are shown. Never show inferred traits, or who follows whom.
- Pages must look complete for the 88% of artists without a reading.
- UI text in Spanish (rioplatense) and English through `tr(lang)`, like its neighbours.
- S deploys itself on merge to `main` (about 12 builds a day: do not push more than needed). P does not: after merging a P
  task, add it to "Waiting for the VPS" in the progress file. S can go live days before P: every S change must look right
  with the data production has today.
- The daily sync writes production. No change may delete or rewrite rows without a cap: past the cap it stops, changes
  nothing and says so (as `ARTE_PODAR_TOPE` does). State in the PR how many production rows the first run will change.
- Evaluation reports name no real artist: use node ids in git.

## Review focus

1. A profile with no reading, or a reading with empty lists: no empty headings.
2. A tie whose other end is not public: never named.
3. Year-crossing dates: "inaugura 4/2" posted in December is next year's; a date before the post is not an opening.
4. A common or short programme name ("Salón", "Beca") must not link artists to the wrong programme.
5. An artist who follows nobody on the map and has no CV still gets useful results.

## PRs

### Task 0 (S). Repair the local base
- `supabase start` fails at `20261206000000_graph_scope.sql`: `column x.verification_tx does not exist`. Production has
  columns that `20261030000000_graph_baseline.sql` lacks. Add them to the baseline with `add column if not exists`, so
  production is unaffected. Nodes need `verification_tx`, `verification_attempts`, `verification_failure_reason` and
  `verification_details`; edges need `verification_tx` too (the sync reads it). Most types are in `backend/seed/schema.sql`.
- Two tests in `lib/arte/__tests__/escena.test.ts` are stale: sections now carry `type`. Update the expectations.
- Done when `supabase start` works from zero and the whole suite passes.

### Task 1 (S). Measure before changing
- A script, run by hand against the local database, that scores the services for 20 read artists as if each were the user.
  Choose them with a fixed seed across career lengths and cities, at least 8 outside Buenos Aires city.
- For each: top 10 calls (`rankPrograms`), top 10 venues (`affineVenues`), top 10 artists (`affineArtists`), and the CV lines
  `mapImport` drafts. Build the profile only from what onboarding would give today.
- Output: JSON plus a readable table in `docs/arte/evaluacion/2026-12-antes.md`. Judge each list by the spec's three
  measures and say why for the doubtful ones. Re-run at the end as `...-despues.md`, same artists.
- Load the local database by running P's `sync_supabase.py` with no `ARTE_DATABASE_URL` (it defaults to the local one).

### Task 2 (P). Ties lost when a type arrives as a list
- `sanear()` in `leer_artistas_ia.py`: in `personas_y_lugares`, a `relacion` or `tipo` that is a one-item list becomes that item.
  More than one item: keep the entry once per valid relation. Test `test_caso_lecturas_piloto_...` with a real shape.
- The dropped counts are only in the live service's journal on the HP (`journalctl --user -u escena-lecturas`): list the
  accounts with 10 or more from there. Their bundles may be gone: rebuild them from `ig_posts` with
  `lectura_ficha.escribir_paquete`, never with `leer_artistas.py --handles`, which pays HikerAPI. Queuing runs on the VPS.

### Task 3 (P). City, not a default
- Nodes get `region = 'CABA'` by default, so 16,094 of 16,669 published artists claim it. It is a
  SQLite column default (`db.py`), so editing it does not change the live database, and `upsert_node` fills only empty
  fields, so curated regions lose to it. Insert NULL explicitly, plus one backfill that keeps a region only when something
  supports it (a reading's `base`, a curated source, an address). It rewrites about 16,000 production rows once, on a
  small database: write them in batches and say so in "Waiting for the VPS".
- S: the profile shows the reading's city when there is one (spec, step 1).
- Check in S that a null region or cluster shows nothing, not "null", in the directory, profile and map.

### Task 4 (P, then S). Only real shows in Today
- `eventos()` in `sync_supabase.py`: `starts_on` is the date of the show read from the caption, never the post's date. Keep a
  post only when it has an opening or show word, a readable date on or after the post's day, and a title with letters.
  `ends_on` when the caption gives a range. "Hasta el 30 de enero" alone: `starts_on` null, `ends_on` that date.
- The upsert today updates only title and artists: update `starts_on`, `ends_on` and `source` too. Remove stored `ig-` rows
  that no longer qualify only if their post was found in the cache and judged; a post missing from the cache changes nothing.
  The first run will remove most of the 837 rows, so the cap needs an explicit one-time flag.
- The venues' captions are not in `arte.db`: `~/work/artme/datos/eventos-posts.json` on the HP has them.
- Title: the show's name when quoted or on its own line; else "Muestra en <venue>". Never an emoji or a sentence.
- Test with at least 12 real captions (accents, "4/12 19HS", "hasta el 30 de enero", two dates, a past recap, English).
  Check 50 extracted events by hand; under 90% right is not ready.
- S, `hoy/page.tsx`: upcoming and current shows only, venues from the artist's scene first, then their city, then Argentina.
  Nothing qualifies: the section does not appear.

### Task 5 (P). Are the facts good enough to show?
- Sample 50 published, read profiles (fixed seed). For each tie type in Task 6 and each field in Task 7, compare with the
  cited post's caption in `ig_posts`. Table by type: right, wrong, cannot tell.
- A type or field under 90% right stays hidden; write which in the report (`docs/casos/`), with examples. Fix the cause
  when it is a code error. This decides what Tasks 6 and 7 show.

### Task 6 (S). Show the ties the readings found
- `TYPES` in `lib/arte/escena.ts` gains, when Task 5 clears them: `expuso_con`, `colaboro_con`, `coautor`, `curado_por`, `curo_a`,
  `premiado_por`, `residencia_en`, `docente_de`, `alumno_de`, `comparte_taller`. Group by meaning: one section "Trabajó con" for
  `colaboro_con`, `coautor`, `comparte_taller` (the page keys details by the section's type, so each item needs its own);
  join it with the existing `colabora_con` sections; `curo_a` and `curado_por` are one relationship seen from both sides.
- Keep `menciona` and `etiquetado` out. Check every other reader of `SHOWN_TYPES` (history, portfolio, map).

### Task 7 (S). What the artist does, and their career
- Profile page: disciplines and up to 6 themes as plain text, then a dated career timeline (solo, group, prizes, residencies,
  fairs, collections), newest first, each line linked to its source. From `extra.lectura`, already in `ficha/<id>.json`.
- Entries typed `otro` are left out. Themes only if short (up to 5 words). Merge an entry that repeats a tie already shown.
  An entry's `post` can be a post code, "web", "perfil" or null: link the post, the site or the account; with null, omit it.
- Directory (P first, then S): `publicar_r2.py` writes `indice.json` with four fields. Add discipline and city if it stays
  within about 3 MB, then filter by them. S must accept the old four-field rows.

### Task 8 (P). Rules of every open call
- Read each future call's page and rules PDF (reuse `verificar_curados.py` helpers) and fill eligibility and requirements in the
  shapes of `lib/arte/types.ts`, each field with its sentence in `evidence`. No sentence, no field.
- Backlog: read on the HP with `claude -p --model sonnet`, output a JSON file that a small importer loads. Daily new calls:
  same reader through the API key, switched off, with the monthly estimate written down.
- Store in a table of its own in `arte.db`, keyed by programme and page hash, merged inside `programas()` at sync time. The
  loaders delete and rebuild `programas` rows and each sync recomputes these fields by regex, so anything stored there is lost.
- Never overwrite a hand-curated value. Check 20 calls by hand.

### Task 9 (P). Who got in before
- Link `premio`, `residencia` and `beca` career entries to programmes. Match name and organiser together; one generic word is
  never enough. Have Claude confirm each doubtful pair on the HP; store the decision. The entry must say selected,
  awarded or took part: "applied", "finalist" or unclear wording names nobody. Accepted pairs become ties in `arte.db` with their
  source post and confidence 0.9, since `alumni_node_ids` and the history only read ties at 0.9 or more.
- Report pairs accepted and rejected. The rough match gives 71 programmes; expect fewer, and right.

### Task 10 (S). Rank by fit
- One pure function, `similarity(a, b)`, in `lib/arte/`: shared disciplines (weighted by rarity), themes, venues and city. Used by
  calls, Discover and invitations. Themes are nearly all unique, so compare their words, not whole themes, and give them
  little weight. Signed-in clients cannot read `nodes.extra`: read it with the admin client, server-side only. `sceneOf` stops calling "similar" anyone who shares any connection.
- Opportunities: name up to 3 similar artists who got in, linked. Show "no lo dice" / "not stated" when requirements or
  eligibility are unknown, and do not compute an effort from missing data.

### Task 11 (P, then S). Discover the next step
- S: add `espacio` and `centro_cultural` to `VENUES` and `KIND_LABEL` in `discover.ts` (877 places never recommended today).
- P: in the publishing step, compute for each artist the closest artists and venues and add them to the private `ficha` file.
  Signals: similarity, recent shows by similar artists at a similar stage, and follows between known accounts
  (`ig_relaciones`), discounted by popularity. Do not put follows in Supabase: 137,605 rows on the small plan.
- `node_id` is writable by the artist: resolve it with `sceneEntry` before reading anything through it.
- Local runs fall back to Supabase when R2 is not set: let `loadFicha` read a local folder in development, so this can be measured.
- The stated reason is always a public fact ("3 artistas de práctica parecida mostraron acá en 2026"), never a follow.
- `edgesTouching` in `discover-data.ts` takes 1,000 rows per 200 ids with no order, so results are cut at random: fix it.

### Task 12 (P). Match follows again
- In the daily sync, fill `arte_follows.node_id` where null and a confirmed published account has that handle.

### Task 13 (S). Onboarding that fills itself
- `findGraphNode` and `mapImport`: draft mediums, themes, city and a dated CV from `extra.lectura`, with solo and group told apart
  and the source post as `evidence`. The artist confirms each item, as today. No duplicates with tie-based lines.
- `kindFor` also maps `residencia_en`, `premiado_por` and `alumno_de`.

### Task 14 (S). Monday mail and invitations
- Each call in the mail carries its best reason in one line. Invitations rank with Task 11's order.

### Task 15 (S). Measure after
- Re-run Task 1. Report before and after honestly, including what got worse. List what real artists should test.
