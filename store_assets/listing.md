# CrazyGames listing — Marbleworks: The Sorting Machine

Draft for the developer portal (`Rodangdong`, `junsia694@gmail.com`). Copy matches the build
(`src/core/i18n.ts`) and the store covers in this folder.

## Title
Marbleworks: The Sorting Machine

## Short description (≤ 160 characters)
Place ramps, funnels and color gates, then pour 200 marbles through your machine. 80 levels, 12 parts, and a Tinker Kit to rescue a jam mid-pour.

(154 characters)

## Description
A gravity machine you build by hand, one part at a time — then pour and watch it sort.

**Build.** Drag parts from the tray onto the pegboard, turn them in 15° steps, undo, delete. Each level gives you a fixed budget (`4 BINS · 120 MARBLES · 7 PARTS`), and spare parts are worth bonus score, so the cheapest machine scores best.

**Pour.** Press POUR and the hopper drops marbles into your machine. They roll, bounce, split through the funnels, ride the belts and pass the color gates until every color lands in its own bin.

**Tinker.** While the marbles are running you can spend one Tinker charge to turn or shift a single part and rescue a machine that is about to spill — the `SAVE!` moment keeps your combo.

**Star.** Sort rate, time and spare parts score each level from 1 to 3 stars; 99 %+ with a spare part is a PERFECT POUR. A failed run still pays coins per sorted marble, so a retry is one tap.

- **80 hand-authored levels** across 5 chapters, every one proven solvable by a simulation before it shipped.
- **12 part types:** ramps, curved chutes, funnels, splitters, bouncers, magnets, color gates, belts, bumpers and more, each unlocked as you go.
- **Workshop upgrades** (extra Tinker charges, spare parts, coin multipliers) and a part codex that tracks what you have sorted.
- **Machine of the Day** — one puzzle for everyone, every day, with a local best score.
- **Blueprint gallery** — save a working machine and reload it later from a short code.
- **Deterministic physics:** the same machine always sorts the same way, at 30, 60 or 144 fps.

All art is our own 3D-modelled brass-and-wood workshop, baked into the game; every sound is synthesised at runtime. No violence, nothing to install.

## Controls
**Mouse / keyboard**
- Place a part: tap it in the tray to place it at once, or drag it onto the board
- Turn the selected part: click it, `R` / `Q`, or the mouse wheel; remove: `Del`; undo: `Z`
- Pour: `Space` or the POUR button. Tinker: `T`. Double speed: `F`. Pause: `P` / `Esc`. Mute: `M`

**Touch**
- Tap a part in the tray to place it at once, or drag it; tap a selected part to turn it; two fingers to rotate; the toolbar buttons undo, delete and duplicate
- POUR / TINKER / speed are the big buttons at the bottom right

## Tags (suggested)
Puzzle, Physics, Sorting, Building, Logic, Casual, Family, Mobile

## Category
Puzzle (secondary: Casual)

## Orientation / devices
Landscape first; portrait is supported with the same layout (tested at 390×844, 844×390, 821×462, 1280×720 and 360×640). Desktop and mobile web.

## Submission settings to choose
- Upload: the single `dist/index.html` (about 1.05 MB, everything inlined — one request, no asset folders).
- SDK: CrazyGames HTML5 SDK v3 (`loadingStart/Stop`, `gameplayStart/Stop`, `happytime`, `requestAd`, `data`, `hasAdblock`, `systemInfo.locale`).
- Progress save: **Yes, using the Data module of the CrazyGames SDK.** One JSON save under `marbleworks_save_v1` (stars, best scores, coins, upgrades, gallery, codex, daily, settings), `localStorage` fallback outside the portal, `v: 1` saves migrated to `v: 2`.
- Ads: midgame between runs and rewarded offers (+1 Tinker, +2 parts, clean slate), each with an equal-size non-ad alternative (coins or "no thanks"). Audio muted and the sim paused while an ad plays; adblock and ad errors fall back gracefully.
- In-game purchases: none. Multiplayer / chat: none.
- Languages: English (default), Korean (auto-selected from the CrazyGames locale).
- No fullscreen button, no external links.

## Store assets
| File | Spec |
|---|---|
| `cover_landscape_1920x1080.png` | 16:9, title only |
| `cover_portrait_800x1200.png` | 2:3, title only |
| `cover_square_800x800.png` | 1:1, title only |
| `preview_landscape_1920x1080.mp4` | 16.8 s, no audio, H.264 yuv420p, 7.3 MB, first frame = landscape cover |
| `preview_portrait_1080x1620.mp4` | 16.8 s, no audio, H.264 yuv420p, 6.2 MB |

Regenerate: `npm run build && npm run covers && npm run previews`.
