/**
 * C-BOT CANVAS RENDERER (js/renderer.js)
 * Renders high-DPI grid, coordinate axes, wall segments, goal flag,
 * stacked beeper diamonds with count badges, directional robot sprite, and crash bursts.
 */

window.CBotRenderer = (function () {
  'use strict';

  function CBotRenderer(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.level = null;
    this.robot = { x: 0, y: 0, dir: 0, beepersCarried: 0, crashed: false };
    this.beepers = {};
    this.trail = [];
  }

  CBotRenderer.prototype.setLevel = function (level) {
    this.level = level;
    this.reset();
  };

  CBotRenderer.prototype.reset = function () {
    if (!this.level) return;
    this.robot = {
      x: this.level.start.x,
      y: this.level.start.y,
      dir: this.level.start.dir,
      beepersCarried: this.level.start.beepers || 0,
      crashed: false
    };
    this.beepers = Object.assign({}, this.level.beepers || {});
    this.trail = [{ x: this.robot.x, y: this.robot.y }];
    this.draw();
  };

  CBotRenderer.prototype.applyEvent = function (ev) {
    if (!ev) return;
    if (ev.type === 'MOVE') {
      this.robot.x = ev.x;
      this.robot.y = ev.y;
      this.robot.dir = ev.dir;
      this.trail.push({ x: ev.x, y: ev.y });
    } else if (ev.type === 'TURN_LEFT') {
      this.robot.dir = ev.dir;
    } else if (ev.type === 'PICK_BEEPER') {
      const k = `${ev.x},${ev.y}`;
      if (ev.remainingOnTile > 0) this.beepers[k] = ev.remainingOnTile;
      else delete this.beepers[k];
      this.robot.beepersCarried = ev.beepersCarried;
    } else if (ev.type === 'PUT_BEEPER') {
      const k = `${ev.x},${ev.y}`;
      this.beepers[k] = ev.remainingOnTile;
      this.robot.beepersCarried = ev.beepersCarried;
    } else if (ev.type === 'CRASH') {
      this.robot.crashed = true;
    }
    this.draw();
  };

  CBotRenderer.prototype.draw = function () {
    if (!this.level || !this.canvas) return;

    const cols = this.level.cols;
    const rows = this.level.rows;
    const parent = this.canvas.parentElement;
    const availW = parent ? parent.clientWidth - 16 : 520;
    const maxDim = Math.max(300, Math.min(availW, 560));

    const padLeft = 32;
    const padBottom = 28;
    const padTop = 16;
    const padRight = 16;

    const cellSize = Math.floor(Math.min((maxDim - padLeft - padRight) / cols, (maxDim - padTop - padBottom) / rows));
    const gridW = cellSize * cols;
    const gridH = cellSize * rows;
    const canvasW = padLeft + gridW + padRight;
    const canvasH = padTop + gridH + padBottom;

    const dpr = Math.max(window.devicePixelRatio || 1, 2);
    this.canvas.width = canvasW * dpr;
    this.canvas.height = canvasH * dpr;
    this.canvas.style.width = `${canvasW}px`;
    this.canvas.style.height = `${canvasH}px`;

    const ctx = this.ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Helper: convert logical (x, y) bottom-left coords to top-left pixel box
    function cellOrigin(gx, gy) {
      return {
        px: padLeft + gx * cellSize,
        py: padTop + (rows - 1 - gy) * cellSize
      };
    }

    // 1. Background
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, canvasW, canvasH);

    // Grid board surface
    ctx.fillStyle = '#162033';
    ctx.fillRect(padLeft, padTop, gridW, gridH);

    // 2. Trail breadcrumb dots
    ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
    this.trail.forEach(pt => {
      const o = cellOrigin(pt.x, pt.y);
      ctx.beginPath();
      ctx.arc(o.px + cellSize / 2, o.py + cellSize / 2, Math.max(3, cellSize * 0.12), 0, Math.PI * 2);
      ctx.fill();
    });

    // 3. Grid lines
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.18)';
    ctx.lineWidth = 1;
    for (let c = 0; c <= cols; c++) {
      const x = padLeft + c * cellSize + 0.5;
      ctx.beginPath();
      ctx.moveTo(x, padTop);
      ctx.lineTo(x, padTop + gridH);
      ctx.stroke();
    }
    for (let r = 0; r <= rows; r++) {
      const y = padTop + r * cellSize + 0.5;
      ctx.beginPath();
      ctx.moveTo(padLeft, y);
      ctx.lineTo(padLeft + gridW, y);
      ctx.stroke();
    }

    // 4. Coordinate axis labels (x, y)
    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 11px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let c = 0; c < cols; c++) {
      ctx.fillText(String(c), padLeft + c * cellSize + cellSize / 2, padTop + gridH + 14);
    }
    for (let r = 0; r < rows; r++) {
      const o = cellOrigin(0, r);
      ctx.fillText(String(r), padLeft - 16, o.py + cellSize / 2);
    }

    // 5. Goal Flag Tile
    const go = cellOrigin(this.level.goal.x, this.level.goal.y);
    ctx.fillStyle = 'rgba(16, 185, 129, 0.22)';
    ctx.fillRect(go.px + 3, go.py + 3, cellSize - 6, cellSize - 6);
    ctx.strokeStyle = '#10b981';
    ctx.lineWidth = 2;
    ctx.strokeRect(go.px + 3, go.py + 3, cellSize - 6, cellSize - 6);

    // Flag icon
    const fx = go.px + cellSize * 0.34;
    const fyTop = go.py + cellSize * 0.22;
    const fyBot = go.py + cellSize * 0.78;
    ctx.strokeStyle = '#a7f3d0';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(fx, fyBot);
    ctx.lineTo(fx, fyTop);
    ctx.stroke();

    ctx.fillStyle = '#10b981';
    ctx.beginPath();
    ctx.moveTo(fx, fyTop);
    ctx.lineTo(fx + cellSize * 0.36, fyTop + cellSize * 0.16);
    ctx.lineTo(fx, fyTop + cellSize * 0.32);
    ctx.closePath();
    ctx.fill();

    // 6. Beepers (gold diamonds + count badge)
    Object.keys(this.beepers).forEach(k => {
      const cnt = this.beepers[k];
      if (!cnt || cnt <= 0) return;
      const parts = k.split(',');
      const bx = Number(parts[0]);
      const by = Number(parts[1]);
      const bo = cellOrigin(bx, by);
      const cx = bo.px + cellSize / 2;
      const cy = bo.py + cellSize / 2;
      const rad = cellSize * 0.28;

      ctx.fillStyle = '#f59e0b';
      ctx.strokeStyle = '#fde68a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy - rad);
      ctx.lineTo(cx + rad, cy);
      ctx.lineTo(cx, cy + rad);
      ctx.lineTo(cx - rad, cy);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      if (cnt > 1) {
        ctx.fillStyle = '#0f172a';
        ctx.font = '800 11px "JetBrains Mono", monospace';
        ctx.fillText(String(cnt), cx, cy + 0.5);
      }
    });

    // 7. Distinct Outer Border & Internal Wall Segments
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.strokeRect(padLeft, padTop, gridW, gridH);

    ctx.strokeStyle = '#f97316';
    ctx.lineWidth = 5;
    (this.level.vWalls || []).forEach(w => {
      const [wx, wy] = w.split(',').map(Number);
      const o = cellOrigin(wx, wy);
      const lineX = o.px + cellSize;
      ctx.beginPath();
      ctx.moveTo(lineX, o.py + 2);
      ctx.lineTo(lineX, o.py + cellSize - 2);
      ctx.stroke();
    });

    (this.level.hWalls || []).forEach(w => {
      const [wx, wy] = w.split(',').map(Number);
      const o = cellOrigin(wx, wy);
      const lineY = o.py;
      ctx.beginPath();
      ctx.moveTo(o.px + 2, lineY);
      ctx.lineTo(o.px + cellSize - 2, lineY);
      ctx.stroke();
    });

    // 8. Directional Robot Sprite
    const ro = cellOrigin(this.robot.x, this.robot.y);
    const rcx = ro.px + cellSize / 2;
    const rcy = ro.py + cellSize / 2;
    const radius = cellSize * 0.34;
    // Canvas angles: 0=East(0), 1=North(-PI/2), 2=West(PI), 3=South(PI/2)
    const angleMap = [0, -Math.PI / 2, Math.PI, Math.PI / 2];
    const angle = angleMap[this.robot.dir] || 0;

    ctx.save();
    ctx.translate(rcx, rcy);
    ctx.rotate(angle);

    // Glow
    ctx.shadowColor = this.robot.crashed ? 'rgba(239, 68, 68, 0.8)' : 'rgba(56, 189, 248, 0.55)';
    ctx.shadowBlur = 12;

    // Robot Chassis (rounded triangle-pointer / bot body)
    ctx.fillStyle = this.robot.crashed ? '#ef4444' : '#38bdf8';
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(radius, 0);
    ctx.lineTo(-radius * 0.78, -radius * 0.82);
    ctx.lineTo(-radius * 0.42, 0);
    ctx.lineTo(-radius * 0.78, radius * 0.82);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Directional Visor Eye
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(radius * 0.25, 0, Math.max(2.5, radius * 0.2), 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    // Crash Indicator Ring
    if (this.robot.crashed) {
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(rcx, rcy, radius * 1.28, 0, Math.PI * 2);
      ctx.stroke();
    }
  };

  return CBotRenderer;
})();
