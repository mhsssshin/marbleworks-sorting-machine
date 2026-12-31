# Marbleworks — The Sorting Machine

A level-based **gravity sorting machine puzzle** web game for CrazyGames (Desktop Web & Mobile
Web, landscape first, portrait supported). Assemble ramps, funnels, splitters, color gates and
belts from a limited part budget, then pour up to 200 marbles and hand-tinker the machine while
it runs so every color lands in its own bin.

- **Stack:** TypeScript 5 + Vite 5 (`base: './'`), HTML5 Canvas 2D, Web Audio API (every sound
  synthesised at runtime — no audio files; the art is our own 3D models, baked to WebP and inlined), CrazyGames HTML5 SDK v3.
- **Physics:** custom deterministic 60 Hz fixed-timestep rigid bodies (circle–segment, circle–circle,
  curved chutes) with a spatial hash grid; same seed = same result, for fair daily challenges.
- **Content:** 80 hand-authored levels across 5 chapters and 12 part types, in a single self-contained bundle.
- **Rating / platform target:** PEGI 3, initial download ≤ 1.5 MB, 200 marbles at 60 fps.

> Status: **playable 1.0 build.** All 80 levels, the Machine of the Day, the workshop, the gallery and the
> CrazyGames SDK v3 integration are in. Store covers and preview videos are in `store_assets/`. The game has not been
> submitted to the portal yet (see [`IMPROVEMENTS.md`](IMPROVEMENTS.md)).

## Run it

```bash
npm install
npm run dev          # development server
npm run build        # one self-contained dist/index.html, ready to upload
npm test             # physics determinism, scoring, save migration, layout, proof of all 80 levels
npx playwright install chromium   # once
npm run test:e2e     # plays the built file on six desktop and phone viewports
npm run verify       # all of the above
npm run art          # re-render the 3D models to src/assets (needs a GPU; only after editing scripts/art/glsl.mjs)
npm run covers       # redraw the three store covers
npm run previews     # re-record both preview videos (needs ffmpeg)
npm run levels       # re-prove changed levels after editing scripts/level_specs.ts
```

Controls: drag parts from the tray, tap a selected part (or wheel, `R`, `Q`, two fingers) to turn it, `Del` removes, `Z` undoes,
`Space` pours, `T` tinkers, `F` doubles the speed, `P` / `Esc` pauses, `M` mutes.

### How levels are made

`scripts/level_specs.ts` holds the 80 layouts, one line each. `npm run levels` searches for a machine that sorts at least
99 % with a part to spare, using the real simulation, and writes it to `src/game/data/levels.json` next to the level. A layout
without such a machine is reported as unsolved, the unit tests replay every solution, and the same solutions feed the
in-game hints. After changing physics or parts, delete `scripts/.solved/` and run it again.

Levels 1–8 each have a second proven machine that uses the funnel (`tests/unit/feedback.test.ts`).

### Hints, misses and reasons to return

- **Hints come in three steps** (`src/game/Hints.ts`): an area of the board, then a rough outline, then the answer. One step caps the level at 2★, more at 1★. A free step follows each miss; the ad button gives one step per ad.
- **A miss is explained** (`src/game/Diagnosis.ts`): the result shows where marbles went, and `FIX MACHINE` returns to the same machine with the marks still on the board.
- **A first visit starts on level 1**, without the title.
- **Packs and collecting** (`src/game/Meta.ts`): the five chapters are packs with a clear reward and a star goal, and every five three-star levels pays coins.

### Where the build differs from the PRD

- Levels live in one `levels.json` instead of 80 files.
- Tinker Kit goes from 2 to 6 charges, because the PRD lists four price steps for three steps of effect.
- The funnel calms and straightens marbles instead of hard-limiting them to 3 per second, which would overflow at 6 poured per second.
- The magnet is pulled below gravity vertically, so marbles cannot hang in it for ever.
- `gameplayStart` fires when the build screen opens, not at the first `POUR`, because building is gameplay.
- Saves are `v: 2`; the PRD's `v: 1` schema is migrated.
- The PRD asks for zero texture files. The art upgrade bakes 3D models into nine WebP pictures (about 0.65 MB) instead. They are
  inlined, so the game is still one request and 1.05 MB of the 1.5 MB budget. Parts are stored unlit and lit at runtime
  (`src/render/Art.ts`), so the light stays in the top left corner however a part is turned.
