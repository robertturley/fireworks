# Background Music

The app looks for a single looping music track here:

```
music/patriotic.mp3
```

Drop **your own** MP3 file at that exact path and it will loop automatically
while the app runs. If no file is present, the app falls back to a synthesized
public-domain tune ("Yankee Doodle") generated with the Web Audio API, so there
is always music.

## Where to find free, legal patriotic music

Use only music you have the right to use. Good sources for free / royalty-free
or public-domain recordings:

- **Musopen** (https://musopen.org) — public-domain classical & patriotic recordings
  (e.g. "Stars and Stripes Forever", "The Star-Spangled Banner").
- **Pixabay Music** (https://pixabay.com/music/) — free for personal & commercial use.
- **Free Music Archive** (https://freemusicarchive.org) — check each track's license.
- **Incompetech** (https://incompetech.com) — royalty-free (attribution) tracks.

## Notes

- The composition of tunes like "Stars and Stripes Forever" is public domain, but
  a specific **recording/arrangement** may still be copyrighted. Verify the license
  of the actual file you download.
- Only `.mp3` is wired up by default. To use another format, change `MUSIC_FILE`
  in `js/audio.js`.
