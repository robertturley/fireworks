/*
 * Fireworks
 * ---------
 * Rocket + particle simulation. A rocket rises from a launcher, then detonates
 * at its apex into an explosion. Explosion style depends on the launcher type:
 *   - red / white / blue : a colored spherical burst
 *   - special            : cycles through flag, concentric rings, willow, and
 *                          a multi-color chrysanthemum burst
 *
 * ┌───────────────────────────────────────────────────────────────────────┐
 * │  TWEAK ME:  EXPLOSION_SCALE controls how big every firework bursts.     │
 * │  1.0 = the original size.  Try 1.5, 2.0, 2.5 ... for bigger explosions. │
 * └───────────────────────────────────────────────────────────────────────┘
 */
(function () {
  "use strict";

  // >>> Change this to make ALL fireworks bigger or smaller on screen. <<<
  const EXPLOSION_SCALE = 7.0;

  const GRAVITY = 230; // px/s^2
  const NORMAL_SPREAD = 110; // sideways launch velocity range for regular shots
  const PALETTES = {
    red: ["#ff2d3d", "#ff6a52", "#ffb38a"],
    white: ["#ffffff", "#eef2ff", "#fff2c8"],
    blue: ["#3f6bff", "#6f9dff", "#c3d6ff"],
    gold: ["#ffd24d", "#ffb03a", "#fff0b0"],
  };

  function pick(arr) {
    return arr[(Math.random() * arr.length) | 0];
  }

  // ---------------- Particle ----------------

  class Particle {
    constructor(x, y, vx, vy, color, opts = {}) {
      this.x = x;
      this.y = y;
      this.px = x;
      this.py = y;
      this.vx = vx;
      this.vy = vy;
      this.color = color;
      this.size = opts.size || 2;
      this.maxLife = opts.life || 1.2;
      this.life = this.maxLife;
      this.gravity = opts.gravity != null ? opts.gravity : GRAVITY;
      this.drag = opts.drag != null ? opts.drag : 0.9;
      this.flicker = !!opts.flicker;
      // If set, the particle stays at full brightness until its remaining life
      // drops below `fade` seconds, then fades over that window (a "linger").
      this.fade = opts.fade || 0;

      // Formation particles fly to a target point (used by the flag).
      this.formTime = opts.formTime || 0;
      this.age = 0;
      this.formed = this.formTime <= 0;
    }

    update(dt) {
      this.px = this.x;
      this.py = this.y;
      this.age += dt;

      if (!this.formed) {
        this.x += this.vx * dt;
        this.y += this.vy * dt;
        if (this.age >= this.formTime) {
          this.formed = true;
          this.vx = (Math.random() - 0.5) * 4;
          this.vy = 3; // gentle drift so a lingering flag mostly holds position
        }
        return;
      }

      const d = Math.pow(this.drag, dt * 60);
      this.vx *= d;
      this.vy *= d;
      this.vy += this.gravity * dt;
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      this.life -= dt;
    }

    get alpha() {
      if (!this.formed) return 1;
      let a;
      if (this.fade) {
        a = this.life > this.fade ? 1 : Math.max(0, this.life / this.fade);
      } else {
        a = Math.max(0, this.life / this.maxLife);
      }
      if (this.flicker) a *= 0.6 + Math.random() * 0.4;
      return a;
    }

    get dead() {
      return this.formed && this.life <= 0;
    }

    draw(ctx) {
      const a = this.alpha;
      if (a <= 0.01) return;
      ctx.globalAlpha = a;
      ctx.strokeStyle = this.color;
      ctx.lineWidth = this.size;
      ctx.beginPath();
      ctx.moveTo(this.px, this.py);
      ctx.lineTo(this.x, this.y);
      ctx.stroke();
    }
  }

  // ---------------- Rocket ----------------

  class Rocket {
    constructor(x, targetY, launcher, opts = {}) {
      this.x = x;
      this.y = 0; // set by init to launcher muzzle
      this.launcher = launcher;
      this.power = opts.power || 1;
      this.finale = !!opts.finale;
      this.trail = [];
      this.exploded = false;

      const color = launcher.type === "special" ? "gold" : launcher.type;
      this.trailColor = pick(PALETTES[color]);
      this.targetY = targetY;
    }

    init(startY, spread) {
      this.y = startY;
      const rise = startY - this.targetY;
      this.vy = -Math.sqrt(2 * GRAVITY * rise);
      // Angle variation: a sideways velocity so shells arc across the sky.
      this.vx = (Math.random() - 0.5) * 2 * (spread != null ? spread : NORMAL_SPREAD);
    }

    update(dt) {
      this.trail.push({ x: this.x, y: this.y });
      if (this.trail.length > 8) this.trail.shift();

      this.vy += GRAVITY * dt;
      this.x += this.vx * dt;
      this.y += this.vy * dt;

      if (this.vy >= -18 || this.y <= this.targetY) this.exploded = true;
    }

    draw(ctx) {
      ctx.globalAlpha = 1;
      ctx.strokeStyle = this.trailColor;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      for (let i = 0; i < this.trail.length; i++) {
        const p = this.trail[i];
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
      ctx.lineTo(this.x, this.y);
      ctx.stroke();

      ctx.fillStyle = "#fff6d8";
      ctx.beginPath();
      ctx.arc(this.x, this.y, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // ---------------- Manager ----------------

  class Fireworks {
    constructor() {
      this.rockets = [];
      this.particles = [];
    }

    get activeCount() {
      return this.rockets.length + this.particles.length;
    }

    // opts: { power, spread, finale }
    // power scales this individual burst on top of EXPLOSION_SCALE (finale > 1).
    launch(x, muzzleY, launcher, skyHeight, opts = {}) {
      const targetY = skyHeight * (0.06 + Math.random() * 0.36); // wider height range
      const r = new Rocket(x, targetY, launcher, { power: opts.power, finale: opts.finale });
      r.init(muzzleY, opts.spread);
      this.rockets.push(r);
      if (window.AudioEngine) window.AudioEngine.playLaunch();
    }

    explode(rocket) {
      const { x, y, launcher } = rocket;
      const type = launcher.type;
      const mult = EXPLOSION_SCALE * (rocket.power || 1);

      if (type === "special") {
        const pattern = this._pickSpecialPattern(rocket.finale);
        this._explodeSpecial(x, y, pattern, mult);
      } else {
        this._explodeColor(x, y, type, mult);
      }

      if (window.AudioEngine) window.AudioEngine.playExplosion(Math.min(2.5, mult));
    }

    // Weighted pattern choice. During the regular show the flag is rare (~1/10)
    // and the willow is the most common. During the finale the flag returns to
    // its previous ~1/4 frequency.
    _pickSpecialPattern(finale) {
      const weights = finale
        ? { flag: 0.25, willow: 0.35, rings: 0.2, chrysanthemum: 0.2 }
        : { flag: 0.2, willow: 0.3, rings: 0.2, chrysanthemum: 0.3 };
      let r = Math.random();
      for (const key of Object.keys(weights)) {
        r -= weights[key];
        if (r <= 0) return key;
      }
      return "chrysanthemum";
    }

    // Detonate an American-flag burst at an exact spot (used for the finale
    // closer). `mult` is applied directly (not multiplied by EXPLOSION_SCALE)
    // so the closing flag is a consistent, prominent size.
    explodeFlagAt(x, y, mult) {
      this._explodeFlag(x, y, mult, { linger: true });
      this._flash(x, y, "#ffe9a0", Math.min(mult, 3.2));
      if (window.AudioEngine) window.AudioEngine.playExplosion(Math.min(2.5, mult));
    }

    _explodeColor(x, y, type, mult) {
      const palette = PALETTES[type];
      const cm = Math.min(mult, 3); // cap count growth for performance
      const n = Math.round(90 + cm * 20);
      const sizeF = 0.85 + mult * 0.18;
      for (let i = 0; i < n; i++) {
        const ang = (Math.PI * 2 * i) / n + Math.random() * 0.05;
        const speed = (120 + Math.random() * 160) * mult;
        this.particles.push(
          new Particle(x, y, Math.cos(ang) * speed, Math.sin(ang) * speed, pick(palette), {
            size: 2.2 * sizeF,
            life: (1.1 + Math.random() * 0.8) * (0.9 + mult * 0.12),
            drag: 0.9,
            flicker: type === "white",
          })
        );
      }
      this._flash(x, y, type === "white" ? "#ffffff" : palette[0], mult);
    }

    _explodeSpecial(x, y, pattern, mult) {
      switch (pattern) {
        case "flag":
          this._explodeFlag(x, y, mult);
          break;
        case "rings":
          this._explodeRings(x, y, mult);
          break;
        case "willow":
          this._explodeWillow(x, y, mult);
          break;
        default:
          this._explodeChrysanthemum(x, y, mult);
      }
      this._flash(x, y, "#ffe9a0", mult);
    }

    _explodeRings(x, y, mult) {
      const rings = [
        { color: PALETTES.red[0], speed: 90 },
        { color: PALETTES.white[0], speed: 160 },
        { color: PALETTES.blue[0], speed: 230 },
      ];
      const sizeF = 0.85 + mult * 0.18;
      for (const ring of rings) {
        const n = 64;
        for (let i = 0; i < n; i++) {
          const ang = (Math.PI * 2 * i) / n;
          this.particles.push(
            new Particle(x, y, Math.cos(ang) * ring.speed * mult, Math.sin(ang) * ring.speed * mult, ring.color, {
              size: 2.2 * sizeF,
              life: (1.3 + Math.random() * 0.5) * (0.9 + mult * 0.12),
              drag: 0.92,
            })
          );
        }
      }
    }

    _explodeWillow(x, y, mult) {
      // Classic gold weeping willow: a rising dome of tendrils that slow to a
      // stop and then droop down in long, slow, twinkling streamers.
      // Speed is capped (independent of large EXPLOSION_SCALE) so the tendrils
      // stay on screen and the signature weeping droop is always visible.
      const colors = [
        PALETTES.gold[0], PALETTES.gold[0], PALETTES.gold[1], PALETTES.gold[2],
        PALETTES.red[0], PALETTES.white[0], PALETTES.blue[0],
      ];
      const cm = Math.min(mult, 3); // count growth
      const sm = 1 + Math.min(mult, 3) * 0.6; // gentle, capped size/spread growth
      const n = Math.round(150 + cm * 30);
      const sizeF = 0.9 + Math.min(mult, 3) * 0.25;

      for (let i = 0; i < n; i++) {
        const ang = (Math.PI * 2 * i) / n + Math.random() * 0.1;
        const speed = (55 + Math.random() * 70) * sm;
        // Upward bias so tendrils rise into a dome, then weep back down.
        const vx = Math.cos(ang) * speed;
        const vy = Math.sin(ang) * speed - 55 * sm;
        this.particles.push(
          new Particle(x, y, vx, vy, pick(colors), {
            size: 2.6 * sizeF,
            life: 3.2 + Math.random() * 2.0, // long hang so the droop shows
            drag: 0.9, // stops outward quickly, then gravity takes over
            gravity: GRAVITY * 0.5, // steady, visible weeping fall
            flicker: true,
          })
        );
      }

      // Extra hanging "drips" biased downward to accent the weeping strands.
      const drips = Math.round(70 + cm * 18);
      for (let i = 0; i < drips; i++) {
        const ang = Math.random() * Math.PI * 2;
        const speed = (20 + Math.random() * 55) * sm;
        this.particles.push(
          new Particle(x, y, Math.cos(ang) * speed, Math.sin(ang) * speed - 25 * sm, PALETTES.gold[2], {
            size: 1.8 * sizeF,
            life: 2.6 + Math.random() * 1.8,
            drag: 0.92,
            gravity: GRAVITY * 0.55,
            flicker: true,
          })
        );
      }
    }

    _explodeChrysanthemum(x, y, mult) {
      const colors = [PALETTES.red[0], PALETTES.white[0], PALETTES.blue[0]];
      const cm = Math.min(mult, 3); // cap count growth for performance
      const n = Math.round(130 + cm * 25);
      const sizeF = 0.85 + mult * 0.18;
      for (let i = 0; i < n; i++) {
        const ang = (Math.PI * 2 * i) / n + Math.random() * 0.04;
        const speed = (100 + Math.random() * 200) * mult;
        this.particles.push(
          new Particle(x, y, Math.cos(ang) * speed, Math.sin(ang) * speed, colors[i % 3], {
            size: 2.2 * sizeF,
            life: (1.2 + Math.random() * 0.9) * (0.9 + mult * 0.12),
            drag: 0.9,
            flicker: true,
          })
        );
      }
    }

    _explodeFlag(x, y, mult, opts = {}) {
      // Cap the flag's physical size so it stays legible even at high scales.
      const fscale = Math.min(mult, 3.2);
      const points = buildFlagPoints(fscale);
      const formTime = 0.5;
      const sizeF = 0.85 + fscale * 0.18;
      // The finale's closing flag lingers much longer and barely drifts.
      const life = opts.linger ? 5.2 : 1.6;
      const fade = opts.linger ? 1.6 : 0;
      const gravity = opts.linger ? GRAVITY * 0.06 : GRAVITY * 0.8;
      for (const p of points) {
        const tx = x + p.dx;
        const ty = y + p.dy;
        const vx = (tx - x) / formTime;
        const vy = (ty - y) / formTime;
        this.particles.push(
          new Particle(x, y, vx, vy, p.color, {
            size: (opts.linger ? 2.9 : 2.4) * sizeF,
            life: life,
            fade: fade,
            drag: 0.9,
            gravity: gravity,
            formTime: formTime,
          })
        );
      }
    }

    _flash(x, y, color, mult) {
      this.particles.push(
        new Particle(x, y, 0, 0, color, { size: 26 * mult, life: 0.18, drag: 0.5, gravity: 0 })
      );
    }

    update(dt) {
      for (let i = this.rockets.length - 1; i >= 0; i--) {
        const r = this.rockets[i];
        r.update(dt);
        if (r.exploded) {
          this.explode(r);
          this.rockets.splice(i, 1);
        }
      }
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.update(dt);
        if (p.dead) this.particles.splice(i, 1);
      }
    }

    draw(ctx) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.lineCap = "round";
      for (const r of this.rockets) r.draw(ctx);
      for (const p of this.particles) p.draw(ctx);
      ctx.restore();
      ctx.globalAlpha = 1;
    }
  }

  // Build relative particle positions that read as a US flag (scaled by mult).
  function buildFlagPoints(mult) {
    const scale = mult || 1;
    const Wf = 190 * scale;
    const Hf = Wf * 0.62;
    const cols = 30;
    const rows = 20;
    const stripeCount = 13;
    const cantonW = Wf * 0.4;
    const cantonH = (Hf * 7) / 13;

    const red = "#ff2d3d";
    const white = "#ffffff";
    const blue = "#2b52ff";

    const points = [];
    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < rows; j++) {
        const fx = i / (cols - 1);
        const fy = j / (rows - 1);
        const dx = -Wf / 2 + fx * Wf;
        const dy = -Hf / 2 + fy * Hf;

        const inCanton = fx * Wf < cantonW && fy * Hf < cantonH;
        let color;
        if (inCanton) {
          const sx = (fx * Wf) / cantonW;
          const sy = (fy * Hf) / cantonH;
          const starU = Math.abs((sx * 5) % 1 - 0.5);
          const starV = Math.abs((sy * 4) % 1 - 0.5);
          color = starU < 0.16 && starV < 0.16 ? white : blue;
        } else {
          const stripe = Math.floor(fy * stripeCount);
          color = stripe % 2 === 0 ? red : white;
        }
        points.push({ dx, dy, color });
      }
    }
    return points;
  }

  window.Fireworks = new Fireworks();
})();
