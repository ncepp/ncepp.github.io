(() => {
  'use strict';

  const MAIN_STORE = 'pixelrush-v3';
  const ARCADE_STORE = 'pixelrush-arcade-v1';

  const PENTATONIC = [
    261.63, 293.66, 329.63, 392.00, 440.00,
    523.25, 587.33, 659.25, 783.99, 880.00,
    1046.50, 1174.66, 1318.51
  ];

  const ACCENTS = ['#b9ed65', '#8eb8ff', '#b7a0f4', '#ff8c83', '#ffd06e', '#69d9c8'];

  const safeInt = value => {
    const num = Number(value);
    return Number.isFinite(num) ? Math.max(0, Math.floor(num)) : 0;
  };

  function getToday() {
    const d = new Date();
    return [
      d.getFullYear(),
      String(d.getMonth() + 1).padStart(2, '0'),
      String(d.getDate()).padStart(2, '0')
    ].join('-');
  }

  function loadMainState() {
    const today = getToday();
    const fallback = {
      best: 0,
      bestScores: { classic: 0, rush: 0, endless: 0 },
      stats: { games: 0, total: 0, perfects: 0, badges: {} },
      dailyDate: today,
      dailyDone: false,
      soundOn: true,
      theme: 'light',
      bestStreak: 0
    };
    try {
      const saved = JSON.parse(localStorage.getItem(MAIN_STORE) || '{}');
      const rawScores = saved && saved.bestScores && typeof saved.bestScores === 'object' ? saved.bestScores : {};
      const bestScores = {
        classic: safeInt(rawScores.classic),
        rush: safeInt(rawScores.rush),
        endless: safeInt(rawScores.endless)
      };
      if (!saved.bestScores) bestScores.classic = safeInt(saved.best);
      const rawStats = saved && saved.stats && typeof saved.stats === 'object' ? saved.stats : {};
      const rawBadges = rawStats.badges && typeof rawStats.badges === 'object' ? rawStats.badges : {};
      const badges = {};
      Object.keys(rawBadges).forEach(id => {
        if (/^[a-z0-9_-]+$/i.test(id)) badges[id] = safeInt(rawBadges[id]);
      });
      return {
        best: bestScores.classic,
        bestScores,
        stats: {
          games: safeInt(rawStats.games),
          total: safeInt(rawStats.total),
          perfects: safeInt(rawStats.perfects),
          badges
        },
        dailyDate: today,
        dailyDone: saved.dailyDate === today && !!saved.dailyDone,
        soundOn: saved.soundOn !== false,
        theme: saved.theme === 'dark' ? 'dark' : 'light',
        bestStreak: safeInt(saved.bestStreak)
      };
    } catch {
      return fallback;
    }
  }

  function saveMainState(data) {
    try {
      localStorage.setItem(MAIN_STORE, JSON.stringify(data));
    } catch {}
  }

  function loadArcadeState() {
    try {
      const raw = JSON.parse(localStorage.getItem(ARCADE_STORE) || '{}');
      const records = raw && raw.records && typeof raw.records === 'object' ? raw.records : {};
      const clean = {};
      Object.keys(records).forEach(key => {
        const val = Number(records[key]);
        if (Number.isFinite(val) && val >= 0) clean[key] = Math.floor(val);
      });
      return { version: 1, records: clean };
    } catch {
      return { version: 1, records: {} };
    }
  }

  function saveArcadeState(data) {
    try {
      localStorage.setItem(ARCADE_STORE, JSON.stringify(data));
    } catch {}
  }

  const mainData = loadMainState();
  const arcadeData = loadArcadeState();

  function isDark() {
    return document.body.dataset.theme === 'dark';
  }

  function getPalette() {
    if (isDark()) {
      return {
        bg: '#131926',
        surface: '#1b2233',
        track: '#1c2538',
        grid: 'rgba(255,255,255,0.055)',
        ink: '#f2f4fc',
        muted: '#99a4be',
        line: '#323c54',
        lime: '#b9ed65',
        limeDark: '#7eb235',
        blue: '#8eb8ff',
        blueDark: '#5d84c9',
        purple: '#b7a0f4',
        purpleDark: '#7a63be',
        pink: '#ff8c83',
        pinkDark: '#d65d5c',
        gold: '#ffd06e',
        goldDark: '#c48d2b',
        mint: '#69d9c8',
        mintDark: '#3ba293'
      };
    }
    return {
      bg: '#fff9ef',
      surface: '#fffefa',
      track: '#f5ede0',
      grid: 'rgba(37,43,69,0.055)',
      ink: '#252b45',
      muted: '#777b91',
      line: '#eadfce',
      lime: '#b9ed65',
      limeDark: '#7ba934',
      blue: '#8eb8ff',
      blueDark: '#5b81c7',
      purple: '#b7a0f4',
      purpleDark: '#7b61c2',
      pink: '#ff8c83',
      pinkDark: '#d45f59',
      gold: '#ffd06e',
      goldDark: '#c28b29',
      mint: '#69d9c8',
      mintDark: '#399e90'
    };
  }

  function formatNumber(n) {
    return Math.floor(Number(n) || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  }

  // ── Shared Web Audio Synthesizer (zero drift, single context) ──
  let ctx = null;
  let masterGain = null;
  let musicLoopId = 0;
  let musicPlaying = false;
  let musicTempo = 1;
  let musicStep = 0;
  let nextNoteTime = 0;
  const bassNotes = [130.81, 146.83, 164.81, 130.81, 110.00, 130.81, 146.83, 123.47];
  const leadNotes = [523.25, 659.25, 783.99, 659.25, 587.33, 698.46, 880.00, 783.99];

  function ensureAudio() {
    if (!mainData.soundOn) return null;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      if (!ctx) {
        ctx = new AC();
        masterGain = ctx.createGain();
        masterGain.gain.value = 0.85;
        masterGain.connect(ctx.destination);
      }
      if (ctx.state === 'suspended') ctx.resume();
      return ctx;
    } catch {
      return null;
    }
  }

  function tone(freq, duration = 0.08, type = 'triangle', volume = 0.04, slideTo = null, delay = 0) {
    const ac = ensureAudio();
    if (!ac || !masterGain) return;
    try {
      const now = ac.currentTime + delay;
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(40, freq), now);
      if (slideTo !== null) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), now + duration);
      }
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, volume), now + Math.min(0.014, duration * 0.25));
      g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(g);
      g.connect(masterGain);
      osc.start(now);
      osc.stop(now + duration + 0.025);
    } catch {}
  }

  function chord(freqs, duration = 0.24, volume = 0.032, stagger = 0.028, type = 'triangle') {
    freqs.forEach((f, i) => tone(f, duration, type, volume, null, i * stagger));
  }

  function sfxClick() {
    tone(620, 0.04, 'triangle', 0.022, 740);
  }

  function sfxHit(combo = 1, bonus = 0) {
    const idx = Math.min(PENTATONIC.length - 1, Math.max(0, (combo - 1) % 10 + bonus));
    tone(PENTATONIC[idx], 0.095, 'triangle', 0.048, PENTATONIC[idx] * 1.015);
  }

  function sfxPerfect(combo = 1) {
    const base = PENTATONIC[Math.min(PENTATONIC.length - 3, Math.max(2, (combo % 7) + 2))];
    chord([base, base * 1.25, base * 1.5], 0.22, 0.042, 0.022, 'triangle');
  }

  function sfxFever() {
    chord([523.25, 659.25, 783.99, 1046.50, 1318.51], 0.34, 0.04, 0.035, 'triangle');
  }

  function sfxMiss() {
    tone(190, 0.19, 'sawtooth', 0.042, 92);
    tone(120, 0.22, 'triangle', 0.035, 68, 0.02);
  }

  function sfxRecord() {
    chord([523.25, 659.25, 783.99, 1046.5], 0.38, 0.045, 0.055, 'triangle');
  }

  function sfxSlice(combo = 0) {
    const idx = Math.min(PENTATONIC.length - 1, 3 + (combo % 9));
    tone(PENTATONIC[idx], 0.09, 'sine', 0.045, PENTATONIC[idx] * 1.06);
  }

  function scheduleMusicBeat(time, step) {
    if (!ctx || !masterGain || !mainData.soundOn) return;
    const beatDur = 0.24 / musicTempo;
    const note = leadNotes[step % leadNotes.length];
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(note * (musicTempo > 1.12 ? 1.122 : 1), time);
    g.gain.setValueAtTime(0.0001, time);
    g.gain.exponentialRampToValueAtTime(0.011, time + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, time + beatDur * 0.9);
    osc.connect(g);
    g.connect(masterGain);
    osc.start(time);
    osc.stop(time + beatDur + 0.01);

    if (step % 2 === 0) {
      const bOsc = ctx.createOscillator();
      const bGain = ctx.createGain();
      bOsc.type = 'sine';
      bOsc.frequency.setValueAtTime(bassNotes[(step >> 1) % bassNotes.length], time);
      bGain.gain.setValueAtTime(0.0001, time);
      bGain.gain.exponentialRampToValueAtTime(0.011, time + 0.015);
      bGain.gain.exponentialRampToValueAtTime(0.0001, time + beatDur * 1.8);
      bOsc.connect(bGain);
      bGain.connect(masterGain);
      bOsc.start(time);
      bOsc.stop(time + beatDur * 1.85);
    }
  }

  function musicTick() {
    if (!musicPlaying || !ctx || !mainData.soundOn) {
      stopMusic();
      return;
    }
    const lookahead = 0.14;
    const beatSec = 0.26 / musicTempo;
    while (nextNoteTime < ctx.currentTime + lookahead) {
      scheduleMusicBeat(nextNoteTime, musicStep++);
      nextNoteTime += beatSec;
    }
  }

  function startMusic(tempo = 1) {
    musicTempo = Math.max(0.85, Math.min(1.4, tempo));
    if (!mainData.soundOn) return;
    const ac = ensureAudio();
    if (!ac) return;
    if (musicPlaying) return;
    musicPlaying = true;
    musicStep = 0;
    nextNoteTime = ac.currentTime + 0.05;
    musicLoopId = window.setInterval(musicTick, 45);
  }

  function setMusicTempo(tempo) {
    musicTempo = Math.max(0.85, Math.min(1.45, tempo));
  }

  function stopMusic() {
    musicPlaying = false;
    if (musicLoopId) {
      clearInterval(musicLoopId);
      musicLoopId = 0;
    }
  }

  // ── Haptics & Toast ──
  function vibrate(pattern = 10) {
    try {
      if (navigator.vibrate) navigator.vibrate(pattern);
    } catch {}
  }

  let toastTimer = 0;
  function showToast(message, variant = 'default') {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = message;
    el.dataset.variant = variant;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      el.classList.remove('show');
    }, 2200);
  }

  // ── DPR-Aware Canvas Setup ──
  function setupCanvas(canvas, logicalW, logicalH, maxDpr = 2) {
    const dpr = Math.min(maxDpr, window.devicePixelRatio || 1);
    const targetW = Math.round(logicalW * dpr);
    const targetH = Math.round(logicalH * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    const c = canvas.getContext('2d', { alpha: false });
    if (c) c.setTransform(dpr, 0, 0, dpr, 0, 0);
    return c;
  }

  function roundRect(c, x, y, w, h, r, mode = 'path') {
    const radius = Math.max(0, Math.min(r, w / 2, h / 2));
    c.beginPath();
    c.moveTo(x + radius, y);
    c.arcTo(x + w, y, x + w, y + h, radius);
    c.arcTo(x + w, y + h, x, y + h, radius);
    c.arcTo(x, y + h, x, y, radius);
    c.arcTo(x, y, x + w, y, radius);
    c.closePath();
    if (mode === 'fill') c.fill();
    else if (mode === 'stroke') c.stroke();
  }

  // ── Reusable Canvas FX Pool (particles + rings + floating text) ──
  function createFX(maxParticles = 96) {
    const particles = [];
    const rings = [];
    const texts = [];

    return {
      burst(x, y, count = 18, color = '#b9ed65', opts = {}) {
        const speedMin = opts.speedMin ?? 1.8;
        const speedMax = opts.speedMax ?? 6.2;
        const gravity = opts.gravity ?? 0.14;
        const palette = opts.palette || [color, '#ff8c83', '#b7a0f4', '#8eb8ff', '#ffd06e', '#ffffff'];
        for (let i = 0; i < count; i++) {
          const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.55;
          const speed = speedMin + Math.random() * (speedMax - speedMin);
          particles.push({
            x,
            y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed - (opts.lift ?? 1.5),
            life: 1,
            decay: 0.0014 + Math.random() * 0.0009,
            size: (opts.sizeMin ?? 2.4) + Math.random() * (opts.sizeVar ?? 4.2),
            color: i % 3 === 0 ? color : palette[Math.floor(Math.random() * palette.length)],
            gravity,
            square: Math.random() > 0.45,
            rot: Math.random() * Math.PI,
            spin: (Math.random() - 0.5) * 0.25
          });
        }
        if (particles.length > maxParticles) {
          particles.splice(0, particles.length - maxParticles);
        }
      },
      ring(x, y, maxR = 64, color = '#b7a0f4', lineWidth = 4) {
        rings.push({ x, y, r: 8, maxR, color, lineWidth, life: 1 });
        if (rings.length > 8) rings.shift();
      },
      text(x, y, label, color = '#252b45', size = 18) {
        texts.push({ x, y, vy: -0.055, label, color, size, life: 1 });
        if (texts.length > 10) texts.shift();
      },
      update(dt) {
        const step = Math.min(2.2, dt / 16.667);
        const drag = Math.pow(0.96, step);
        for (let i = particles.length - 1; i >= 0; i--) {
          const p = particles[i];
          p.x += p.vx * step;
          p.y += p.vy * step;
          p.vx *= drag;
          p.vy = p.vy * drag + p.gravity * step;
          p.rot += p.spin * step;
          p.life -= dt * p.decay;
          if (p.life <= 0) particles.splice(i, 1);
        }
        for (let i = rings.length - 1; i >= 0; i--) {
          const r = rings[i];
          r.life -= dt * 0.0028;
          r.r = r.maxR * (1 - Math.pow(Math.max(0, r.life), 2.4));
          if (r.life <= 0) rings.splice(i, 1);
        }
        for (let i = texts.length - 1; i >= 0; i--) {
          const t = texts[i];
          t.y += t.vy * dt;
          t.vy *= Math.pow(0.94, step);
          t.life -= dt * 0.00145;
          if (t.life <= 0) texts.splice(i, 1);
        }
      },
      draw(c) {
        for (let i = 0; i < rings.length; i++) {
          const r = rings[i];
          c.save();
          c.globalAlpha = Math.max(0, r.life * 0.85);
          c.strokeStyle = r.color;
          c.lineWidth = Math.max(1, r.lineWidth * r.life);
          c.beginPath();
          c.arc(r.x, r.y, Math.max(1, r.r), 0, Math.PI * 2);
          c.stroke();
          c.restore();
        }
        for (let i = 0; i < particles.length; i++) {
          const p = particles[i];
          const s = Math.max(0.6, p.size * p.life);
          c.save();
          c.globalAlpha = Math.max(0, p.life);
          c.translate(p.x, p.y);
          c.fillStyle = p.color;
          if (p.square) {
            c.rotate(p.rot);
            c.fillRect(-s, -s, s * 2, s * 2);
          } else {
            c.beginPath();
            c.arc(0, 0, s, 0, Math.PI * 2);
            c.fill();
          }
          c.restore();
        }
        for (let i = 0; i < texts.length; i++) {
          const t = texts[i];
          const scale = t.life > 0.82 ? 0.8 + (1 - t.life) * 2.2 : 1;
          c.save();
          c.globalAlpha = Math.max(0, Math.min(1, t.life * 1.4));
          c.translate(t.x, t.y);
          c.scale(scale, scale);
          c.font = `900 ${t.size}px Manrope, system-ui, sans-serif`;
          c.textAlign = 'center';
          c.textBaseline = 'middle';
          c.lineWidth = 4;
          c.strokeStyle = isDark() ? 'rgba(17,21,34,0.85)' : 'rgba(255,254,250,0.92)';
          c.strokeText(t.label, 0, 0);
          c.fillStyle = t.color;
          c.fillText(t.label, 0, 0);
          c.restore();
        }
      },
      clear() {
        particles.length = 0;
        rings.length = 0;
        texts.length = 0;
      },
      hasActive() {
        return particles.length > 0 || rings.length > 0 || texts.length > 0;
      }
    };
  }

  // ── Fullscreen Celebratory Confetti Overlay (sleeps when idle!) ──
  const fxCanvas = document.createElement('canvas');
  fxCanvas.className = 'screen-fx';
  fxCanvas.setAttribute('aria-hidden', 'true');
  document.body.appendChild(fxCanvas);
  const fxCtx = fxCanvas.getContext('2d', { alpha: true });
  let fxW = window.innerWidth;
  let fxH = window.innerHeight;
  let fxRaf = 0;
  let fxLast = 0;
  const confetti = [];

  function resizeFx() {
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    fxW = window.innerWidth;
    fxH = window.innerHeight;
    fxCanvas.width = Math.round(fxW * dpr);
    fxCanvas.height = Math.round(fxH * dpr);
    if (fxCtx) fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resizeFx();
  window.addEventListener('resize', resizeFx, { passive: true });

  function tickConfetti(now) {
    if (!fxCtx || confetti.length === 0) {
      if (fxCtx) fxCtx.clearRect(0, 0, fxW, fxH);
      fxRaf = 0;
      return;
    }
    const dt = Math.min(40, Math.max(8, now - fxLast));
    fxLast = now;
    const step = dt / 16.667;
    fxCtx.clearRect(0, 0, fxW, fxH);
    for (let i = confetti.length - 1; i >= 0; i--) {
      const p = confetti[i];
      p.x += p.vx * step;
      p.y += p.vy * step;
      p.vx *= Math.pow(0.985, step);
      p.vy += 0.24 * step;
      p.rot += p.spin * step;
      p.life -= dt * 0.0008;
      if (p.life <= 0 || p.y > fxH + 24) {
        confetti.splice(i, 1);
        continue;
      }
      fxCtx.save();
      fxCtx.globalAlpha = Math.max(0, Math.min(1, p.life));
      fxCtx.translate(p.x, p.y);
      fxCtx.rotate(p.rot);
      fxCtx.fillStyle = p.color;
      fxCtx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      fxCtx.restore();
    }
    if (confetti.length > 0) {
      fxRaf = requestAnimationFrame(tickConfetti);
    } else {
      fxCtx.clearRect(0, 0, fxW, fxH);
      fxRaf = 0;
    }
  }

  function spawnConfetti(xRatio = 0.5, yRatio = 0.45, count = 24, primaryColor = null) {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ox = fxW * xRatio;
    const oy = fxH * yRatio;
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 3 + Math.random() * 7.5;
      confetti.push({
        x: ox,
        y: oy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 4.2,
        w: 5 + Math.random() * 5,
        h: 4 + Math.random() * 4,
        rot: Math.random() * Math.PI,
        spin: (Math.random() - 0.5) * 0.3,
        life: 1,
        color: primaryColor && i % 2 === 0 ? primaryColor : ACCENTS[i % ACCENTS.length]
      });
    }
    if (confetti.length > 110) confetti.splice(0, confetti.length - 110);
    if (!fxRaf) {
      fxLast = performance.now();
      fxRaf = requestAnimationFrame(tickConfetti);
    }
  }

  function celebrate(color = '#b9ed65') {
    spawnConfetti(0.18, 0.55, 22, color);
    spawnConfetti(0.82, 0.55, 22, color);
  }

  function clearConfetti() {
    confetti.length = 0;
    if (fxCtx) fxCtx.clearRect(0, 0, fxW, fxH);
    if (fxRaf) {
      cancelAnimationFrame(fxRaf);
      fxRaf = 0;
    }
  }

  // ── Non-blocking class pulse (zero forced layout reflow!) ──
  const pulseTimers = new WeakMap();
  function pulseClass(el, className, durationMs = 380) {
    if (!el) return;
    const key = el;
    const prev = pulseTimers.get(key);
    if (prev) clearTimeout(prev);
    el.classList.remove(className);
    requestAnimationFrame(() => {
      el.classList.add(className);
      const t = window.setTimeout(() => {
        el.classList.remove(className);
      }, durationMs);
      pulseTimers.set(key, t);
    });
  }

  // ── Animated Modal Open/Close ──
  function openModal(backdrop, focusTarget) {
    if (!backdrop) return;
    backdrop.hidden = false;
    backdrop.classList.remove('is-closing');
    requestAnimationFrame(() => {
      backdrop.classList.add('is-open');
      if (focusTarget) focusTarget.focus();
    });
  }

  function closeModal(backdrop, returnFocus) {
    if (!backdrop || backdrop.hidden) return;
    backdrop.classList.remove('is-open');
    backdrop.classList.add('is-closing');
    window.setTimeout(() => {
      backdrop.hidden = true;
      backdrop.classList.remove('is-closing');
      if (returnFocus && returnFocus.isConnected) returnFocus.focus();
    }, 210);
  }

  // Stop music automatically if tab becomes hidden
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopMusic();
  });

  window.PixelCore = {
    MAIN_STORE,
    ARCADE_STORE,
    PENTATONIC,
    ACCENTS,
    safeInt,
    getToday,
    formatNumber,
    mainData,
    arcadeData,
    saveMain: () => saveMainState(mainData),
    saveArcade: () => saveArcadeState(arcadeData),
    isDark,
    getPalette,
    setupCanvas,
    roundRect,
    createFX,
    confetti: spawnConfetti,
    celebrate,
    clearConfetti,
    pulseClass,
    openModal,
    closeModal,
    vibrate,
    showToast,
    audio: {
      unlock: ensureAudio,
      tone,
      chord,
      click: sfxClick,
      hit: sfxHit,
      perfect: sfxPerfect,
      fever: sfxFever,
      miss: sfxMiss,
      record: sfxRecord,
      slice: sfxSlice,
      startMusic,
      setMusicTempo,
      stopMusic
    }
  };
})();
