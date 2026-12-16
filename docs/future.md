# Future ideas / remaining work

Updated 2026-12-16 after the 2-tier daily puzzle revamp (Quick Bridge + Day-of-Week Daily Challenge, par/medals, archive, spoiler-free share card, and Wikipedia hole-backfill for `wellknown.js`).

## Data (well-known table)

- **Ancient/early medieval sparse windows:** `1400–2000` holes are filled via `scripts/fill-holes-wiki.mjs` + `scripts/fetch-wellknown.mjs`. Ancient windows (`< 1000`) can be topped up similarly if needed.
- **Category overlap is Wikidata semantics, not a bug**: writer → artist and
  philosopher → scientist chains exist, so e.g. Socrates counts as
  "artists"+"writers"+"scientists"+"philosophers". Decide whether to document
  this or tighten (e.g. exclude writer-ancestors from the artists pattern).
- The artists fix (visual artist Q3391743 alongside artist Q483501) is applied
  in both `src/lib.js` CATEGORIES and the generator's CAT_ROOTS — keep them in
  sync if either changes.

## Leaderboard / social

- **Server-backed leaderboard** so the board is shared across browsers; the
  store is isolated in `src/daily.js` (`loadBoard`/`submitResult`), and the
  percentile graph is deferred until then (see `src/Leaderboard.jsx`).
- Refine `PARS` in `src/labs.js` with real solver output (`python3 solver/solve.py --offline`).

## Chained dailies

- Autosave stores the single in-progress challenge; after reopening, the home
  screen's "▶ Play today's puzzles" resumes at the first unsolved puzzle, but
  the chain itself isn't persisted mid-way. Could store `{dateKey, n}` chain
  position in the autosave.

## Tutorial

- Currently one coach banner. Could become 2–3 step coachmarks (search → add →
  win) with a highlight ring.

## Idea-only labs (from docs/fun-techniques.md)

- #14 plan-3 draft (stage candidates), #15 synth sound pips, #16 category
  pre-check in the suggestion dropdown, #17 shrink-the-team post-win, #19 blitz
  timer, #20 era-tinted timeline backdrop, #21 rotating quests, #22 anchor swap.

## Performance / polish

- `dailyPuzzles` is memoized per date but a cold date with fallback attempts
  costs ~0.5s; precomputing or caching more would smooth the home screen.
- Verify the new ☰ menu, status strip and bigger timeline on a real phone
  (small screens, pinch zoom).
- Accessibility pass: aria-labels on icon-only buttons, visible focus rings,
  sufficient contrast of gap-red on both themes.
