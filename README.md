# Marbleworks — The Sorting Machine

A level-based **gravity sorting machine puzzle** web game for CrazyGames (Desktop Web & Mobile
Web, landscape first, portrait supported). Assemble ramps, funnels, splitters, color gates and
belts from a limited part budget, then pour up to 200 marbles and hand-tinker the machine while
it runs so every color lands in its own bin.

- **Stack:** TypeScript 5 + Vite 5 (`base: './'`), HTML5 Canvas 2D, Web Audio API (every sound
  synthesised at runtime — no audio or texture assets), CrazyGames HTML5 SDK v3.
- **Physics:** custom deterministic 60 Hz fixed-timestep rigid bodies (circle–segment, circle–circle,
  curved chutes) with a spatial hash grid; same seed = same result, for fair daily challenges.
- **Content:** 80 hand-authored levels across 5 chapters and 12 part types, in a single self-contained bundle.
- **Rating / platform target:** PEGI 3, initial download ≤ 1.5 MB, 200 marbles at 60 fps.

> Status: **specification only.** This repository currently holds the product requirements
> document; the game source has not been written or submitted to the CrazyGames portal yet.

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
