# Evaluating the services

Runs Opportunities, Discover and the onboarding import for 20 artists from the map, as if each had just signed up, and
scores what they get. Everything runs on the local database; nothing calls a paid service.

1. Load the local database: `supabase start` in `frontend/`, then the pipeline's `sync_supabase.py` with no `ARTE_DATABASE_URL`.
2. From `frontend/`, with a folder **outside this repo** (the output names real artists and what they follow):

   ```bash
   EVAL_OUT=<private folder>/antes EVAL_DB=<pipeline>/arte.db scripts/arte-local-env.sh \
     npx vitest run scripts/evaluar/run.eval.ts --config scripts/evaluar/vitest.config.ts --maxWorkers=1
   ```

   Discover also reads the files the pipeline publishes. Write them with its `publicar_r2.py --carpeta <folder>` (against the local
   database) and add `NODE_ENV=development R2_LOCAL_DIR=<folder>` to the command; without them it falls back to follows alone.

   It writes `antes.json`, and `muestra.json` with the 20 artists: later runs in the same folder measure the same people.
   `EVAL_DAY` is the day the calls are judged on; it stays 2026-12-12 so both runs see the same calls open.
3. Judge every item in `antes-veredictos.json` (`"artist|list|item": { "ok": true | false | null, "why": "" }`; null is doubtful)
   and run it again: it keeps the lists it already has, prints the totals, and refuses if an item was not judged.
   To measure again, use another name (`EVAL_OUT=<private folder>/despues`).

4. The rules say whether an item is allowed, not whether it is good. For that, judge blind: mix the old and the new list of each artist under codes, have someone
   who does not know which is which answer yes, maybe or no, and only then open the key. Use artists not used before to choose between two versions.

What goes in this folder is the totals and what they mean. Never names, ids or who follows whom.

| Run | Report |
|---|---|
| Before the services quality plan | [2026-12-antes.md](2026-12-antes.md) |
| After the plan | [2026-12-despues.md](2026-12-despues.md) |
