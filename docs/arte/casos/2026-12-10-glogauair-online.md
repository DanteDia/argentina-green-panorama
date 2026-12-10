# GlogauAIR On-line Residency (Berlin)

- **Case id:** glogauair-online, used in test names as [caso:glogauair-online]
- **Call:** https://glogauair.net/apply/programs/ · form: https://glogauair.net/apply/on-line-application/ · closes 2026-12-11 · period January–March 2027
- **Artist:** Dante Arola · **Date:** 2026-12-10
- **Material saved:** the online form, `frontend/lib/arte/__tests__/fixtures/glogau-form.html` (Gravity Forms, trimmed to the form)

A three-month online residency. The fee is €900 in total (€300 a month). The call's PDF describes the program but not
the application: the questionnaire only exists on the site, behind "Apply".

## What worked

- The call's stored link (`glogauair.net/residency/on-line/`, from Res Artis) reaches the form one "Apply" link away.
  Checked live on 2026-12-10: 7,766 characters of questions.

## What failed or was missing

- Escena gave the call's link, but its PDF had no questions. The real questionnaire, with 81 fields (statement and
  project in 600 characters each, disciplines, English level, time zone, funding), appeared only after clicking
  "Apply" on the site.
- Almost every field was marked "privado": name, pronouns, city, country, birth date, phone. Dante: for an artist this
  is very public; only the street address is private.
- Answers to the call's own questions (scheduling conflicts, desired period, how you heard about it) were saved as
  the artist's data, so another call asking the same thing would have been filled with them silently.
- "Artist Name for Representation" had no field to map to, although the profile has "Nombre artístico".

## What changed

| Problem | PR | Pinned by |
|---|---|---|
| The format reads the call's online form by itself when the artist opens it: from the call's page or one "Apply" link away, ranked so menu links and newsletter signups come last. Claude is called only when a form is found | #81 | `web-form.test.ts`: "reads a real application form (GlogauAIR, Gravity Forms)…", "puts the button before the menu's link…" |
| Newsletter and contact forms are not taken as the application | #81 | `web-form.test.ts`: "skips search, login and newsletter forms" |
| Only the address and the ID number are marked private; the rest says "guardado" | this PR | `template.test.ts`: "only the address and the ID number are private…" |
| A call's own question is answered per application; another call's answer comes back only to confirm | this PR | `template.test.ts`: "a custom answer belongs to its application…" |
| Artist name, country of residence, pronouns, second nationality and time zone have their own fields; the artist name and country come from the profile | this PR | `template.test.ts`: "the artist name, and the country of residence, come from the profile" |

## Still open

- The first end-to-end read with the model (the key is production-only): check that the questions come out complete
  and in order.
- Choice questions (disciplines, English level, how you heard about it) have no kind of their own in the format.
- A form two clicks from the stored link is not reached.
