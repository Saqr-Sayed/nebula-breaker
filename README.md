# ASTEROID X

A self-contained, neon arcade shooter built with vanilla HTML, CSS, and Canvas 2D.
No frameworks, no build step, no image or audio assets: the cabinet, starfield,
asteroids, rocket, effects, and sound are all generated at runtime.

![ASTEROID X desktop start screen](.qa/13-desktop-menu-final.png)

## Run it

From this directory:

```bash
python3 -m http.server 8000
```

Then open **http://127.0.0.1:8000/**. You can also open `index.html` directly in a
modern browser; the game works over `file://` as well.

## How to play

Pilot a lone rocket through a drifting asteroid belt. One hit ends the run.
Asteroids don't split; pick your shots and keep moving.

| Input | Action |
| --- | --- |
| `←` / `→` | Move the rocket |
| `Space` (hold) | Auto-fire (0.16 s cooldown) |
| `P` or `Esc` | Pause / resume |
| `M` | Mute / unmute |
| `Enter` or `Space` | Start from the attract screen |
| `Enter` | Relaunch after game over |

| Asteroid size | Points |
| --- | --- |
| Small | 100 |
| Medium | 50 |
| Large | 25 |

Every 500 points raises the wave and increases belt speed. Wave announcements
appear on the CRT, and difficulty tops out at wave 12. The game pauses
automatically if the window loses focus or the tab becomes hidden.

## Features

- Detailed arcade-cabinet presentation: marquee, bezel, screws, grille, vents,
  ambient bloom, CRT scanlines, vignette, and subtle chromatic edge treatment.
- Internal 960×640 (3:2) canvas, DPR-aware up to 2×, rendered with a
  delta-clamped `requestAnimationFrame` loop.
- Procedural star layers, irregular asteroids, rocket thrust, bullets,
  explosions, popups, shockwaves, and screen shake.
- Synthesized WebAudio sound effects for firing, impacts, wave changes, UI, and
  game over. Audio initializes only after a user gesture.
- Start, pause, and game-over overlays with keyboard-accessible controls and
  visible focus rings. A polite live region announces major state changes.
- High score and mute preference persisted in `localStorage`.
- Respects `prefers-reduced-motion` by disabling screen shake and nonessential
  CSS animation.
- Responsive layout tested at 1440×900 and 390×844, with no page overflow.
- Fonts use Google Fonts when available and robust local/monospace fallbacks
  when offline.

## Project files

| File | Purpose |
| --- | --- |
| `index.html` | Cabinet markup, canvas, HUD, overlays, inline SVG icons |
| `styles.css` | Cabinet, CRT, typography, overlays, focus and responsive styling |
| `game.js` | Game loop, entities, collisions, scoring, audio, input, persistence |
| `.qa/` | Browser verification screenshots |

## Verification

Run the syntax check:

```bash
node --check game.js
```

Result: passes with no output (exit code 0).

Browser QA was performed in Chromium at 1440×900 and 390×844. The shipped build
was checked with trusted browser input (real mouse/keyboard events) while
collecting DevTools console and page errors:

- 0 JavaScript exceptions, 0 console errors, 0 console warnings.
- Start menu, gameplay, pause via `P`, resume via `Esc`, and game over verified.
- Movement, firing, collisions, score updates, and restart via `Enter` verified.
- Wave banner and HUD wave increment observed at 500 points.
- Natural game over reached by collision; final score and high score updated.
- Mute state and high score survived page reloads.
- Reduced-motion media emulation disabled animation and screen shake.
- At DPR 3, the canvas backing buffer correctly capped at 2× (1920×1280) while
  remaining visually crisp.
- No horizontal or vertical page overflow at either viewport.
- `file:///home/saqr/asteroidX/index.html` loads and plays; an offline reload
  still renders and starts, with declared local/monospace font fallbacks in
  place if the web fonts cannot be fetched.

Screenshots:

- `.qa/13-desktop-menu-final.png` — desktop start screen
- `.qa/14-desktop-gameplay-final.png` — desktop gameplay and scoring
- `.qa/15-desktop-paused-final.png` — desktop pause overlay
- `.qa/16-desktop-gameover-final.png` — natural desktop game over
- `.qa/17-mobile-menu-final.png` — 390 px start screen
- `.qa/18-mobile-gameplay-final.png` — 390 px gameplay
- `.qa/19-mobile-paused-final.png` — 390 px pause overlay
- `.qa/20-mobile-gameover-final.png` — natural mobile game over
- `.qa/08-wave-banner.png` — wave 02 announcement at 500 points
- `.qa/21-file-url.png` — direct `file://` load
- `.qa/22-offline-file.png` — offline reload with font fallback

## Notes and limitations

- Keyboard input is required; there are no touch controls. The layout is
  responsive, but the game is designed for a physical keyboard.
- Google Fonts require a network connection. The game remains fully playable
  offline using the declared fallback stacks.
- High score and mute state are stored per browser profile; they are not synced.
- Browser autoplay policies may mute synthesized audio until the first click or
  key press.
