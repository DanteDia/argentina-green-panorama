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
- The artist statement started empty, a day after writing one for UTDT: there should be a way to reuse the latest.
- "Fields of artistic practice (Painting / … / Other)" took time to answer although the profile already says it.
- The video and sound link could only be typed, not picked from the links already on the works.
- "What do you expect from the program, which are your goals?" is hard. Dante: every artist will struggle with these
  questions. The platform could break them into easier questions or give tips, drawing on the program, past
  participants and the artist's context, behind a toggle, without making the artist feel the AI writes their
  thoughts.
- "Escribir un borrador con IA" gave almost the same text for the artist statement and the project description, and
  went one word over the limit (101 / 100). Dante: it should know what an artist statement is and what a project
  description is supposed to be.
- There is no "save for later" button while filling an application. Dante: that's really needed.

## What changed

| Problem | PR | Pinned by |
|---|---|---|
| The format reads the call's online form by itself when the artist opens it: from the call's page or one "Apply" link away, ranked so menu links and newsletter signups come last. Claude is called only when a form is found | #81 | `web-form.test.ts`: "reads a real application form (GlogauAIR, Gravity Forms)…", "puts the button before the menu's link…" |
| Newsletter and contact forms are not taken as the application | #81 | `web-form.test.ts`: "skips search, login and newsletter forms" |
| Only the address and the ID number are marked private; the rest says "guardado" | #83 | `template.test.ts`: "only the address and the ID number are private…" |
| A call's own question is answered per application; another call's answer comes back only to confirm | #83 | `template.test.ts`: "a custom answer belongs to its application…" |
| Artist name, country of residence, pronouns, second nationality and time zone have their own fields; the artist name and country come from the profile | #83 | `template.test.ts`: "the artist name, and the country of residence, come from the profile" |

| A text section offers the profile's texts and the other applications' texts, same kind of question first | #84 | `reuse.test.ts`: "offers texts written before…" |
| A practice question is answered from the profile's disciplines and the works' techniques, to confirm | #84 | `reuse.test.ts`, `template.test.ts`: "a practice question is answered from the profile's disciplines…" |
| Link fields offer the links on the artist's works, and still take any other | #84 | none (a native datalist) |
| "Pensarlo conmigo" on text sections, off until opened: curator tips from the program, its jury and past participants; 3–5 small personal questions; the text is then joined from the artist's answers only | #85 | `guide.test.ts` |
| Drafts know what each text is (statement: the practice as a whole; project: one concrete project, with what the material doesn't say left in brackets; motivation; bio in third person), see the application's other texts so they don't repeat them, and are cut at the last full sentence within the limit | #86 | `template-text.test.ts`: "tells an artist statement from a project description…", "says what a statement and a project are…", "passes the application's other texts…", "cuts an overlong text…" |
| A "Guardar y seguir después" button in the form's sticky header: saves the field being edited, waits for every save, and goes back to the application (asking first if something didn't save) | this PR | none (no component tests in the repo) |

## Still open

- The first end-to-end read with the model (the key is production-only): check that the questions come out complete
  and in order.
- Choice questions (English level, how you heard about it) have no kind of their own in the format; only practice
  questions are answered for the artist.
- "Pensarlo conmigo" has not met a real artist yet: check that the questions are small and personal, and that the
  joined text keeps the artist's words.
- A form two clicks from the stored link is not reached.
