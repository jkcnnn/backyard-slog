# Backyard Slog

A rebuild of Stick Cricket 2 for Jake's phone, for personal use (the original is no longer on the store
and doesn't run on modern Android). It plays with the art, animations, ball flights and rules from
Jake's own copy of the SC2 APK, which he loads on his phone through the "Load game files" screen; the
files are unpacked in the browser and kept in IndexedDB on that phone. **Never commit, upload or
publish anything from the APK** (images, JSON, sounds or any other file from it): the repo and the
GitHub Pages site are public. Hosted on GitHub Pages as an installable landscape app.

The earlier self-drawn game (quick match, overhead simulation, js/game.js and js/render/) is still in
the repo but no longer reachable from the start screen.

- Roadmap, decisions and feature order: https://claude.ai/artifact/GgC824fLG8Lo8QZs38sB33 (a Claude Doc).
  Read it before starting a feature; update its feature table Status when a feature is done.
- Original prototype (single file, before this repo): https://claude.ai/artifact/GQdEmBeKGLynt5kVsbKuTu

## How we work (one feature at a time)

1. Pick the next row in the roadmap's feature table unless Jake redirects.
2. Post a short brief: what will be built, 2-3 decisions with a suggested default each.
3. Build, run the tests, look at the smoke-test screenshots, push to `main` (Pages redeploys).
4. Jake plays on his phone and sends notes. For feel (timing, animation, look) he sends a screen
   recording of the original game; compare frame by frame (extract frames with ffmpeg).
5. One or two tuning rounds, then mark the row Done in the roadmap.
New ideas raised mid-feature go in the roadmap's parking lot, not into the current build.

## The imported game (js/sc2/)

| Path | What |
| --- | --- |
| `js/sc2/zip.js`, `importer.js`, `store.js` | Read the APK (a zip) in the browser; keep `assets/json`, `EngineResources/hdr`, `ShellResources/hdr`, `BallAnimations`, kit items and sounds in IndexedDB. |
| `js/sc2/assets.js` | Load imported files: JSON, images, Spine atlases, Cocos plists, GAF ball flights. `?files=<url>` reads unpacked files from a folder instead (local testing only). |
| `js/sc2/spine.js` | Small Spine 2.1 player (bones, region attachments, skins, timelines, draw order) for batter, bowler, fielders. |
| `js/sc2/scene.js` | Draws the batting view in SC2's 2048-wide design space (ball-flight coordinates). The screen shows the full width centred on `VIEW_CY`; stadium images sit `LAYER_Y` lower; `LAYOUT` holds positions. All calibrated against Jake's phone recording of the original (a ball flight fitted to it within 1 px). Overlay check: `tests/sc2-scene.html` with `w`, `h`, `view`. |
| `js/sc2/match.js` | A level: bowler from `bowling_index` (placed so his hand is where the ball flight starts), ball from `HittingMatrix.json` (Left/Right tables are for a batter who has stepped across; not used yet). Frames at 30 fps from release: BALL_SIX is the perfect tap, BALL_WINDOW the window, BALL_TO_BAT contact; the shot animation starts at the tap. |
| `js/sc2/ui.js` | Load-files screen and the level map from `levelsData.json`. |

For local testing, unpack the APK somewhere outside the repo and symlink it as `devfiles` (git-ignored),
then open `/?files=/devfiles/` or `tests/sc2-scene.html?files=/devfiles/`.

## Running and testing

- Serve locally: `python3 -m http.server 8080` then open http://localhost:8080 (modules don't load from file://).
- Engine tests: `npm test` (Node 18+, no installs).
- Browser smoke test: `python3 tests/smoke.py [apk]` loads the APK through the real import screen and plays
  level 2 in a landscape phone-sized window, fails on any page error or scrolling screen, and writes
  screenshots to `tests/out/` (git-ignored). Look at them. Without an APK it checks the start and load screens.
- `window.__slog.game` exposes the game for tests (getG, now, shot); `window.__slog.timeScale = 0.5` runs it in slow motion for frame captures.

## Layout

No build step: plain ES modules, served as-is.

| Path | What |
| --- | --- |
| `js/config.js` | **All game-feel numbers**: timing windows, ball speeds, lengths, camera, sim weights. Tune here only. |
| `js/engine/` | Pure logic, no DOM: `innings.js` (scorebook), `delivery.js` (ball flight, judging shots), `field.js`, `sim.js` (opposition innings). Unit-tested. |
| `js/game.js` | Match flow and state `G`. The only place that changes game state. |
| `js/render/` | Drawing only, reads `G`: `view.js` (camera projection + helpers), `rig.js` (shared character skeleton, cartoon drawing, bat), `batter.js` (keyframed batting shots; tune poses there and check them on `tests/poses.html`), `stadium.js` (cached background, venue colours), `match-view.js` (batting view), `field-view.js` (overhead view). |
| `js/ui/` | DOM: `hud.js` (scoreboard), `screens.js` (home, quick-match setup, help, settings and backup, pause, tabbed scorecards, end screen). Every screen must fit a landscape phone with no scrolling; long scorecards shrink their text to fit. |
| `js/data/teams.js` | Teams and invented player names. |
| `js/save.js` | Versioned save in localStorage, backup code export/import. Bump `VERSION` and add a `migrate` step when its shape changes. |
| `sw.js` | Offline cache. **Bump `VERSION` and update `FILES` whenever files are added or renamed.** |
| `manifest.webmanifest` | Home-screen app: fullscreen, landscape. |

## Rules of the game (from the original's data)

Each delivery has a correct side (`d.best`: leg for balls on the pads or stumps, off outside off stump).
Correct side by timing tier: perfect 6, good 4, fair 2 or 3, poor caught or 2. Wrong side: perfect 4 or 2,
good 2, fair caught or 0, poor caught; across the line at a full or good-length ball on the stumps is
usually bowled or LBW. No tap: safe outside off, out if it would hit the stumps. The swing reaches the ball
`SWING_LEAD` (0.14 s) after the tap. Windows narrow 5% per opposition star.

## Decisions so far (details in the roadmap)

- Dec 2026: switched target to Stick Cricket 2 with the APK import. SC2's own career of levels replaces the
  league plan; league, captain creator, stadium editor and backyard mode are in the parking lot.

- Landscape only. Camera fixed for every shot.
- Art: match the original's cartoon style closely (tall lanky players, small heads, caricature faces, one-colour
  kit with contrasting shoulder accent, white gloves/pads/shoes, thin dark outlines, flat colour). Drawn in
  code on the shared rig; don't lift images from the original game's files.
- Stadiums: four presets (local park, small, medium, large), recoloured in the home team's colours. Ground size is a
  minor influence: smaller grounds widen the timing window for a 4 or 6.
- Captain: custom appearance, left or right-handed, star batting ability that improves timing.
- League: one game against each team, then a play-off series (defaults: 8 teams, 10 overs, top-4 semis + final).
- Training: timing meter first; pick fast, medium or spin and face 3 overs.
- Backyard mode: normal rules plus one: a perfectly timed shot is six and out (lost over the neighbour's fence).
- All team and player names are invented; don't use real players or the original's branding.

## Conventions

- Readable code over clever code; this repo is maintained across many sessions.
- Engine functions take an optional random source `r` so tests are repeatable.
- Every on-screen control is at least 44px; check the smoke screenshots at 844x390.
