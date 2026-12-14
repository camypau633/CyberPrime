(() => {
  'use strict';

  const COLORS = ['#00f3ff', '#ff0055', '#fcee0a', '#b829ea', '#00ff9d'];
  const BLOCK_HEIGHT = 22;
  const PERFECT_TOLERANCE = 7;
  const GRAVITY = 1250;
  const $ = (selector, root = document) => root.querySelector(selector);

  class NeonStack {
    constructor() {
      this.canvas = $('#game-canvas');
      this.ctx = this.canvas.getContext('2d');
      this.frame = $('.game-frame');
      this.overlay = $('#game-overlay');
      this.resultOverlay = $('#game-result');
      this.hud = $('#stack-hud');
      this.onGameOver = () => 0;
      this.running = false;
      this.raf = 0;
      this.lastTime = 0;
      this.width = 0;
      this.height = 0;
      this.dpr = 1;
      this.blocks = [];
      this.debris = [];
      this.particles = [];
      this.score = 0;
      this.combo = 0;
      this.current = null;
      this.cameraY = 0;
      this.cameraTarget = 0;
      this.shake = 0;
      this.shakeTime = 0;
      this.roundPaid = false;
      this.bind();
      this.resize();
      window.addEventListener('resize', () => this.resize());
      if (window.ResizeObserver) {
        this.observer = new ResizeObserver(() => this.resize());
        this.observer.observe(this.frame);
      }
      this.draw();
    }

    bind() {
      $('#start-game').addEventListener('click', () => this.start());
      $('#play-again').addEventListener('click', () => this.start());
      $('#exchange-prizes').addEventListener('click', () => {
        if (window.CyberPrimeApp) window.CyberPrimeApp.navigate('terminal');
      });
      this.frame.addEventListener('pointerdown', event => {
        if (!this.running || event.target.closest('button')) return;
        event.preventDefault();
        this.placeBlock();
      });
      this.frame.addEventListener('contextmenu', event => event.preventDefault());
    }

    resize() {
      const rect = this.frame.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const oldWidth = this.width;
      this.width = rect.width;
      this.height = rect.height;
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.canvas.width = Math.round(this.width * this.dpr);
      this.canvas.height = Math.round(this.height * this.dpr);
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      if (oldWidth && this.blocks.length) {
        const scale = this.width / oldWidth;
        this.blocks.forEach(block => { block.x *= scale; block.w *= scale; });
        if (this.current) { this.current.x *= scale; this.current.w *= scale; }
      }
      if (!this.running) this.draw();
    }

    start() {
      if (!this.width || !this.height) this.resize();
      this.stopLoop();
      this.score = 0;
      this.combo = 0;
      this.debris = [];
      this.particles = [];
      this.shake = 0;
      this.shakeTime = 0;
      this.roundPaid = false;
      const baseWidth = Math.min(this.width * 0.62, 270);
      const baseX = (this.width - baseWidth) / 2;
      const baseY = this.height - 48;
      this.blocks = [{ x: baseX, y: baseY, w: baseWidth, h: BLOCK_HEIGHT, color: COLORS[0] }];
      this.cameraY = 0;
      this.cameraTarget = 0;
      this.current = this.makeMovingBlock();
      this.running = true;
      this.overlay.classList.add('hidden');
      this.resultOverlay.classList.add('hidden');
      this.hud.classList.remove('hidden');
      this.updateHud();
      this.lastTime = performance.now();
      this.raf = requestAnimationFrame(time => this.loop(time));
      this.vibrate(12);
    }

    makeMovingBlock() {
      const previous = this.blocks[this.blocks.length - 1];
      const speed = Math.min(115 + this.score * 13, 420);
      return {
        x: 0,
        y: previous.y - BLOCK_HEIGHT,
        w: previous.w,
        h: BLOCK_HEIGHT,
        color: COLORS[(this.blocks.length) % COLORS.length],
        vx: speed * (this.score % 2 ? -1 : 1)
      };
    }

    loop(time) {
      if (!this.running) return;
      const dt = Math.min((time - this.lastTime) / 1000 || 0, 0.032);
      this.lastTime = time;
      this.update(dt);
      this.draw();
      this.raf = requestAnimationFrame(next => this.loop(next));
    }

    update(dt) {
      if (this.current) {
        this.current.x += this.current.vx * dt;
        if (this.current.x <= 0) { this.current.x = 0; this.current.vx = Math.abs(this.current.vx); }
        if (this.current.x + this.current.w >= this.width) {
          this.current.x = this.width - this.current.w;
          this.current.vx = -Math.abs(this.current.vx);
        }
      }
      this.cameraY += (this.cameraTarget - this.cameraY) * Math.min(1, dt * 4.5);
      this.debris = this.debris.filter(piece => {
        piece.vy += GRAVITY * dt;
        piece.x += piece.vx * dt;
        piece.y += piece.vy * dt;
        piece.rotation += piece.spin * dt;
        piece.life -= dt;
        return piece.life > 0 && piece.y + piece.h + this.cameraY < this.height + 100;
      });
      this.particles = this.particles.filter(particle => {
        particle.vx *= Math.pow(0.985, dt * 60);
        particle.vy += GRAVITY * 0.42 * dt;
        particle.x += particle.vx * dt;
        particle.y += particle.vy * dt;
        particle.life -= dt;
        return particle.life > 0;
      });
      if (this.shakeTime > 0) {
        this.shakeTime -= dt;
        this.shake *= Math.pow(0.04, dt);
        if (this.shakeTime <= 0) this.shake = 0;
      }
    }

    placeBlock() {
      if (!this.running || !this.current) return;
      const moving = this.current;
      const previous = this.blocks[this.blocks.length - 1];
      const left = Math.max(moving.x, previous.x);
      const right = Math.min(moving.x + moving.w, previous.x + previous.w);
      const overlap = right - left;
      if (overlap <= 0) {
        this.combo = 0;
        this.finishRound();
        return;
      }

      const offset = Math.abs((moving.x + moving.w / 2) - (previous.x + previous.w / 2));
      const perfect = offset <= PERFECT_TOLERANCE;
      let block;
      if (perfect) {
        block = { x: previous.x, y: moving.y, w: previous.w, h: BLOCK_HEIGHT, color: moving.color };
        this.combo += 1;
        if (this.combo >= 3) {
          block.w = Math.min(previous.w + 2.5, this.width * 0.82);
          block.x = Math.max(0, Math.min(this.width - block.w, previous.x - 1.25));
        }
        this.burst((moving.x + moving.w / 2), moving.y + BLOCK_HEIGHT / 2, moving.color, true);
        this.shake = 4 + Math.min(this.combo, 8);
        this.shakeTime = 0.16;
        this.vibrate(this.combo >= 3 ? [18, 35, 25] : 18);
      } else {
        block = { x: left, y: moving.y, w: overlap, h: BLOCK_HEIGHT, color: moving.color };
        if (moving.x < previous.x) {
          this.addDebris(moving.x, moving.y, previous.x - moving.x, moving.h, moving.color, -90);
        }
        if (moving.x + moving.w > previous.x + previous.w) {
          this.addDebris(previous.x + previous.w, moving.y, moving.x + moving.w - (previous.x + previous.w), moving.h, moving.color, 90);
        }
        this.combo = 0;
        this.burst(left + overlap / 2, moving.y + BLOCK_HEIGHT / 2, moving.color, false);
        this.vibrate(10);
      }

      this.blocks.push(block);
      this.score += 1;
      this.current = this.makeMovingBlock();
      this.cameraTarget = Math.max(0, (this.height * 0.36) - (block.y + this.cameraY));
      this.updateHud(perfect);
    }

    addDebris(x, y, w, h, color, direction) {
      if (w <= 0) return;
      this.debris.push({
        x, y, w, h, color, vx: direction * (0.7 + Math.random() * 1.3),
        vy: -30 - Math.random() * 65, spin: (Math.random() - 0.5) * 7,
        rotation: 0, life: 2.2
      });
    }

    burst(x, y, color, perfect) {
      const count = perfect ? 34 : 17;
      for (let i = 0; i < count; i += 1) {
        const angle = Math.random() * Math.PI * 2;
        const speed = (perfect ? 85 : 55) + Math.random() * (perfect ? 220 : 130);
        this.particles.push({
          x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
          size: 1.5 + Math.random() * (perfect ? 3.5 : 2.5),
          color: i % 4 === 0 ? '#ffffff' : color,
          life: 0.35 + Math.random() * 0.55, maxLife: 0.9
        });
      }
    }

    updateHud(perfect) {
      $('#stack-score').textContent = String(this.score);
      const combo = $('#stack-combo');
      if (perfect && this.combo >= 2) {
        combo.textContent = 'COMBO x' + this.combo;
        combo.classList.remove('combo-pop');
        void combo.offsetWidth;
        combo.classList.add('combo-pop');
        combo.classList.remove('hidden');
      } else if (!perfect || this.combo < 2) {
        combo.classList.add('hidden');
      }
    }

    finishRound() {
      if (!this.running) return;
      this.running = false;
      this.current = null;
      this.shake = 11;
      this.shakeTime = 0.35;
      this.vibrate([45, 35, 70]);
      this.stopLoop();
      this.hud.classList.add('hidden');
      const payout = Math.max(10, this.score * 10);
      if (!this.roundPaid) {
        this.roundPaid = true;
        const actual = this.onGameOver(this.score, payout);
        $('#round-score').textContent = String(this.score);
        $('#round-reward').textContent = '+' + String(actual) + ' CR';
        $('#game-result').classList.remove('hidden');
      }
      this.draw();
    }

    draw() {
      if (!this.ctx || !this.width || !this.height) return;
      const ctx = this.ctx;
      ctx.clearRect(0, 0, this.width, this.height);
      const gradient = ctx.createLinearGradient(0, 0, 0, this.height);
      gradient.addColorStop(0, '#080d18');
      gradient.addColorStop(1, '#080810');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, this.width, this.height);
      this.drawGrid(ctx);

      const shakeX = this.shakeTime > 0 ? (Math.random() - 0.5) * this.shake : 0;
      const shakeY = this.shakeTime > 0 ? (Math.random() - 0.5) * this.shake : 0;
      ctx.save();
      ctx.translate(shakeX, this.cameraY + shakeY);
      this.blocks.forEach(block => this.drawBlock(ctx, block));
      if (this.current) this.drawBlock(ctx, this.current);
      this.debris.forEach(piece => this.drawDebris(ctx, piece));
      this.particles.forEach(particle => this.drawParticle(ctx, particle));
      ctx.restore();
    }

    drawGrid(ctx) {
      const horizon = this.height * 0.57;
      ctx.save();
      ctx.strokeStyle = 'rgba(0,243,255,.075)';
      ctx.lineWidth = 1;
      for (let x = 0; x <= this.width; x += 32) {
        ctx.beginPath(); ctx.moveTo(x, horizon); ctx.lineTo(this.width / 2 + (x - this.width / 2) * 2.3, this.height); ctx.stroke();
      }
      const offset = (performance.now() * 0.025) % 28;
      for (let y = horizon + offset; y < this.height; y += 28) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(this.width, y); ctx.stroke();
      }
      ctx.restore();
    }

    drawBlock(ctx, block) {
      const { x, y, w, h, color } = block;
      ctx.save();
      ctx.shadowColor = color;
      ctx.shadowBlur = 18;
      ctx.fillStyle = color;
      ctx.fillRect(x, y, w, h);
      ctx.shadowBlur = 0;
      const shine = ctx.createLinearGradient(x, y, x, y + h);
      shine.addColorStop(0, 'rgba(255,255,255,.78)');
      shine.addColorStop(0.22, 'rgba(255,255,255,.22)');
      shine.addColorStop(1, 'rgba(0,0,0,.32)');
      ctx.fillStyle = shine;
      ctx.fillRect(x + 1, y + 1, Math.max(0, w - 2), h - 2);
      ctx.fillStyle = 'rgba(255,255,255,.42)';
      ctx.fillRect(x + 2, y + 2, Math.max(0, w - 4), 1);
      ctx.restore();
    }

    drawDebris(ctx, piece) {
      ctx.save();
      ctx.translate(piece.x + piece.w / 2, piece.y + piece.h / 2);
      ctx.rotate(piece.rotation);
      ctx.globalAlpha = Math.max(0, Math.min(1, piece.life / 0.45));
      this.drawBlock(ctx, { x: -piece.w / 2, y: -piece.h / 2, w: piece.w, h: piece.h, color: piece.color });
      ctx.restore();
    }

    drawParticle(ctx, particle) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, particle.life / particle.maxLife);
      ctx.fillStyle = particle.color;
      ctx.shadowColor = particle.color;
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    vibrate(pattern) {
      if (navigator.vibrate) navigator.vibrate(pattern);
    }

    stopLoop() {
      if (this.raf) cancelAnimationFrame(this.raf);
      this.raf = 0;
    }
  }

  window.CyberPrimeGame = new NeonStack();
})();
