/*
 * Scene
 * -----
 * Draws the static/animated backdrop: dusk sky, faint twinkling stars,
 * a horizon silhouette, the river, the fireworks barge with four launchers,
 * and the stick figure who rushes between launchers and pauses at each one.
 *
 * The stick figure only counts as "at" a launcher while he is paused there.
 * While he is rushing between launchers, getActiveLauncher() returns null and
 * the spacebar should not fire (handled in main.js).
 */
(function () {
  "use strict";

  // Five launchers: a SPECIAL at each end for more flag/willow/ring bursts.
  const LAUNCHER_TYPES = [
    { type: "special", name: "SPECIAL", color: "#ffd24d" },
    { type: "red", name: "RED", color: "#ff3b47" },
    { type: "white", name: "WHITE", color: "#f2f4ff" },
    { type: "blue", name: "BLUE", color: "#4d7bff" },
    { type: "special", name: "SPECIAL", color: "#ffd24d" },
  ];

  const PAUSE_DURATION = 2.0; // seconds lingering at each launcher
  const MOVE_SPEED = 340; // px/sec rush between launchers
  const LAUNCHER_SPACING = 74; // px between adjacent launchers (kept close)
  const DECK_PAD = 70; // deck length beyond the end launchers
  const SAIL_SPEED = 130; // px/sec the barge sails away after the finale
  const SAIL_IN_SPEED = 160; // px/sec the barge sails in from the left at start

  class Scene {
    constructor() {
      this.w = 0;
      this.h = 0;
      this.stars = [];
      this.launchers = [];
      this.horizonY = 0;
      this.waterY = 0;
      this.bargeY = 0;
      this.bargeLeft = 0;
      this.bargeRight = 0;

      // Stick figure state machine.
      this.figureX = 0;
      this.figureIndex = 0;
      this.targetIndex = 0;
      this.figureState = "pause"; // "pause" | "move"
      this.pauseTimer = PAUSE_DURATION;
      this.moveDir = 1;
      this.walkPhase = 0;
      this.facing = 1;

      // Show phases: barge sails in from the left, runs, then sails away.
      //   "intro"      -> parked at left, figure standing still (opening screen)
      //   "sailingIn"  -> gliding toward center
      //   "active"     -> centered; figure walks between launchers as normal
      //   "sailingAway"-> show over; gliding off to the right, figure waving
      this.phase = "intro";
      this.offsetX = 0; // horizontal draw offset for the whole barge
      this.introOffset = 0; // offset that parks the barge at the left
      this.wavePhase = 0;

      this.time = 0;
    }

    // Called when the user starts the show: the barge sails in from the left.
    beginShow() {
      if (this.phase === "intro") this.phase = "sailingIn";
    }

    startSailing() {
      this.phase = "sailingAway";
    }

    resize(w, h) {
      this.w = w;
      this.h = h;
      this.horizonY = Math.round(h * 0.78);
      this.waterY = Math.round(h * 0.82);
      this.bargeY = Math.round(h * 0.9);

      // Launchers are grouped close together and centered.
      const center = w / 2;
      const groupWidth = LAUNCHER_SPACING * (LAUNCHER_TYPES.length - 1);
      const startX = center - groupWidth / 2;
      this.launchers = LAUNCHER_TYPES.map((t, i) => {
        const x = startX + i * LAUNCHER_SPACING;
        return { ...t, x, y: this.bargeY - 8, muzzleY: this.bargeY - 56 };
      });

      // Barge wraps the launcher group with a little deck on each side.
      this.bargeLeft = startX - DECK_PAD;
      this.bargeRight = startX + groupWidth + DECK_PAD;

      // Idle standing spot: on the deck between the first two launchers so the
      // figure is clearly NOT behind any launcher on the opening screen.
      this.idleX = (this.launchers[0].x + this.launchers[1].x) / 2;

      // Offset that parks the whole barge near the left edge for the intro.
      this.introOffset = 20 - this.bargeLeft;

      this._buildStars();

      // Position the barge/figure appropriately for the current phase.
      if (this.phase === "intro") {
        this.offsetX = this.introOffset;
      } else if (this.phase === "active") {
        this.offsetX = 0;
      }
      if (this.phase === "active") {
        this.figureX = this.launchers[this.figureIndex].x;
      } else if (this.phase !== "sailingAway") {
        this.figureX = this.idleX;
      }
    }

    _buildStars() {
      this.stars = [];
      // Slightly denser + a touch brighter than before, still a dusk sky.
      const count = Math.floor((this.w * this.horizonY) / 6500);
      for (let i = 0; i < count; i++) {
        this.stars.push({
          x: Math.random() * this.w,
          y: Math.random() * this.horizonY * 0.94,
          size: Math.random() < 0.8 ? 1.0 : 1.9,
          baseAlpha: 0.16 + Math.random() * 0.42, // a bit more visible
          phase: Math.random() * Math.PI * 2,
          speed: 0.4 + Math.random() * 1.4,
        });
      }
    }

    update(dt) {
      this.time += dt;

      if (this.phase === "intro") {
        // Parked at the left, figure standing still (opening screen).
        this.offsetX = this.introOffset;
        this.figureX = this.idleX;
        return;
      }

      if (this.phase === "sailingIn") {
        // Glide toward center; the figure keeps standing still until we arrive.
        this.offsetX += SAIL_IN_SPEED * dt;
        this.figureX = this.idleX;
        if (this.offsetX >= 0) {
          this.offsetX = 0;
          this.phase = "active";
          // Now the figure begins walking, starting at the first launcher.
          this.figureIndex = 0;
          this.targetIndex = 0;
          this.moveDir = 1;
          this.figureState = "pause";
          this.pauseTimer = PAUSE_DURATION;
          this.figureX = this.launchers[0].x;
        }
        return;
      }

      if (this.phase === "sailingAway") {
        // The show is over: ride the barge off-screen and wave goodbye.
        this.offsetX += SAIL_SPEED * dt;
        this.wavePhase += dt * 8;
        return;
      }

      // phase === "active": walk back and forth between the launchers.
      if (this.figureState === "pause") {
        this.figureX = this.launchers[this.figureIndex].x;
        this.walkPhase += dt * 2.2; // gentle idle bob
        this.pauseTimer -= dt;
        if (this.pauseTimer <= 0) {
          // Ping-pong to the next launcher.
          let next = this.figureIndex + this.moveDir;
          if (next > this.launchers.length - 1) {
            this.moveDir = -1;
            next = this.figureIndex - 1;
          } else if (next < 0) {
            this.moveDir = 1;
            next = this.figureIndex + 1;
          }
          this.targetIndex = next;
          this.facing = next > this.figureIndex ? 1 : -1;
          this.figureState = "move";
        }
      } else {
        // Rushing between launchers.
        this.walkPhase += dt * MOVE_SPEED * 0.09;
        const targetX = this.launchers[this.targetIndex].x;
        const dx = targetX - this.figureX;
        const stepDist = MOVE_SPEED * dt;
        if (Math.abs(dx) <= stepDist) {
          this.figureX = targetX;
          this.figureIndex = this.targetIndex;
          this.figureState = "pause";
          this.pauseTimer = PAUSE_DURATION;
        } else {
          this.figureX += Math.sign(dx) * stepDist;
        }
      }
    }

    // Returns the launcher the figure is currently standing at, or null if he
    // is rushing between launchers.
    getActiveLauncher() {
      if (this.phase !== "active") return null;
      if (this.figureState !== "pause") return null;
      return this.launchers[this.figureIndex];
    }

    // ------------- Drawing -------------

    drawBackground(ctx) {
      this._drawSky(ctx);
      this._drawStars(ctx);
      this._drawHorizon(ctx);
      this._drawWater(ctx);
    }

    _drawSky(ctx) {
      const g = ctx.createLinearGradient(0, 0, 0, this.horizonY);
      g.addColorStop(0.0, "#04060f");
      g.addColorStop(0.35, "#0a1230");
      g.addColorStop(0.7, "#182247");
      g.addColorStop(0.9, "#3a2a52");
      g.addColorStop(1.0, "#7a4a44");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, this.w, this.horizonY);

      const glow = ctx.createLinearGradient(0, this.horizonY - 130, 0, this.horizonY);
      glow.addColorStop(0, "rgba(255,150,90,0)");
      glow.addColorStop(1, "rgba(255,140,80,0.24)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, this.horizonY - 130, this.w, 130);
    }

    _drawStars(ctx) {
      for (const s of this.stars) {
        const tw = 0.6 + 0.4 * Math.sin(this.time * s.speed + s.phase);
        ctx.globalAlpha = s.baseAlpha * tw;
        ctx.fillStyle = "#eaf0ff";
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
        ctx.fill();
        // Brighter stars get a soft halo.
        if (s.size > 1.5) {
          ctx.globalAlpha = s.baseAlpha * tw * 0.35;
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.size * 2.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    }

    _drawHorizon(ctx) {
      ctx.fillStyle = "#070a16";
      ctx.beginPath();
      ctx.moveTo(0, this.horizonY);
      const step = 26;
      let seed = 2;
      for (let x = 0; x <= this.w; x += step) {
        seed = (seed * 9301 + 49297) % 233280;
        const r = seed / 233280;
        const bump = 4 + r * 16;
        ctx.lineTo(x, this.horizonY - bump);
      }
      ctx.lineTo(this.w, this.horizonY);
      ctx.closePath();
      ctx.fill();
    }

    _drawWater(ctx) {
      const g = ctx.createLinearGradient(0, this.horizonY, 0, this.h);
      g.addColorStop(0, "#0c1430");
      g.addColorStop(0.5, "#080d20");
      g.addColorStop(1, "#04060f");
      ctx.fillStyle = g;
      ctx.fillRect(0, this.horizonY, this.w, this.h - this.horizonY);

      const t = this.time;
      const waterH = this.h - this.horizonY;

      // Undulating wave crests that drift and ripple to suggest moving water.
      // Closer rows (lower on screen) have larger amplitude and faster motion.
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const rows = 26;
      for (let i = 0; i < rows; i++) {
        const p = i / (rows - 1);
        const baseY = this.horizonY + Math.pow(p, 1.35) * waterH;
        const amp = 0.6 + p * 3.4; // bigger swells nearer the viewer
        const freq = 0.012 + p * 0.01;
        const speed = 0.6 + p * 1.6;
        const drift = Math.sin(t * 0.25 + i * 0.6) * (1 + p * 2); // vertical bob

        const a = 0.03 + 0.06 * (0.5 + 0.5 * Math.sin(t * speed + i));
        ctx.strokeStyle = `rgba(130,165,235,${a})`;
        ctx.lineWidth = 1 + p * 0.8;
        ctx.beginPath();
        for (let x = 0; x <= this.w; x += 14) {
          const y = baseY + drift + Math.sin(x * freq + t * speed + i) * amp;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      ctx.restore();

      // A few brighter, slow-moving glints on the surface.
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (let i = 0; i < 22; i++) {
        const gx = (i * 137.5 + t * (12 + (i % 5) * 6)) % this.w;
        const gp = 0.2 + ((i * 0.13) % 0.8);
        const gy = this.horizonY + Math.pow(gp, 1.3) * waterH + Math.sin(t * 1.4 + i) * 3;
        const ga = 0.05 + 0.08 * Math.abs(Math.sin(t * 1.1 + i * 2));
        ctx.fillStyle = `rgba(180,205,255,${ga})`;
        ctx.fillRect(gx, gy, 10 + (i % 4) * 6, 1.4);
      }
      ctx.restore();
    }

    // Foreground drawn on top of fireworks so descending sparks go behind it.
    drawForeground(ctx) {
      ctx.save();
      if (this.offsetX) ctx.translate(this.offsetX, 0);
      this._drawBarge(ctx);
      this._drawLaunchers(ctx);
      this._drawFigure(ctx);
      ctx.restore();
    }

    _drawBarge(ctx) {
      const left = this.bargeLeft;
      const right = this.bargeRight;
      const deckTop = this.bargeY - 16;
      const hullBottom = Math.min(this.h - 4, this.bargeY + 40);
      const w = right - left;

      // --- Reflection on the water (draw first, behind the hull) ---
      ctx.save();
      ctx.globalAlpha = 0.16;
      const refl = ctx.createLinearGradient(0, this.bargeY, 0, this.bargeY + 70);
      refl.addColorStop(0, "#3a2a1c");
      refl.addColorStop(1, "rgba(58,42,28,0)");
      ctx.fillStyle = refl;
      ctx.fillRect(left + 20, this.bargeY, w - 40, 70);
      ctx.restore();

      // --- Hull ---
      const hull = ctx.createLinearGradient(0, deckTop, 0, hullBottom);
      hull.addColorStop(0, "#3b2a1b");
      hull.addColorStop(1, "#1c130c");
      ctx.fillStyle = hull;
      ctx.beginPath();
      ctx.moveTo(left, deckTop);
      ctx.lineTo(right, deckTop);
      ctx.lineTo(right - 42, hullBottom);
      ctx.lineTo(left + 42, hullBottom);
      ctx.closePath();
      ctx.fill();

      // Waterline highlight.
      ctx.strokeStyle = "rgba(150,190,255,0.25)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(left + 40, hullBottom - 2);
      ctx.lineTo(right - 40, hullBottom - 2);
      ctx.stroke();

      // --- Deck with planks ---
      ctx.fillStyle = "#4a3524";
      ctx.fillRect(left, deckTop, w, 16);
      ctx.strokeStyle = "rgba(0,0,0,0.28)";
      ctx.lineWidth = 1;
      for (let x = left + 16; x < right; x += 26) {
        ctx.beginPath();
        ctx.moveTo(x, deckTop);
        ctx.lineTo(x, deckTop + 16);
        ctx.stroke();
      }
      // Top edge highlight.
      ctx.fillStyle = "rgba(255,220,170,0.10)";
      ctx.fillRect(left, deckTop, w, 3);

      // --- Corner posts ---
      ctx.fillStyle = "#2a1d12";
      ctx.fillRect(left + 4, deckTop - 18, 8, 20);
      ctx.fillRect(right - 12, deckTop - 18, 8, 20);
      ctx.fillStyle = "#ffd24d";
      ctx.beginPath();
      ctx.arc(left + 8, deckTop - 18, 3, 0, Math.PI * 2);
      ctx.arc(right - 8, deckTop - 18, 3, 0, Math.PI * 2);
      ctx.fill();

      // --- Patriotic bunting draped along the deck front ---
      const swags = 8;
      const bw = w / swags;
      const buntingColors = ["#ff3b47", "#f2f4ff", "#4d7bff"];
      for (let i = 0; i < swags; i++) {
        const sx = left + i * bw;
        ctx.fillStyle = buntingColors[i % 3];
        ctx.beginPath();
        ctx.moveTo(sx, deckTop + 15);
        ctx.lineTo(sx + bw, deckTop + 15);
        ctx.quadraticCurveTo(sx + bw / 2, deckTop + 15 + 14, sx, deckTop + 15);
        ctx.fill();
      }
    }

    _drawLaunchers(ctx) {
      // A shared rack under the tubes.
      const first = this.launchers[0].x;
      const last = this.launchers[this.launchers.length - 1].x;
      const rackY = this.bargeY - 20;
      ctx.fillStyle = "#241a12";
      ctx.fillRect(first - 16, rackY, last - first + 32, 8);

      for (const l of this.launchers) {
        const tubeW = 16;
        const tubeH = 40;
        const x = l.x;
        const baseY = this.bargeY - 16;
        const topY = baseY - tubeH;

        // Little wooden base block.
        ctx.fillStyle = "#3a2a1c";
        ctx.fillRect(x - tubeW / 2 - 3, baseY - 6, tubeW + 6, 8);

        // Tube body with metallic shading.
        const grad = ctx.createLinearGradient(x - tubeW / 2, 0, x + tubeW / 2, 0);
        grad.addColorStop(0, "#0e0e14");
        grad.addColorStop(0.5, "#33333f");
        grad.addColorStop(1, "#0e0e14");
        ctx.fillStyle = grad;
        ctx.fillRect(x - tubeW / 2, topY, tubeW, tubeH);

        // Rim bands.
        ctx.fillStyle = "#5a5a68";
        ctx.fillRect(x - tubeW / 2, topY, tubeW, 3);
        ctx.fillRect(x - tubeW / 2, baseY - 8, tubeW, 3);

        // Color identity band + muzzle.
        if (l.type === "special") {
          const bands = ["#ff3b47", "#f2f4ff", "#4d7bff"];
          for (let i = 0; i < 3; i++) {
            ctx.fillStyle = bands[i];
            ctx.fillRect(x - tubeW / 2, topY + 4 + i * 4, tubeW, 4);
          }
        } else {
          ctx.fillStyle = l.color;
          ctx.fillRect(x - tubeW / 2, topY + 4, tubeW, 7);
        }

        // Muzzle opening.
        ctx.fillStyle = "#000";
        ctx.beginPath();
        ctx.ellipse(x, topY + 2, tubeW / 2 - 1, 3, 0, 0, Math.PI * 2);
        ctx.fill();

        // Fuse.
        ctx.strokeStyle = "#c9a36a";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(x + tubeW / 2, topY + 8);
        ctx.quadraticCurveTo(x + tubeW / 2 + 6, topY + 4, x + tubeW / 2 + 4, topY - 2);
        ctx.stroke();

        // Muzzle glow, stronger for the launcher the figure is at.
        const isActive =
          this.phase === "active" &&
          this.figureState === "pause" &&
          this.launchers[this.figureIndex] === l;
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        const c = l.type === "special" ? "#ffd24d" : l.color;
        const rad = isActive ? 20 : 12;
        const gg = ctx.createRadialGradient(x, topY, 0, x, topY, rad);
        gg.addColorStop(0, c);
        gg.addColorStop(1, "rgba(0,0,0,0)");
        ctx.globalAlpha = isActive ? 0.75 : 0.4;
        ctx.fillStyle = gg;
        ctx.beginPath();
        ctx.arc(x, topY, rad, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    _drawFigure(ctx) {
      const x = this.figureX;
      const feetY = this.bargeY - 16;
      const s = 1.5; // bigger than before for visibility
      const legLen = 15 * s;
      const bodyLen = 20 * s;
      const headR = 6 * s;

      const hipY = feetY - legLen;
      const shoulderY = hipY - bodyLen;
      const headY = shoulderY - headR - 2;

      const moving = this.phase === "active" && this.figureState === "move";
      const swing = moving ? Math.sin(this.walkPhase) * 8 : Math.sin(this.walkPhase) * 1.5;
      const armSwing = -swing;
      const face = this.facing;

      // Soft glow halo so he reads against the dark water.
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const halo = ctx.createRadialGradient(x, shoulderY, 0, x, shoulderY, 46);
      halo.addColorStop(0, "rgba(255,240,200,0.20)");
      halo.addColorStop(1, "rgba(255,240,200,0)");
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(x, shoulderY, 46, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      // Dark outline underlay for contrast, then bright colored limbs on top.
      const drawLimbs = (color, width) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        // Legs (blue trousers).
        ctx.beginPath();
        ctx.moveTo(x, hipY);
        ctx.lineTo(x + swing, feetY);
        ctx.moveTo(x, hipY);
        ctx.lineTo(x - swing, feetY);
        ctx.stroke();
      };

      // Leg outline + color.
      drawLimbs("rgba(0,0,0,0.55)", 8);
      ctx.strokeStyle = "#3b6bd6";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(x, hipY);
      ctx.lineTo(x + swing, feetY);
      ctx.moveTo(x, hipY);
      ctx.lineTo(x - swing, feetY);
      ctx.stroke();

      // Shoes.
      ctx.fillStyle = "#1a1a22";
      ctx.beginPath();
      ctx.arc(x + swing, feetY, 3.5, 0, Math.PI * 2);
      ctx.arc(x - swing, feetY, 3.5, 0, Math.PI * 2);
      ctx.fill();

      // Torso (white shirt) with outline.
      ctx.strokeStyle = "rgba(0,0,0,0.55)";
      ctx.lineWidth = 11;
      ctx.beginPath();
      ctx.moveTo(x, hipY);
      ctx.lineTo(x, shoulderY);
      ctx.stroke();
      ctx.strokeStyle = "#f6f8ff";
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(x, hipY);
      ctx.lineTo(x, shoulderY);
      ctx.stroke();
      // Red sash across the shirt.
      ctx.strokeStyle = "#ff3b47";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(x - 4, shoulderY + 2);
      ctx.lineTo(x + 4, hipY - 3);
      ctx.stroke();

      // Arms (white sleeves) with outline. While sailing away, one arm waves.
      let raX, raY;
      if (this.phase === "sailingAway") {
        raX = x + 15;
        raY = shoulderY - 14 + Math.sin(this.wavePhase) * 5; // waving goodbye
      } else {
        raX = x + armSwing;
        raY = shoulderY + 16;
      }
      const laX = x - armSwing;
      const laY = shoulderY + 16;

      ctx.strokeStyle = "rgba(0,0,0,0.5)";
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(x, shoulderY + 4);
      ctx.lineTo(raX, raY);
      ctx.moveTo(x, shoulderY + 4);
      ctx.lineTo(laX, laY);
      ctx.stroke();
      ctx.strokeStyle = "#f6f8ff";
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(x, shoulderY + 4);
      ctx.lineTo(raX, raY);
      ctx.moveTo(x, shoulderY + 4);
      ctx.lineTo(laX, laY);
      ctx.stroke();

      // Head (skin tone) with outline.
      ctx.fillStyle = "rgba(0,0,0,0.5)";
      ctx.beginPath();
      ctx.arc(x, headY, headR + 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#f4c9a0";
      ctx.beginPath();
      ctx.arc(x, headY, headR, 0, Math.PI * 2);
      ctx.fill();

      // Uncle-Sam top hat.
      const hatW = headR * 2.2;
      const hatH = headR * 1.8;
      const brimY = headY - headR + 1;
      ctx.fillStyle = "#20204a";
      ctx.fillRect(x - hatW / 2, brimY - 2, hatW, 3); // brim
      ctx.fillStyle = "#1a1a3a";
      ctx.fillRect(x - hatW / 2 + 2, brimY - hatH, hatW - 4, hatH); // crown
      // Hat band: red/white/blue.
      ctx.fillStyle = "#ff3b47";
      ctx.fillRect(x - hatW / 2 + 2, brimY - 5, hatW - 4, 3);
      ctx.fillStyle = "#f6f8ff";
      ctx.fillRect(x - hatW / 2 + 2, brimY - 8, hatW - 4, 3);
      ctx.fillStyle = "#4d7bff";
      ctx.fillRect(x - hatW / 2 + 2, brimY - 11, hatW - 4, 3);

      void face;
    }
  }

  window.Scene = new Scene();
})();
