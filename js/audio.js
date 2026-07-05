/*
 * AudioEngine
 * -----------
 * - Plays referenced sound-effect files from /sfx (launch, explosion, crackle).
 * - If a file is missing or fails to load/decode, a synthesized Web Audio
 *   fallback is used instead, so the app is never silent.
 * - Plays looping background music from /music/patriotic.mp3 (bring-your-own).
 *   If that file is absent, a synthesized public-domain tune plays instead.
 *
 * The AudioContext can only start after a user gesture, so unlock() must be
 * called from a click/keydown handler (see main.js start overlay).
 */
(function () {
  "use strict";

  // Referenced sfx files. Drop your own files at these paths to override
  // the synthesized fallbacks. See sfx/README.md.
  const SFX_FILES = {
    launch: "sfx/launch.mp3",
    explosion: "sfx/explosion.mp3",
    crackle: "sfx/crackle.mp3",
  };

  // The app plays the first of these that exists. "patriotic.mp3" is preferred,
  // but common alternate names are tried so a dropped-in file is found.
  const MUSIC_CANDIDATES = [
    "music/patriotic.mp3",
    "music/music.mp3",
    "music/background.mp3",
    "music/song.mp3",
    "music/track.mp3",
    "music/theme.mp3",
  ];

  class AudioEngine {
    constructor() {
      this.ctx = null;
      this.masterGain = null;
      this.sfxGain = null;
      this.musicGain = null;
      this.buffers = {}; // decoded sfx buffers, keyed by name (null = use fallback)
      this.muted = false;
      this.unlocked = false;
      this.musicEl = null;
      this._synthMusicTimer = null;
      this._synthMusicStop = null;
    }

    async unlock() {
      if (this.unlocked) return;
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.95;

      // Compressor/limiter keeps the layered booms punchy without clipping.
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -14;
      this.compressor.knee.value = 24;
      this.compressor.ratio.value = 5;
      this.compressor.attack.value = 0.003;
      this.compressor.release.value = 0.25;

      this.masterGain.connect(this.compressor);
      this.compressor.connect(this.ctx.destination);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 1.0;
      this.sfxGain.connect(this.masterGain);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.35;
      this.musicGain.connect(this.masterGain);

      // Shared noise buffer, reused by every effect so we never allocate a new
      // one per shot (critical during the finale's rapid explosions).
      this.noiseBuf = this._makeNoiseBuffer(2.0);

      // ONE shared echo/reverb bus for all explosions. Previously each explosion
      // built its own delay+feedback network that was never freed, which
      // exhausted the audio graph during the finale and cut the sound out.
      this.echoDelay = this.ctx.createDelay(1.0);
      this.echoDelay.delayTime.value = 0.19;
      const echoFb = this.ctx.createGain();
      echoFb.gain.value = 0.34;
      this.echoWet = this.ctx.createGain();
      this.echoWet.gain.value = 0.5;
      this.echoDelay.connect(echoFb).connect(this.echoDelay);
      this.echoDelay.connect(this.echoWet).connect(this.sfxGain);

      // Voice-limiting bookkeeping (timestamps of recent explosions/launches).
      this._recentBooms = [];
      this._recentLaunches = [];

      if (this.ctx.state === "suspended") {
        try {
          await this.ctx.resume();
        } catch (e) {
          /* ignore */
        }
      }

      this.unlocked = true;

      // Load referenced sfx files in the background (non-blocking).
      this._loadAllSfx();

      // Start music (file if available, else synthesized fallback).
      this._startMusic();
    }

    async _loadAllSfx() {
      await Promise.all(
        Object.keys(SFX_FILES).map(async (name) => {
          try {
            const res = await fetch(SFX_FILES[name]);
            if (!res.ok) throw new Error("missing");
            const arr = await res.arrayBuffer();
            this.buffers[name] = await this.ctx.decodeAudioData(arr);
          } catch (e) {
            // Fallback to synthesis: leave buffer undefined.
            this.buffers[name] = null;
          }
        })
      );
    }

    setMuted(muted) {
      this.muted = muted;
      if (this.masterGain) {
        // Smooth ramp to avoid clicks.
        const now = this.ctx.currentTime;
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.linearRampToValueAtTime(muted ? 0.0001 : 0.95, now + 0.15);
      }
      if (this.musicEl) this.musicEl.muted = muted;
    }

    toggleMute() {
      this.setMuted(!this.muted);
      return this.muted;
    }

    // ---------------- Sound effects ----------------

    _playBuffer(name, gain = 1, rate = 1) {
      const buf = this.buffers[name];
      if (!buf) return false;
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = rate;
      const g = this.ctx.createGain();
      g.gain.value = gain;
      src.connect(g).connect(this.sfxGain);
      src.start();
      return true;
    }

    playLaunch() {
      if (!this.unlocked) return;
      const now = this.ctx.currentTime;
      this._recentLaunches = this._recentLaunches.filter((t) => now - t < 1.0);
      if (this._recentLaunches.length > 12) return; // too many at once -> skip whoosh
      this._recentLaunches.push(now);

      if (this._playBuffer("launch", 0.9, 0.95 + Math.random() * 0.1)) return;
      this._synthLaunch();
    }

    playExplosion(size = 1) {
      if (!this.unlocked) return;

      // Voice limiting: count explosions in the last second and thin out / cap
      // the work so the finale doesn't exhaust the audio graph.
      const now = this.ctx.currentTime;
      this._recentBooms = this._recentBooms.filter((t) => now - t < 1.0);
      const load = this._recentBooms.length;
      if (load > 20) return; // hard cap to protect the audio
      this._recentBooms.push(now);
      const light = load > 7; // fewer layers when many overlap

      const rate = 1.15 - size * 0.25;
      if (this._playBuffer("explosion", 0.9, rate)) {
        if (!light) this._playBuffer("crackle", 0.4, 1);
        return;
      }
      this._synthExplosion(size, light);
    }

    // ---- Synthesized fallbacks ----

    // Allocate a noise buffer once (called from unlock).
    _makeNoiseBuffer(duration) {
      const len = Math.floor(this.ctx.sampleRate * duration);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      return buf;
    }

    _synthLaunch() {
      const now = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.setValueAtTime(400, now);
      bp.frequency.exponentialRampToValueAtTime(1800, now + 0.45);
      bp.Q.value = 1.2;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.35, now + 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.5);
      src.connect(bp).connect(g).connect(this.sfxGain);
      src.start(now);
      src.stop(now + 0.55);
    }

    _synthExplosion(size, light) {
      const now = this.ctx.currentTime;
      const dur = (light ? 0.5 : 0.85) + size * (light ? 0.2 : 0.5);

      // Dry to the sfx bus; also send to the ONE shared echo bus (skipped when
      // thinning out, to keep the graph light during heavy overlap).
      const send = (node) => {
        node.connect(this.sfxGain);
        if (!light) node.connect(this.echoDelay);
      };

      // --- Sharp initial crack (skipped when thinning out) ---
      if (!light) {
        const crack = this.ctx.createBufferSource();
        crack.buffer = this.noiseBuf;
        crack.loop = true;
        const hp = this.ctx.createBiquadFilter();
        hp.type = "highpass";
        hp.frequency.value = 1400;
        const cg = this.ctx.createGain();
        cg.gain.setValueAtTime(1.0, now);
        cg.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
        crack.connect(hp).connect(cg);
        send(cg);
        crack.start(now, Math.random() * 1.5);
        crack.stop(now + 0.1);
      }

      // --- Deep sub-bass boom(s): two layers normally, one when thinning out ---
      const booms = light
        ? [{ f0: 120, f1: 30 }]
        : [{ f0: 160 - size * 30, f1: 34 }, { f0: 95, f1: 26 }];
      for (const b of booms) {
        const osc = this.ctx.createOscillator();
        osc.type = "sine";
        osc.frequency.setValueAtTime(b.f0, now);
        osc.frequency.exponentialRampToValueAtTime(b.f1, now + 0.45);
        const og = this.ctx.createGain();
        og.gain.setValueAtTime(0.9, now);
        og.gain.exponentialRampToValueAtTime(0.0001, now + dur * 0.7);
        osc.connect(og);
        send(og);
        osc.start(now);
        osc.stop(now + dur * 0.7 + 0.05);
      }

      // --- Full-bodied noise roar ---
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      src.loop = true;
      const lp = this.ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.setValueAtTime(2600, now);
      lp.frequency.exponentialRampToValueAtTime(220, now + dur);
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(light ? 0.5 : 0.7, now);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      src.connect(lp).connect(ng);
      send(ng);
      src.start(now, Math.random() * 1.0);
      src.stop(now + dur);

      // --- Crackle tail (lighter/shorter when thinning out) ---
      this._synthCrackle(now + 0.06, light ? 0.4 : 1.0 + size * 0.5, light ? 0.45 : 1);
    }

    _synthCrackle(startTime, duration, intensity = 1) {
      // Capped count keeps node churn bounded during the finale.
      const count = Math.min(40, Math.floor((14 + duration * 22) * intensity));
      for (let i = 0; i < count; i++) {
        const t = startTime + Math.random() * duration;
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuf;
        src.loop = true;
        const bp = this.ctx.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.value = 2000 + Math.random() * 4500;
        bp.Q.value = 5;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.16 * intensity + 0.02, t + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
        src.connect(bp).connect(g).connect(this.sfxGain);
        src.start(t, Math.random() * 1.9);
        src.stop(t + 0.06);
      }
    }

    // ---------------- Music ----------------

    _startMusic() {
      this._tryMusicCandidate(0);
    }

    // Try each candidate filename in turn; fall back to synthesis if none load.
    _tryMusicCandidate(index) {
      if (index >= MUSIC_CANDIDATES.length) {
        this._startSynthMusic();
        return;
      }

      const el = new Audio();
      el.src = MUSIC_CANDIDATES[index];
      el.loop = true;
      el.volume = 0.55;
      el.muted = this.muted;

      let done = false;
      const next = () => {
        if (done) return;
        done = true;
        this._tryMusicCandidate(index + 1);
      };

      el.addEventListener("canplaythrough", () => {
        if (done) return;
        done = true;
        this.musicEl = el;
        el.play().catch(() => this._tryMusicCandidate(index + 1));
      });
      el.addEventListener("error", next);
      el.load();

      // If this candidate hasn't loaded quickly, move on to the next.
      setTimeout(next, 1500);
    }

    // Synthesized fallback: "Yankee Doodle" (public domain) as a looping march.
    _startSynthMusic() {
      if (!this.ctx) return;
      // Note frequencies (Hz).
      const N = {
        G3: 196.0, A3: 220.0, B3: 246.94, C4: 261.63, D4: 293.66,
        E4: 329.63, F4: 349.23, "F#4": 369.99, G4: 392.0, A4: 440.0, B4: 493.88, C5: 523.25, D5: 587.33,
      };
      // [note, beats]; Yankee Doodle melody.
      const melody = [
        ["C4", 1], ["C4", 1], ["D4", 1], ["E4", 1],
        ["C4", 1], ["E4", 1], ["D4", 1], ["G3", 1],
        ["C4", 1], ["C4", 1], ["D4", 1], ["E4", 1],
        ["C4", 2], ["B3", 2],
        ["C4", 1], ["C4", 1], ["D4", 1], ["E4", 1],
        ["F4", 1], ["E4", 1], ["D4", 1], ["C4", 1],
        ["B3", 1], ["G3", 1], ["A3", 1], ["B3", 1],
        ["C4", 2], ["C4", 2],
      ];
      const tempo = 132; // bpm
      const beat = 60 / tempo;

      const scheduleLoop = () => {
        if (!this.ctx) return;
        let t = this.ctx.currentTime + 0.1;
        for (const [note, beats] of melody) {
          const dur = beats * beat;
          this._playMusicNote(N[note], t, dur * 0.92);
          // Simple root/fifth bass on strong beats.
          if (Math.random() < 0.9) {
            this._playMusicNote(N[note] / 2, t, dur * 0.9, "triangle", 0.09);
          }
          t += dur;
        }
        const total = melody.reduce((s, m) => s + m[1], 0) * beat;
        this._synthMusicTimer = setTimeout(scheduleLoop, total * 1000);
      };

      this._synthMusicStop = () => {
        if (this._synthMusicTimer) clearTimeout(this._synthMusicTimer);
        this._synthMusicTimer = null;
      };
      scheduleLoop();
    }

    _playMusicNote(freq, startTime, dur, type = "square", peak = 0.14) {
      const osc = this.ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = freq;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, startTime);
      g.gain.linearRampToValueAtTime(peak, startTime + 0.02);
      g.gain.setValueAtTime(peak, startTime + dur * 0.6);
      g.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);
      // Gentle lowpass so square waves aren't harsh.
      const lp = this.ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 3200;
      osc.connect(lp).connect(g).connect(this.musicGain);
      osc.start(startTime);
      osc.stop(startTime + dur + 0.05);
    }
  }

  window.AudioEngine = new AudioEngine();
})();
