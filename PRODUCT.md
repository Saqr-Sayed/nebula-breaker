# NEBULA BREAKER — Product Context

## Register
Product (arcade game surface). Design serves play; the screen is the game, not a marketing page.

## Users
- **Phone players (primary):** one-handed, portrait, on mid-range Android and iOS browsers, often with spotty connections. They tap a link, expect the game to start in one tap, and need 60fps without heat or battery drain.
- **Desktop players (secondary):** keyboard players on wide screens who expect the cabinet/CRT presentation the game originally shipped with.

## Product Purpose
A neon vector arcade shooter that runs from a single static page with zero dependencies. The phone version is a full-screen vertical arena: drag anywhere to steer, auto-fire while touching, pause and mute from the HUD. Splitting asteroids, combos up to ×5, shield/spread/slow pickups, hunters, wave events, ranks, and run statistics give each 1–3 minute run a reason to be replayed.

## Brand Personality
Late-80s vector cabinet at 2am: precise, luminous, a little laconic. Cyan line-work, magenta threats, warm amber rewards, a quiet starfield behind everything. Copy is short arcade signage ("Break the belt. Chase the combo."), never chatty.

## Anti-references
- Mobile games that shrink a 3:2 desktop canvas into a small letterboxed box with dead space above and below.
- Heavy blur/glass chrome and continuous glow animations layered over a live canvas, which read as "premium" on a desktop GPU and as 1fps on a phone.
- Cluttered free-to-play HUDs, tutorial pop-ups, or store prompts.

## Design Principles
1. **The playfield owns the glass.** On a portrait phone the arena fills the viewport, with a dynamic logical world so entities keep their readable scale and no band is wasted.
2. **One finger, zero friction.** Start, steer, fire, pause, mute and restart all work by touch; targets are at least 44px and live inside safe areas.
3. **Effects must earn their frame budget.** Glow comes from cached sprites and cheap gradients, never per-frame `shadowBlur`; CPU raster on a phone holds 60fps.
4. **Quiet around, loud inside.** The menu, pause and game-over layers stay calm and legible; energy belongs to the playfield and the moment of scoring.
5. **Desktop keeps its cabinet.** The retro cabinet framing, CRT vignette and keyboard controls remain on fine-pointer wide screens.

## Accessibility & Inclusion
- Semantic dialogs, focus-trapped overlays, skip link, visible focus rings, `#sr-live` announcements for state changes.
- `prefers-reduced-motion`: removes screen shake, ambient drift motion and decorative animations.
- Contrast: HUD, buttons and overlays meet 4.5:1 for body text; color is paired with labels (buff names, rank text, glyphs), never color alone.
- Hit targets ≥ 44×44px on coarse pointers; touch actions are tappable without drag.

## Performance Constraints
- No framework, no build step, no external JS dependencies; works from `file://` and GitHub Pages.
- On coarse pointers: no `mix-blend-mode` or animated atmosphere layers over the canvas, no `backdrop-filter` on overlays, no `shadowBlur` in the render loop, backing-store DPR capped by ~2.2MP budget, rendering paused while hidden or paused.
