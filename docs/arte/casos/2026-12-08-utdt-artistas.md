# Programa de Artistas UTDT 2027-2028 (Universidad Torcuato Di Tella)

- **Case id:** utdt-2027, used in test names as [caso:utdt-2027]
- **Call:** Programa de Artistas, Universidad Torcuato Di Tella · closed 2026-12-08 22:00
- **Artist:** Dante Arola · **Date:** 2026-12-08
- **Material saved:** the call's format, transcribed by hand as the `UTDT` template in `frontend/lib/arte/__tests__/template.test.ts`

The first real application made with Escena, and the one that created the call-format flow ("formato"). The call asks
for one PDF in a strict format and rejects anything else ("Cualquier solicitud que no responda a este formato será
automáticamente rechazada"). It also asks for a one-minute video, and the call's own online form comes after the PDF.

## What worked

- Reading the call's instructions PDF into a format, then filling it with the artist's data (#64–#66).
- AI drafts of the texts the call asks for, from the artist's material, the program and its jury (#67).
- The application exported as one PDF, named and sized as the call asks (#68).

## What failed or was missing

In Dante's words, condensed:

- The call closed that day at 22:00, but it showed in neither "Hoy" nor "Próximos cierres". It was being treated as
  already closed.
- The "Postularme" button took long seconds to respond.
- Works: the delete button was too big, and the editor had no close button. A work (SOS VOS) was deleted by accident.
- Works need a link, because many are 3D or moving and a photo can't show them. They also need two descriptions:
  a technical one and a conceptual one.
- Digital or video works need a tag telling viewers to experience them at the artist's link.
- Completed technical sheets and profile steps did not mark themselves as done.
- The format filled in none of the personal data, although it was in the profile. Obvious fields should fill anyway.
- Every study came in as an undergraduate degree, with no way to move a line to its right group (drag and drop).
- A half-finished application could not be saved.
- The PDF looked poor next to the hand-made Liminales Expandidas application. It should take its design from the
  artist's recent work while still following the call's rules.
- Some lines need room to explain, such as the mention of industriesverified.com/arte, which the call would care about.
  The field allowed no description.
- Typed text without accents (the artist drops them) went into the application as is.

## What changed

| Problem | PR | Pinned by |
|---|---|---|
| A call closing that night ranked below the 3 shown in Hoy (it looked closed) | #63 | `dates.test.ts` `lastCallsFirst` (3 tests) |
| Slow "Postularme" | #63 (c268747: answers at once, reads in parallel) | none (performance) |
| Strict-format PDFs as input, filled with the artist's data | #64, #65, #66 | `template.test.ts`: "keeps a valid template as read" (the UTDT template) |
| AI drafts for the format's texts | #67 | `template-text.test.ts` |
| The application as one PDF in the call's format | #68 | `template-pdf.test.ts` |
| Delete too big, no close, accidental deletion | #69 | none (UI) |
| A link and a conceptual description per work | #70 | `guards.test.ts` (`webLink`) |
| Digital works marked to be experienced at their link | #72 | `template-pdf.test.ts`: "keeps a digital work's link clickable inside its note" |
| Choosing a work's cover photo | #73 | none (UI) |
| CV lines editable in place; studies movable to their group | #74, #75 | none (server action `moveCvItem`) |
| Identity fields filled from the profile, guessed ones asked to be confirmed | #75 | `template.test.ts`: "fills the obvious identity fields from the public profile…", "reads the province from a three-part birth place…"; related guard from #64: "never guesses the chosen name…" |
| Profile steps marking themselves done; texts saving while typing | #75 | `checklist-live.test.ts` (`liveGaps`, 3 tests) |
| Missing Spanish accents restored on save | #76 | `accents.test.ts` |
| PDF laid out like a portfolio, accent from recent work, descriptions under links and CV lines | #77 | `template-pdf.test.ts`, `palette.test.ts` |

The named tests above carry `[caso:utdt-2027]` in their names, so the case run includes them.

## Still open

- The PDF still needed finishing by hand to reach the Liminales level. Next step: a cover from one of the artist's
  works.
- The one-minute video: script from a voice memo, within the call's time limit.
- Closing dates carry no time: UTDT closed at 22:00, and only the date reached the platform.
- The MCP connector for chat assistants (drafts #78–#80), an idea that came up during this application.
