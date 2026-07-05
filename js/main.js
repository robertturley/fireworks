/*
 * main.js
 * -------
 * Wires everything together: canvas + resize handling, the animation loop,
 * spacebar launching (only when the stick figure is paused at a launcher),
 * the audio-unlock start overlay, the mute / fullscreen / show-mode controls,
 * and the secret "E" grand-finale.
 */
(function () {
  "use strict";

  const canvas = document.getElementById("scene");
  const ctx = canvas.getContext("2d");
  const overlay = document.getElementById("start-overlay");
  const startBtn = document.getElementById("start-btn");
  const muteBtn = document.getElementById("mute-btn");

  let dpr = Math.max(1, window.devicePixelRatio || 1);
  let width = 0;
  let height = 0;
  let started = false;
  let showMode = false;

  let lastLaunch = 0;
  const MIN_LAUNCH_INTERVAL = 500; // ms, throttles held/tapped Space (slower now)
  let showTimer = 0;

  // Grand finale / end-of-show state.
  let finaleActive = false;
  let finaleTime = 0;
  let finaleShotTimer = 0; // rapid single shots from random launchers
  let finaleVolleyTimer = 0; // periodic all-launcher volleys
  let showOver = false; // after the finale the boat sails away; nothing launches

  const FINALE_DURATION = 8.0;
  const FINALE_POWER = 2.4; // finale bursts are much bigger than normal
  const FINALE_SPREAD = 280; // wide sideways spread across the sky
  const FINALE_FLAG_SCALE = 3.0; // size of the closing center-stage flag

  function resize() {
    dpr = Math.max(1, window.devicePixelRatio || 1);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.width = width + "px";
    canvas.style.height = height + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    window.Scene.resize(width, height);
  }

  window.addEventListener("resize", resize);
  resize();

  // ---------------- Launching ----------------

  function launchLauncher(launcher, opts) {
    window.Fireworks.launch(launcher.x, launcher.muzzleY, launcher, window.Scene.horizonY, opts || {});
  }

  // Player-triggered launch: only fires if the figure is paused at a launcher.
  function launchFromActive() {
    if (showOver) return;
    const launcher = window.Scene.getActiveLauncher();
    if (!launcher) return; // figure is between launchers -> no launch

    const now = performance.now();
    if (now - lastLaunch < MIN_LAUNCH_INTERVAL) return;
    lastLaunch = now;
    launchLauncher(launcher);
  }

  function startFinale() {
    if (finaleActive || showOver) return;
    if (window.Scene.phase !== "active") return; // wait until the barge is centered
    finaleActive = true;
    finaleTime = FINALE_DURATION;
    finaleShotTimer = 0;
    finaleVolleyTimer = 0.4;
  }

  function randomLauncher() {
    const ls = window.Scene.launchers;
    return ls[(Math.random() * ls.length) | 0];
  }

  function updateFinale(dt) {
    if (!finaleActive) return;
    finaleTime -= dt;
    finaleShotTimer -= dt;
    finaleVolleyTimer -= dt;

    const progress = 1 - Math.max(0, finaleTime) / FINALE_DURATION; // 0 -> 1
    const power = FINALE_POWER * (1 + progress * 0.6); // grows toward the climax

    // Rapid stream of individual bursts (many distinct explosions across the sky).
    if (finaleShotTimer <= 0) {
      launchLauncher(randomLauncher(), { power, spread: FINALE_SPREAD, finale: true });
      finaleShotTimer = 0.16 - progress * 0.09; // ~0.16s down to ~0.07s
    }

    // Periodic full volley from all four launchers for emphasis.
    if (finaleVolleyTimer <= 0) {
      for (const l of window.Scene.launchers) {
        launchLauncher(l, { power, spread: FINALE_SPREAD, finale: true });
      }
      finaleVolleyTimer = 0.7 - progress * 0.35;
    }

    if (finaleTime <= 0) {
      // Enormous final barrage from every launcher...
      for (const l of window.Scene.launchers) {
        for (let k = 0; k < 3; k++) {
          launchLauncher(l, { power: FINALE_POWER * 1.6, spread: FINALE_SPREAD, finale: true });
        }
      }
      finaleActive = false;
      // Nothing else can be launched during the closing sequence.
      showOver = true;

      // ...then, once the barrage has cleared, the closing American-flag
      // firework blooms front and center and lingers.
      setTimeout(() => {
        const cx = window.innerWidth / 2;
        const cy = window.Scene.horizonY * 0.45;
        window.Fireworks.explodeFlagAt(cx, cy, FINALE_FLAG_SCALE);
      }, 1600);

      // ...and finally, after the flag has lingered, the boat sails away.
      setTimeout(() => {
        window.Scene.startSailing();
      }, 6800);
    }
  }

  // ---------------- Loop ----------------

  let lastTime = performance.now();
  function frame(t) {
    let dt = (t - lastTime) / 1000;
    lastTime = t;
    if (dt > 0.05) dt = 0.05; // clamp after tab switches

    window.Scene.update(dt);
    window.Fireworks.update(dt);

    if (started) updateFinale(dt);

    if (showMode && started && !finaleActive && !showOver) {
      showTimer -= dt;
      if (showTimer <= 0) {
        launchFromActive();
        showTimer = 0.3 + Math.random() * 0.5;
      }
    }

    // Draw order: opaque background, additive fireworks, foreground barge.
    window.Scene.drawBackground(ctx);
    window.Fireworks.draw(ctx);
    window.Scene.drawForeground(ctx);

    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // ---------------- Start / audio unlock ----------------

  async function start() {
    if (started) return;
    started = true;
    overlay.classList.add("hidden");
    // The barge sails in from the left; the figure starts walking once centered.
    window.Scene.beginShow();
    try {
      await window.AudioEngine.unlock();
    } catch (e) {
      /* audio optional */
    }
  }

  startBtn.addEventListener("click", start);
  overlay.addEventListener("click", start);

  // ---------------- Input ----------------

  window.addEventListener(
    "keydown",
    (e) => {
      if (e.code === "Space") {
        e.preventDefault();
        if (!started) {
          start();
          return;
        }
        launchFromActive();
        return;
      }
      if (!started) return;

      switch (e.code) {
        case "KeyM":
          setMuteUI(window.AudioEngine.toggleMute());
          break;
        case "KeyF":
          toggleFullscreen();
          break;
        case "KeyS":
          showMode = !showMode;
          showTimer = 0;
          break;
        case "KeyE": // secret grand finale
          startFinale();
          break;
      }
    },
    { passive: false }
  );

  // Bonus: clicking the sky after start also launches.
  canvas.addEventListener("click", () => {
    if (started) launchFromActive();
  });

  // ---------------- Mute / fullscreen ----------------

  function setMuteUI(muted) {
    muteBtn.textContent = muted ? "🔇" : "🔊";
  }

  muteBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    if (!started) {
      start();
      return;
    }
    setMuteUI(window.AudioEngine.toggleMute());
  });

  function toggleFullscreen() {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  }
})();
