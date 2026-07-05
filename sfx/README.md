# Sound Effects

The app references these three sound-effect files:

```
sfx/launch.mp3      # the whoosh as a rocket leaves the launcher
sfx/explosion.mp3   # the boom when it detonates
sfx/crackle.mp3     # optional crackle/sizzle layered on the explosion
```

Drop your own files at these exact paths and they will be used automatically.
**If a file is missing**, the app synthesizes that effect with the Web Audio API
instead, so it is never silent. You can provide any subset (e.g. just
`explosion.mp3`) and the rest will fall back to synthesis.

## Where to find free, legal sound effects

- **Mixkit** (https://mixkit.co/free-sound-effects/firework/) — free, no attribution required.
- **Pixabay** (https://pixabay.com/sound-effects/search/firework/) — free for commercial use.
- **Freesound** (https://freesound.org) — many CC0 / Creative Commons clips (check each license).

## Notes

- Short files work best: ~0.3–0.6s for `launch`, ~0.6–1.2s for `explosion`.
- Only `.mp3` paths are wired up by default. To use `.wav`/`.ogg`, edit the
  `SFX_FILES` map at the top of `js/audio.js`.