- Daily results keep a local best, plus an optional global daily ranking (see below). Part skins are not in yet.

## v1.1 — daily ranking and difficulty help

- **Daily global ranking (optional)**: the daily sheet and the daily result show **today's Top 20** (UTC day, best score first, sort rate beside it) and your own best today.
  - Posting is optional. Pick a nickname (1–20 characters; the last one is remembered on this device), or press **Skip**, which is always there.
  - One post per run.
  - A short note says that only the nickname and score are stored. There is no login.
  - It uses one shared Supabase table (`game_slug` `marbleworks`, mode `daily`, the sort rate in `wave`) and only SELECTs and INSERTs. Code: `src/core/leaderboard.ts`.
  - Requests are made only on CrazyGames (SDK environment `crazygames`) or the owner's portal, and only while `navigator.onLine`.
  - Each request is aborted after 3.5 s. It never throws and logs at most one warning line.
  - Offline, in the file:// build or without the SDK, only the local best shows.
  - `?e2e&lb=on` forces the online path for tests.
- **Difficulty help**: the save keeps the number of misses in a row per level. Every third miss offers one **free Tinker** for the next pour, with no ad. A clear resets the count.
- **Stars per level**: every result is also tallied per level (0–3★), locally. In dev mode (`npm run dev`, or `?dev`), the `` ` `` key shows them, most-failed level first (also `console.table`).
- **Single-file check**: `npm run check:single` makes sure `dist/index.html` only contains the allowed URLs (the SDK script and the ranking endpoint). It then plays a daily run from file:// and with the browser offline, and requires zero network requests. `npm run verify` now ends with it.
- Save stays `v: 2`; `failStreak` and `starLog` are added and cleaned on load.

## Core loop

**Build → Pour → Tinker → Star**

1. **Build** — drag parts from the tray onto a 24 px grid, rotate in 15° steps. Each level hands
   you a fixed part budget (`4 BINS · 120 MARBLES · 7 PARTS`), and spare parts are worth bonus
   score, so the cheapest solution is rewarded.
2. **Pour** — press `POUR` and the hopper drops 6 marbles per second; they roll, bounce and split
   through funnels, splitters, magnets and color gates into the bins.
3. **Tinker** — while the marbles are running, spend one of your `Tinker` charges to rotate or
   shift a single part and rescue a machine that is about to spill (`SAVE!` popup, combo kept).
4. **Star** — sort rate, elapsed time and spare parts score the level from 1 to 3 stars; 99 %+ with
   a spare part is a `PERFECT POUR`. Failures still pay coins per sorted marble, so a retry is one tap.

A session is 6–9 levels (roughly 7–11 minutes): 80 hand-authored levels over five chapters that
unlock Ramp/Funnel → Splitter/Bumper → Color Gate/Magnet → Belt/Fan/Trampoline → Prism/Reverse Gate,
plus a seeded `Machine of the Day` that plays the same for everyone.

## The PRD

[`PRD.md`](PRD.md) is the full specification. Where to look:

| Section | Covers |
| --- | --- |
| §1 Product overview | high-concept pitch, CrazyGames market evidence, differentiation from MH's other five titles |
| §2 Core loop | level loop, chapter curve (Lv 1–80 + daily), second-by-second first-30-seconds onboarding |
| §3 Core mechanics | all 12 parts with physics values, simulation constants and determinism rules, scoring/star formulas, desktop and touch controls |
| §4 Meta progression | workshop upgrades (coins), Machine Gallery + shareable blueprint codes, retention plan |
| §5 CrazyGames SDK v3 | init/lifecycle, ad placement matrix with non-ad alternatives, cloud save schema and migration |
| §6 Art, sound, covers | art direction and palette, synthesised SFX list, three cover formats and preview-video beats, juice list |
| §7 Technical architecture | directory layout, level JSON schema, performance budget |
| §8 Milestones | M1 physics toy → M5 SDK and QA hardening (about 17 days solo) |
| §9 QA risk checklist | CrazyGames rejection risks and pre-submission checks, plus quality upgrades for Full Launch |
| §10 Metrics | CTR, D1 retention, playtime targets and how they are measured |

## Credits

Code, art and sound are original. Sound is generated at runtime; the art is modelled in `scripts/art/glsl.mjs` and baked by `npm run art`. Fonts: Lilita One and Nunito (SIL Open Font License), subset to Latin and inlined.
