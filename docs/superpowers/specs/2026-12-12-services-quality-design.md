# Escena: better services from the data we already have

Status: approved by Dante on 2026-12-12, in this order.

## Goal

Make the existing pages clearly better for an artist by using what the database already knows.
No new tools, pages or systems. No HikerAPI spend.

## What the research found (production and arte.db, 2026-12-12)

| Service | What we know | What the service does today |
|---|---|---|
| Public profiles | 27,436 ties from readings between published people and places, confidence 0.6 or more | Shows 7,044. The page's list of tie types lacks shared shows, collaborations, curators, residencies, teachers |
| Public profiles | 2,572 profiles carry a reading: disciplines, themes, materials, career, city | No page uses any of it. Only 2,127 of 16,669 published artists have a description |
| Discover | 877 independent spaces and cultural centres | Never recommends one: they are missing from its list of venue types |
| Discover | Disciplines and themes per artist, 137,605 follows between known accounts | Matches theme words inside descriptions, which most artists lack |
| Onboarding import | 21,647 career entries, 19,890 with a date | Drafts the CV from a few tie types only; ignores readings |
| Opportunities | 127 calls with a future closing date | At least 95 have no requirements and 114 have no eligibility, so effort and "can I apply" are mostly guesses |
| Opportunities | Prizes, grants and residencies in artists' careers | A rough name match links 71 programmes to artists who passed through; 25 of them have no history today, 11 have a future closing date |
| Today | 837 "events" | They are venues' Instagram posts dated by publication, some titled with an emoji. None has a future date |
| Today | 932 posts in 45 days mention an opening and a written date | Not used |
| Directory | City for 1,731 read accounts, disciplines for 2,536 | Search by name and type only. 16,094 of 16,669 artists are labelled CABA, which the readings contradict |

Two facts that shape the order:

- Production has one artist profile, Dante's. It is not linked to the map, no map entry has its Instagram handle, and 8 of
  its 500 stored follows are matched. A further 30 could match against what the pipeline knows now, but matching only
  runs at import.
- Outside evidence supports the focus. A study of about half a million careers (Science, 2018) found that the venues of
  an artist's first five shows predict later access, and Artquest names application time as a main barrier. So: show
  the next reachable venue, and cut the work of applying.

## Approaches considered

1. **Page by page.** Visible quickly, but each page would interpret the readings its own way.
2. **Shared data first, then the pages in order of value (recommended).** One small step publishes the facts in a form
   every page can use; each later step is visible on its own.
3. **More data first.** Finish reading all accounts, then improve pages. Costs money and leaves today's data unused.

## The plan

### 1. Stop showing wrong things
- Today lists only real shows: a title, a venue in the artist's scene and a date read from the post. Otherwise nothing.
- Artists' city comes from the reading when there is one; the default "CABA" is not shown as fact.
- Fix the reader dropping all people and places of an account when one tie type arrives as a list; re-read the 19
  affected accounts from stored bundles.

### 2. Profiles worth visiting
- Show the missing tie types, grouped in plain words: showed with, curated by, residencies, studied with.
- Add disciplines, themes and a dated career timeline, each line linked to its source post.
- Before release, check 50 profiles by hand. Any type of fact under 90% correct stays hidden.

### 3. Opportunities that can be trusted
- Read the rules page of every future call to fill requirements and eligibility, with the sentence that supports each.
  Where the page does not say, show "not stated" instead of a guess.
- Link careers to programmes and show "artists like you who got in", with names. Names are checked, not only matched.
- Rank by real similarity (disciplines, themes, shared venues) in place of "shares any connection".

### 4. Discover that finds the next step
- Include independent spaces and cultural centres.
- Rank venues by how many artists of similar practice and career stage showed there recently; give that as the reason.
- Use follows between known accounts as connection strength, with a discount for accounts everyone follows.
- Match an artist's stored follows again after each daily sync.

### 5. Onboarding that fills itself
- When the artist is on the map, draft disciplines, themes, city and a dated CV from the reading. They confirm each
  item; nothing is saved before that.
- The writing assistant gets the confirmed career, so bios start from facts.

### 6. The Monday mail and invitations
- Both reuse steps 3 and 4: each call carries its best reason, and invitations rank by real ties.

## How we will know it worked

With one real user, clicks prove nothing. Take 20 read artists at different career stages, run each service as if they
were the user, and score before and after:

- share of the top 10 calls the artist can apply to and that fit their practice
- share of the top 10 venues that are plausible next steps (Dante judges)
- share of CV lines that are correct, and how many the artist would not have to type

Then repeat it with 3 to 5 real artists before building anything further.

## Size and order

About 10 to 12 pull requests of up to 400 lines, in the order above. Each step ships on its own.
Steps 1 and 2 are the base. Step 3 has the most value for an artist.
Claude reads the calls on Dante's plan for the backlog; new calls would use the recurring API key, with a cost estimate first.

## Not included

Contacting artists, website images, topping up HikerAPI, new pages, and publishing the 21,369 unread entries.

## Risks

- **Privacy:** a fuller profile shows more about people who did not ask for one. Only facts with a public source post are
  shown, never inferred traits, and the existing correction and removal form stays on every page.
- **Uneven coverage:** 1,989 of 16,669 published artists are read. Pages must look complete without a reading.
- **Small database plan:** heavy work stays in the daily sync, not in page loads.

## Sources

- Fraiberger et al., "Quantifying reputation and success in art", Science 362 (2018): https://research.ceu.edu/en/publications/quantifying-reputation-and-success-in-art/
- Artquest, "Running open calls": https://artquest.org.uk/how-to-articles/running-open-calls
