# 🎆 4th of July Fireworks

A browser-based fireworks celebration. A stick figure walks back and forth
across a fireworks barge on a river at dusk. Press **Space** to launch a
firework from whichever launcher he's standing in front of — red, white, blue,
or the multi-color **special** launcher that bursts into American flags, rings,
willows, and chrysanthemums.

## Run it

No build step required. Because the app fetches sound/music files, run it from a
local web server (opening `index.html` directly via `file://` blocks `fetch`,
though the synthesized-audio fallback will still work):

```bash
# Python 3
python -m http.server 8000
# then open http://localhost:8000
```

Or use any static server (VS Code "Live Server", `npx serve`, etc.).

## Controls

| Key            | Action                                                        |
| -------------- | ------------------------------------------------------------- |
| **Space**      | Launch — only while the figure is paused at a launcher        |
| **Click**      | Also launches (and starts the show)                           |
| **M**          | Mute / unmute                                                 |
| **F**          | Toggle fullscreen                                             |
| **S**          | Toggle auto "show mode" (fires on its own)                    |

When the show begins, the barge sails in from the left; once it reaches center,
the stick figure starts walking. The figure rushes between the (closely spaced) launchers and pauses
at each one for about two seconds. Space only fires while he's paused at a
launcher; tapping quickly or holding Space during that pause launches a few
(the launch rate is deliberately relaxed so each firework feels special).

> Easter egg (not shown on screen): press **E** for an all-launchers grand
> finale with extra-large bursts. Afterward the boat sails away, the figure
> waves goodbye, and the show ends (no controls launch fireworks after that —
> reload the page to start again).

## Tweaking the explosion size

Open `js/fireworks.js` and change the constant near the top:

```js
const EXPLOSION_SCALE = 1.8; // 1.0 = original size; try 1.5, 2.0, 2.5 ...
```

Bigger values make every firework burst larger on screen. (The grand finale
scales up further on top of this.)

## The launchers

Five launchers sit on the barge, with a **SPECIAL launcher at each end**
(order: special, red, white, blue, special) so special bursts come up more often.

- **Red / White / Blue** — a colored spherical burst.
- **Special** — a random one of these patterns each time it's fired:
  - 🇺🇸 American flag
  - concentric red/white/blue rings
  - drooping willow
  - multi-color chrysanthemum

## Audio (bring your own, with fallbacks)

- **Music:** drop an MP3 at `music/patriotic.mp3` to loop your own track. If it's
  missing, a synthesized public-domain tune plays instead. See `music/README.md`.
- **Sound effects:** drop files at `sfx/launch.mp3`, `sfx/explosion.mp3`,
  `sfx/crackle.mp3`. Missing effects are synthesized. See `sfx/README.md`.

Browsers block audio until you interact with the page, so the app opens with a
start screen that unlocks audio on your first click / Space press.

## Project structure

```
index.html      # markup, HUD, start overlay
styles.css      # layout & overlay styling
js/
  audio.js      # sfx + music engine (files with synthesized fallbacks)
  scene.js      # sky, stars, horizon, river, barge, launchers, stick figure
  fireworks.js  # rocket + particle physics and explosion patterns
  main.js       # canvas, loop, input, controls
music/          # drop patriotic.mp3 here
sfx/            # drop launch/explosion/crackle mp3s here
```
