# Escena cases: every real application improves the platform

Each time an artist applies to a real call with Escena, that application is a **case**. A case records what worked,
what failed or was missing, what changed because of it, and what is still open. Every change a case causes leaves a
test pinned to that call's real material (its PDF, its form, its dates), so a later change cannot quietly undo it.

Two rules:

1. **Always improve.** A problem found while applying becomes an entry in its case. It either becomes a PR or stays in
   the open items below.
2. **Never regress.** A fix ships with a test named after its case (`[caso:<id>]` in the test name), built from the
   call's real material when there is any. No PR removes or weakens a case test without saying why in its description.

Run every case test: `cd frontend && rg -l 'caso:' lib app components -g '*.test.*' | xargs npx vitest run -t "caso:" --maxWorkers=1` (loads only the files that hold case tests).

## Cases

| Case | Call | Date | Status |
|---|---|---|---|
| [utdt-2027](2026-12-08-utdt-artistas.md) | Programa de Artistas UTDT 2027-2028 (Di Tella) | 2026-12-08 | applied |
| [glogauair-online](2026-12-10-glogauair-online.md) | GlogauAIR On-line Residency, Berlin | 2026-12-10 | in progress |

The pipeline that finds calls and maps the scene keeps its own cases in the `escena-arte` repo (`docs/casos/`).

## Open items

The improvement backlog across every case, most useful first. Each line names the case it came from. When one is
done, move it into its case's "What changed" with the PR, and delete it here.

- **The call-format PDF still falls short of a hand-made portfolio** (utdt-2027). The UTDT PDF had to be finished by
  hand to reach the level of the Liminales Expandidas application. #77 moved it closer: portfolio layout, accent taken
  from the artist's recent work. Next: a cover built from one of the artist's works, as in the Liminales one.
- **The one-minute video pitch** (utdt-2027). UTDT asked for a one-minute video. Dante recorded 6 minutes, and the
  transcript and the cut to one minute were done in chat. Escena could take a voice memo and propose a script within
  the time limit.
- **A form that is two clicks away** (glogauair-online). The automatic form reading follows one hop from the call's
  link. If the stored link is the organization's home page, it finds nothing.
- **Choice questions** (glogauair-online). The format has no "choose from" kind, so options go inside the field's
  label. Check this against the first real read.
- **Closing dates carry no time** (utdt-2027). UTDT closed at 22:00, and only the date reached the platform. The
  pipeline would have to read the hour too.
- **Guided help for hard questions, behind a toggle** (glogauair-online). Goals and motivation questions: break them
  into easier questions or give tips from the program, past participants and the artist's work, without writing the
  artist's thoughts for them.
- **First end-to-end read with the model** (glogauair-online). Check that the questions come out complete and in
  order.
- **MCP connector for chat assistants** (utdt-2027). Drafts #78–#80 are open.

## Writing a case

Copy this into `docs/arte/casos/<YYYY-MM-DD>-<call>.md`, add its row above, and fill it in as the application goes:

```markdown
# <call name>

- **Case id:** <id>, used in test names as [caso:<id>]
- **Call:** <link to the call> · form: <link, if online> · closes <date>
- **Artist:** <who applied> · **Date:** <YYYY-MM-DD>
- **Material saved:** <fixtures under frontend/lib/arte/__tests__/fixtures/, or "none">

## What worked

## What failed or was missing
<the artist's own words where possible, one line each>

## What changed
| Problem | PR | Pinned by |
|---|---|---|

## Still open
<also listed in README.md's open items>
```
