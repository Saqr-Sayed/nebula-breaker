# NEBULA BREAKER

A self-contained neon vector arcade shooter built with vanilla HTML, CSS, and Canvas 2D.
No frameworks, no build step, no image or audio assets: the cabinet, starfield, asteroids,
rocket, power-ups, hunter, effects, and sound are all generated at runtime.

**Play it now:** https://saqr-sayed.github.io/nebula-breaker/

![NEBULA BREAKER desktop start screen](.qa/01-desktop-menu.png)

## العب الآن (دليل سريع بالعربية)

- **على الهاتف:** افتح [الرابط](https://saqr-sayed.github.io/nebula-breaker/) ثم اضغط **START**. اسحب إصبعك في أي مكان على الشاشة لتحريك السفينة، والإطلاق تلقائي أثناء اللمس. استخدم زرّي الإيقاف المؤقت والصوت أعلى الشاشة. تلعب الشاشة كاملة في الوضعين العمودي والأفقي، والعمودي هو الأكثر راحة بيد واحدة.
- **على الكمبيوتر:** `←` / `→` للحركة، `Space` للإطلاق، `P` أو `Esc` للإيقاف المؤقت، `M` للصوت، `Enter` للبدء وإعادة اللعب.
- **المتعة:** الكويكبات الكبيرة والمتوسطة **تتفتت** إلى كويكبات أصغر (25 ← 50 ← 100 نقطة). كل تدمير يرفع **الكومبو** حتى مضاعف **×5** خلال 1.75 ثانية. اجمع الجوائز: **SHIELD** (درع يمتص ضربة واحدة)، **SPREAD** (٣ رصاصات)، **SLOW** (تباطؤ الكويكبات). تتناوب الموجات بين **HEAVY BELT** و**HUNTER** و**SWARM**، ولكل جولة رتبة وإحصاءات.

## Features

- **One-more-run arcade loop:** asteroids split into smaller rocks, kills chain into a combo
  multiplier, and three power-ups (shield, spread shot, slow-motion) drop from destroyed rocks.
- **Hunters and wave events:** every wave after the first brings a twist — a heavy belt, a
  three-hit hunter that fires back, or a small-rock swarm.
- **Stats, ranks, and achievements:** every run ends with destroyed targets, best combo,
  power-ups collected, run time, and a rank (CADET → PILOT → ACE → LEGEND), plus five local
  achievements.
- **Built for phones:** a full-bleed portrait arena that uses the whole screen (no letterbox
  bands, no cabinet chrome), a dynamic logical world that keeps entities readable at phone
  widths, swipe-anywhere relative steering with automatic firing, 44 px touch targets, safe-area
  support, and a full-bleed short-landscape layout.
- **Fast on phones:** no per-frame `shadowBlur` (cached glow sprites instead), a backing-store
  DPR cap based on an approximate pixel budget, rendering paused while paused or hidden, cheap
  CSS on touch devices (no animated atmosphere, blend modes, or backdrop blur), and cached HUD
  writes. Tested at 60 fps in emulated Chromium on a phone viewport (previously ~1.5 fps).
- **Desktop keyboard play preserved:** arrows, Space, P/Esc, M, Enter/Space start, Enter relaunch.
- **Arcade-cabinet presentation on desktop:** marquee, bezel, screws, speaker grille, ambient
  bloom, CRT scanlines, vignette, and subtle chromatic edge treatment.
- **Adaptive canvas:** 960×640 (3:2) on desktop and landscape; 600×~1300 (container-matched) in
  portrait. DPR-aware up to 2× and capped by pixel budget, driven by a delta-clamped
  `requestAnimationFrame` loop.
- **Procedural everything:** star layers, irregular asteroids, rocket thrust, angled bullets,
  power-up sigils, hunter ship, explosions, popups, shockwaves, and screen shake.
- **Synthesized WebAudio:** firing, impacts, splitting, combo chimes, power-up pickups, shield
  break, hunter shots, wave changes, UI, and game over. Audio starts after the first gesture.
- **Accessible and respectful:** semantic dialogs, visible focus rings, a polite live region
  for major events, full `prefers-reduced-motion` support, and no forced animations.
- **Dependency-free and offline-friendly:** works from `file://` with no network; Google Fonts
  enhance the look when online and fall back to local monospace/sans stacks offline.

## How to play

Pilot a lone rocket through a drifting asteroid belt. One collision ends the run unless a
shield is active.

### Keyboard

| Input | Action |
| --- | --- |
| `←` / `→` | Move the rocket |
| `Space` (hold) | Auto-fire (0.16 s cooldown) |
| `P` or `Esc` | Pause / resume |
| `M` | Mute / unmute |
| `Enter` or `Space` | Start from the attract screen |
| `Enter` | Relaunch after game over |

### Touch

| Input | Action |
| --- | --- |
| Drag anywhere on the screen | Steer (relative drag, 1.3× sensitivity, clamped to the playfield) |
| Keep a finger down | Auto-fire |
| Pause button in the HUD | Pause / resume |
| Sound button in the HUD or menu | Mute / unmute |

On touch devices the menu shows DRAG / AUTO / HUD hints instead of keyboard legends, and the
in-game footer reminds you that steering is drag-based. Portrait fills the whole screen with a
taller vertical arena; rotate the phone for the wider 3:2 layout.

## Scoring, combos, and power-ups

### Splitting asteroids

| Asteroid | Radius | Points | When destroyed |
| --- | --- | --- | --- |
| Small | ≤ 26 | 100 | Vaporizes |
| Medium | 27–38 | 50 | Splits into two small rocks (18–24) |
| Large | ≥ 39 | 25 | Splits into two medium rocks (28–34) |

A full large-rock chain is worth 525 points before any multiplier. Splits are capped at 36
rocks on screen.

### Combo multiplier

Each kill extends a 1.75 s combo window. The multiplier rises every three kills:

| Kills in chain | 1–2 | 3–5 | 6–8 | 9–11 | 12+ |
| --- | --- | --- | --- | --- | --- |
| Multiplier | ×1 | ×2 | ×3 | ×4 | ×5 |

### Power-ups

Destroyed targets have a 6% chance to drop a power-up; 18 kills without a drop guarantee one.

| Power-up | Chance | Duration | Effect |
| --- | --- | --- | --- |
| SHIELD | 40% | 12 s or one hit | Absorbs one collision (asteroid, hunter, or hunter shot) without scoring, then grants 1.0 s of invulnerability |
| SPREAD | 35% | 8 s | Fires three bullets at −0.18, 0, and +0.18 radians |
| SLOW | 25% | 5 s | Slows asteroids and the spawner to 55% speed; the ship, bullets, and timers stay real-time |

Same-type pickups refresh the timer. All three can be active together.

### Waves and events

The wave rises every 1,500 points and difficulty caps at wave 12. After wave 1, events cycle
every four waves:

| Wave mod 4 | Event | Effect |
| --- | --- | --- |
| 2 | HEAVY BELT | Two extra large asteroids enter |
| 3 | HUNTER | A hunter enters (one at a time, 3 HP, fires every 2 s, worth 150 points) |
| 0 | SWARM | Five small asteroids enter at once |
| 1 | — | Standard wave |

### Ranks

| Score | Rank |
| --- | --- |
| 0–1,499 | CADET |
| 1,500–3,999 | PILOT |
| 4,000–7,999 | ACE |
| 8,000+ | LEGEND |

### Achievements

Five local achievements unlock a toast and are saved between sessions: FIRST BLOOD, COMBO ACE
(×3 multiplier), DEEP BELT (reach wave 5), SHIELD SAVE, and HIGH ROLLER (5,000 points).

## Run it locally

From this directory:

```bash
python3 -m http.server 8000
```

Then open **http://127.0.0.1:8000/**. You can also open `index.html` directly in a modern
browser; the game works over `file://` too, with no build step.

## Tests and checks

The pure rules live in `game-core.js` (a dependency-free UMD file that works in the browser
and in Node) and are tested with Node's built-in test runner:

```bash
npm run check   # syntax check for game-core.js and game.js
npm test        # unit tests for rules (no installs required, Node 22+)
```

`tests/core.test.js` (13 tests) covers difficulty scaling and caps, scoring tiers, wave
thresholds, combo multipliers, split radii, drag clamping, drop chance/weights/pity, power-up
durations, slow scale, segment-vs-circle collision (vertical, diagonal, zero-length), rank
bands, wave events, hunter aiming, and arena sizing for desktop vs portrait phones.

GitHub Actions runs both commands on every push to `main` and on pull requests.

## Project files

| File | Purpose |
| --- | --- |
| `index.html` | Cabinet markup, canvas, HUD, overlays, inline SVG icons |
| `styles.css` | Cabinet, CRT, typography, overlays, full-bleed portrait and touch styling |
| `game-core.js` | Pure rules shared by the game and unit tests (UMD, no dependencies) |
| `game.js` | Game loop, entities, collisions, input (keyboard + pointer), audio, persistence |
| `tests/core.test.js` | Node test suite for the pure rules |
| `PRODUCT.md` | Product context, design principles, and performance constraints |
| `package.json` | `check` and `test` scripts (no dependencies) |
| `.github/workflows/ci.yml` | CI: syntax check and unit tests on Node 22 |
| `.qa/` | Curated browser verification screenshots |
| `LICENSE` | MIT license |

## Deployment

The game is published with GitHub Pages from the `main` branch at the repository root
(`.nojekyll` keeps the static files untouched). There is no build output to generate — push
to `main` and Pages serves the updated files.

## Browser QA

The v3 build was exercised in Chromium with Playwright (desktop and touch-emulated mobile
contexts) at: 1440×900, 1024×640, 768×1024, 390×844, 360×640, 320×568, 430×932, 844×390,
932×430, and 667×375.

Verified:

- 0 console errors, 0 page errors, 0 failed network requests on the published build.
- Desktop: start, move + fire + scoring, pause via `P`, resume via `Esc`, mute via `M`
  (persisted), game over, stats/rank display, reload persistence, `Enter` to start/relaunch.
- Mobile portrait: full-viewport arena (canvas 390×844 CSS px, backing 780×1687), tap to start,
  relative drag steering (left and right), auto-fire scoring, pause/resume via the HUD, game
  over, restart, and no page scroll or zoom during play.
- Mobile landscape: full-height 3:2 playfield, touch steering, HUD targets ≥ 44 px, high-score
  readout hidden to keep the HUD uncluttered, game over panel and PLAY AGAIN button fully visible.
- All tested viewports: no horizontal or vertical overflow; touch targets ≥ 44 px on coarse
  pointers; menu and game-over panels fit inside the screen without clipping.
- DPR 3: canvas backing store is capped by pixel budget (1008×2182 on 390×844, 1920×1280 on
  desktop at 2×).
- Performance (headless Chromium, software raster, phone viewport 390×844 DPR 3): 60 fps during
  play after the optimization (average frame 16.7 ms, 0 frames over 33 ms in 3 s), measured
  against ~1.5 fps before removing per-frame `shadowBlur` and heavy CSS layers. This is emulation,
  not a physical handset.
- Legacy `asteroidX.*` high score and mute preferences are read on first load; new values are
  written to `nebulaBreaker.*` keys without clearing old data.
- `file://` with networking disabled and reduced-motion emulation: loads, starts, CRT roll and
  decorative animations disabled, 0 JavaScript errors.
- Mechanics dry-run (patched QA build): splitting, ×4 combo chip, all three buff chips and
  timers, shield aura, triple spread bullets, slow-motion tint, power-up drops, hunter spawn
  and wave event, achievement toast.

### Screenshots

- `.qa/01-desktop-menu.png` — desktop start screen
- `.qa/02-desktop-gameplay.png` — desktop gameplay with combo, power-ups, drops, and hunter
- `.qa/03-desktop-gameover.png` — desktop game over with rank and run stats
- `.qa/04-mobile-menu.png` — 390×844 start screen with touch legend
- `.qa/05-mobile-gameplay.png` — 390×844 gameplay after a drag
- `.qa/06-mobile-powerups.png` — 390×844 power-ups and combo HUD
- `.qa/07-mobile-gameover.png` — 390×844 game over with stats
- `.qa/08-landscape-menu.png` — 844×390 landscape start screen
- `.qa/09-landscape-gameplay.png` — 844×390 full-height gameplay
- `.qa/10-mobile-paused.png` — 390×844 pause overlay

## Notes and limitations

- Google Fonts need a network connection; everything stays playable offline with the declared
  fallback stacks.
- High score, mute preference, and achievements are stored per browser profile in
  `localStorage`; they are not synced across devices.
- Browser autoplay policies may keep synthesized audio silent until the first tap, click, or
  key press.
- Old scores are not reset: because splitting and combos raise scores, earlier high scores are
  easier to beat than before.
- Only one hunter is active at a time, and at most three power-ups can be on screen at once.
- There is no online leaderboard, accounts, or PWA/offline install; this is a single-player
  local arcade game.

## License

MIT © 2026 Saqr Sayed. See [LICENSE](LICENSE).
