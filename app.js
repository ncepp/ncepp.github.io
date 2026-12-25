(() => {
  'use strict';

  const C = window.PixelCore;
  if (!C) return;

  const $ = id => document.getElementById(id);
  const canvas = $('arena');
  const arenaWrap = $('arena-wrap');
  const pixelCard = $('pixel-card');
  const scoreEl = $('score');
  const levelEl = $('level');
  const bestEl = $('best');
  const livesEl = $('lives');
  const hintEl = $('hint');
  const feedbackEl = $('feedback');
  const playBtn = $('play');
  const shareBtn = $('share');
  const sharePanel = $('share-panel');
  const modeLabelEl = $('mode-label');
  const comboEl = $('combo');
  const shieldBadgeEl = $('shield-badge');
  const bestComboEl = $('best-combo');
  const perfectEl = $('perfect-count');
  const feverFillEl = $('fever-fill');
  const feverLabelEl = $('fever-label');
  const recordGapEl = $('record-gap');
  const briefingEl = $('pixel-briefing');
  const briefingTitleEl = $('pixel-briefing-title');
  const briefingDescEl = $('pixel-briefing-description');
  const backHomeBtn = $('back-home');

  const W = 640;
  const H = 210;
  const PAD = 22;
  const ZONE_Y = 44;
  const ZONE_H = 116;
  const TRACK_Y = ZONE_Y + ZONE_H / 2;

  let ctx = C.setupCanvas(canvas, W, H);
  const fx = C.createFX(100);

  const modes = {
    classic: {
      name: 'CLASSIQUE',
      lives: 3,
      speed: 1,
      width: 1,
      scoreMul: 1,
      brief: '3 vies · zones mouvantes dès le niv. 6 · 5 parfaits = Bouclier.'
    },
    rush: {
      name: 'RUSH',
      lives: 1,
      speed: 1.5,
      width: 0.84,
      scoreMul: 1.5,
      brief: '1 vie · vitesse explosive · score ×1.5 dès le premier tap.'
    },
    endless: {
      name: 'ENDURANCE',
      lives: 5,
      speed: 0.82,
      width: 1.14,
      scoreMul: 1,
      brief: '5 vies · montée fluide · idéal pour enchaîner un Fever géant.'
    }
  };

  const comboColors = ['#b9ed65', '#8eb8ff', '#b7a0f4', '#ff8c83', '#ffd06e', '#69d9c8'];
  const mainData = C.mainData;

  let state = 'ready'; // 'ready' | 'running' | 'paused' | 'over'
  let mode = 'classic';
  let score = 0;
  let level = 1;
  let lives = 3;
  let combo = 0;
  let bestCombo = 0;
  let perfects = 0;
  let perfectStreak = 0;
  let hasShield = false;
  let fever = 0; // 0..100
  let feverActive = false;
  let feverTimer = 0;
  const FEVER_DURATION = 6500;
  let beatRecordThisRun = false;

  let pos = PAD;
  let dir = 1;
  let target = { x: 260, w: 112, baseX: 260, moveAmp: 0, moveSpeed: 0, phase: 0, hasStar: false };
  let trail = [];
  let missInfo = null; // { pos, x1, x2 }
  let hitFlash = 0;
  let hitStop = 0;
  let overAt = 0;
  let clock = 0;
  let lastFrame = 0;
  let raf = 0;
  let liveDots = [];
  let trophyFilter = 'ALL';

  function currentAccent() {
    if (feverActive) return C.getPalette().gold;
    if (combo >= 5) return comboColors[Math.floor(combo / 5) % comboColors.length];
    return C.getPalette().lime;
  }

  function buildLifeDots() {
    const count = modes[mode].lives;
    livesEl.replaceChildren();
    liveDots = [];
    for (let i = 0; i < count; i++) {
      const dot = document.createElement('i');
      livesEl.appendChild(dot);
      liveDots.push(dot);
    }
    syncLives();
  }

  function syncLives() {
    const total = liveDots.length;
    for (let i = 0; i < total; i++) {
      liveDots[i].classList.toggle('off', i >= lives);
    }
    livesEl.setAttribute('aria-label', `${lives} vie${lives > 1 ? 's' : ''} restante${lives > 1 ? 's' : ''}`);
    shieldBadgeEl.hidden = !hasShield;
  }

  function syncComboVisuals() {
    const mult = getMultiplier();
    comboEl.textContent = feverActive ? `FEVER ×${mult}` : `COMBO ×${combo || 1}`;
    const tier = Math.floor(combo / 5);
    if (tier >= 1) {
      document.body.dataset.comboTier = String(tier);
      document.documentElement.style.setProperty('--combo-color', currentAccent());
    } else {
      document.body.removeAttribute('data-combo-tier');
      document.documentElement.style.removeProperty('--combo-color');
    }
    if (feverActive) document.body.dataset.fever = 'true';
    else document.body.removeAttribute('data-fever');
  }

  function syncFeverBar() {
    const pct = feverActive ? (feverTimer / FEVER_DURATION) * 100 : fever;
    feverFillEl.style.width = `${Math.max(0, Math.min(100, pct)).toFixed(1)}%`;
    feverLabelEl.textContent = feverActive
      ? `🔥 ×2 ${(feverTimer / 1000).toFixed(1)}s`
      : `FEVER ${Math.round(fever)}%`;
  }

  function syncRecordGap() {
    const best = Number(mainData.bestScores[mode]) || 0;
    if (best <= 0) {
      recordGapEl.textContent = '';
      return;
    }
    if (score > best) {
      recordGapEl.textContent = '👑 RECORD';
    } else {
      recordGapEl.textContent = `-${C.formatNumber(best - score)} pts`;
    }
  }

  function getMultiplier() {
    const base = 1 + Math.floor(combo / 3) * 0.5;
    return Number((base * (feverActive ? 2 : 1) * modes[mode].scoreMul).toFixed(1));
  }

  function spawnZone() {
    const m = modes[mode];
    const baseWidth = Math.max(46, 114 - Math.pow(Math.max(0, level - 1), 1.08) * 3.8);
    const w = Math.max(32, baseWidth * m.width * (feverActive ? 1.12 : 1));
    const moveAmp = level >= 6 ? Math.min(95, 28 + (level - 6) * 8) : 0;
    const minCenter = PAD + w / 2 + moveAmp + 16;
    const maxCenter = W - PAD - w / 2 - moveAmp - 16;
    const center = minCenter < maxCenter
      ? minCenter + Math.random() * (maxCenter - minCenter)
      : W / 2;
    target = {
      x: center - w / 2,
      baseX: center - w / 2,
      w,
      moveAmp,
      moveSpeed: moveAmp > 0 ? 1.15 + Math.min(1.6, (level - 6) * 0.14) : 0,
      phase: Math.random() * Math.PI * 2,
      hasStar: level >= 3 && Math.random() < (feverActive ? 0.55 : 0.34)
    };
  }

  function drawArena() {
    if (!ctx) return;
    const p = C.getPalette();
    const accent = currentAccent();
    const tCenter = target.x + target.w / 2;
    const perfectHalf = target.w * 0.2;
    const nearHalf = target.w * 0.34;

    // Background
    ctx.fillStyle = p.bg;
    ctx.fillRect(0, 0, W, H);

    // Subtle speed-grid lines
    ctx.strokeStyle = p.grid;
    ctx.lineWidth = 1;
    const gridShift = state === 'running' ? ((clock * (feverActive ? 0.16 : 0.05)) % 40) : 0;
    ctx.beginPath();
    for (let x = -40 + gridShift; x <= W + 40; x += 40) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
    }
    ctx.stroke();

    // Fever aura wash
    if (feverActive) {
      const pulse = 0.08 + Math.sin(clock * 0.012) * 0.04;
      const g = ctx.createLinearGradient(0, 0, W, 0);
      g.addColorStop(0, `rgba(255, 208, 110, ${pulse})`);
      g.addColorStop(0.5, `rgba(255, 140, 131, ${pulse * 1.4})`);
      g.addColorStop(1, `rgba(185, 237, 101, ${pulse})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }

    // Track rail
    C.roundRect(ctx, PAD, TRACK_Y - 12, W - PAD * 2, 24, 12, 'fill');
    ctx.fillStyle = p.track;
    C.roundRect(ctx, PAD, TRACK_Y - 12, W - PAD * 2, 24, 12, 'fill');
    ctx.strokeStyle = p.line;
    ctx.lineWidth = 1.5;
    C.roundRect(ctx, PAD, TRACK_Y - 12, W - PAD * 2, 24, 12, 'stroke');

    // Moving zone guide rail
    if (target.moveAmp > 0) {
      ctx.save();
      ctx.strokeStyle = p.muted;
      ctx.globalAlpha = 0.25;
      ctx.setLineDash([4, 5]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      const leftBound = target.baseX - target.moveAmp + target.w / 2;
      const rightBound = target.baseX + target.moveAmp + target.w / 2;
      ctx.moveTo(leftBound, ZONE_Y - 8);
      ctx.lineTo(rightBound, ZONE_Y - 8);
      ctx.stroke();
      ctx.restore();
    }

    // Target zone (rounded layered bands)
    ctx.save();
    C.roundRect(ctx, target.x, ZONE_Y, target.w, ZONE_H, 14);
    ctx.clip();

    // Hit band
    ctx.fillStyle = C.isDark() ? 'rgba(185, 237, 101, 0.24)' : 'rgba(185, 237, 101, 0.34)';
    ctx.fillRect(target.x, ZONE_Y, target.w, ZONE_H);

    // Near band
    ctx.fillStyle = C.isDark() ? 'rgba(142, 184, 255, 0.34)' : 'rgba(142, 184, 255, 0.42)';
    ctx.fillRect(tCenter - nearHalf, ZONE_Y, nearHalf * 2, ZONE_H);

    // Perfect band
    ctx.fillStyle = feverActive
      ? (C.isDark() ? 'rgba(255, 208, 110, 0.62)' : 'rgba(255, 208, 110, 0.72)')
      : (C.isDark() ? 'rgba(183, 160, 244, 0.56)' : 'rgba(183, 160, 244, 0.62)');
    ctx.fillRect(tCenter - perfectHalf, ZONE_Y, perfectHalf * 2, ZONE_H);

    // Crisp center guide
    ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.fillRect(tCenter - 1, ZONE_Y, 2, ZONE_H);
    ctx.restore();

    // Zone outer crisp border
    ctx.strokeStyle = feverActive ? p.gold : accent;
    ctx.lineWidth = 2.5;
    C.roundRect(ctx, target.x, ZONE_Y, target.w, ZONE_H, 14, 'stroke');

    // Star bonus indicator inside sweet spot
    if (target.hasStar) {
      const sy = ZONE_Y + 22 + Math.sin(clock * 0.008) * 3;
      const sr = 8 + Math.sin(clock * 0.011) * 1.2;
      drawStar(ctx, tCenter, sy, 5, sr, sr * 0.46, p.gold, p.goldDark);
    }

    // STOP marker pill above zone
    ctx.fillStyle = p.muted;
    ctx.font = '700 9px "DM Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(target.moveAmp > 0 ? '↔ STOP' : 'STOP', tCenter, ZONE_Y - 16);

    // Miss indicator (shows exact distance missed for viral "so close!" hook)
    if (missInfo && state === 'over') {
      ctx.save();
      ctx.strokeStyle = '#ff5555';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([4, 4]);
      const edgeX = missInfo.pos < missInfo.x1 ? missInfo.x1 : missInfo.x2;
      ctx.beginPath();
      ctx.moveTo(missInfo.pos, TRACK_Y);
      ctx.lineTo(edgeX, TRACK_Y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#ff5555';
      ctx.beginPath();
      ctx.arc(missInfo.pos, TRACK_Y, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = '900 11px Manrope, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('×', missInfo.pos, TRACK_Y + 0.5);
      ctx.restore();
    }

    // Glowing Comet Trail
    if (trail.length > 1) {
      for (let i = 0; i < trail.length - 1; i++) {
        const a = trail[i];
        const ratio = (i + 1) / trail.length;
        ctx.save();
        ctx.globalAlpha = ratio * (feverActive ? 0.52 : 0.34);
        ctx.fillStyle = feverActive && i % 2 === 0 ? p.pink : accent;
        const h = 44 * ratio;
        C.roundRect(ctx, a - 2.5, TRACK_Y - h / 2, 5, h, 3, 'fill');
        ctx.restore();
      }
    }

    // Cursor bar + tactile head
    if (!(missInfo && state === 'over')) {
      const barH = 74 + (feverActive ? Math.sin(clock * 0.025) * 4 : 0);
      ctx.fillStyle = p.ink;
      C.roundRect(ctx, pos - 4.5, TRACK_Y - barH / 2, 9, barH, 5, 'fill');
      ctx.fillStyle = accent;
      C.roundRect(ctx, pos - 2.5, TRACK_Y - barH / 2 + 2, 5, barH - 4, 3, 'fill');

      ctx.beginPath();
      ctx.arc(pos, TRACK_Y, 9.5, 0, Math.PI * 2);
      ctx.fillStyle = p.pink;
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = p.surface;
      ctx.stroke();
    }

    // FX particles, shockwave rings & floating callouts
    fx.draw(ctx);

    // Hit flash tint
    if (hitFlash > 0) {
      ctx.fillStyle = `rgba(255, 78, 78, ${(hitFlash * 0.24).toFixed(3)})`;
      ctx.fillRect(0, 0, W, H);
    }
  }

  function drawStar(c, cx, cy, spikes, outerR, innerR, fill, stroke) {
    let rot = (Math.PI / 2) * 3;
    const step = Math.PI / spikes;
    c.beginPath();
    c.moveTo(cx, cy - outerR);
    for (let i = 0; i < spikes; i++) {
      c.lineTo(cx + Math.cos(rot) * outerR, cy + Math.sin(rot) * outerR);
      rot += step;
      c.lineTo(cx + Math.cos(rot) * innerR, cy + Math.sin(rot) * innerR);
      rot += step;
    }
    c.closePath();
    c.fillStyle = fill;
    c.fill();
    c.lineWidth = 1.6;
    c.strokeStyle = stroke;
    c.stroke();
  }

  function updateCursor(dt, speedMul = 1) {
    const speed = (165 + level * 20.5) * modes[mode].speed * speedMul * (feverActive ? 1.12 : 1);
    pos += dir * speed * dt / 1000;
    if (pos > W - PAD) {
      pos = W - PAD;
      dir = -1;
    } else if (pos < PAD) {
      pos = PAD;
      dir = 1;
    }
    trail.push(pos);
    if (trail.length > 14) trail.shift();
  }

  function loop(now) {
    if (state !== 'running' && state !== 'ready') {
      raf = 0;
      return;
    }
    if (state === 'ready' && !document.body.classList.contains('game-active')) {
      raf = 0;
      return;
    }

    const rawDt = Math.min(40, Math.max(0, now - lastFrame));
    lastFrame = now;
    clock += rawDt;

    if (state === 'ready') {
      // Hypnotic attract mode cursor glide
      updateCursor(rawDt, 0.72);
      if (target.moveAmp > 0) {
        target.x = target.baseX + Math.sin(clock * 0.0014) * target.moveAmp;
      }
      fx.update(rawDt);
      drawArena();
      raf = requestAnimationFrame(loop);
      return;
    }

    // Hit-stop micro freeze-frame for ultra-crunchy Parfaits
    if (hitStop > 0) {
      hitStop = Math.max(0, hitStop - rawDt);
      fx.update(rawDt * 0.45);
      drawArena();
      raf = requestAnimationFrame(loop);
      return;
    }

    if (feverActive) {
      feverTimer -= rawDt;
      if (feverTimer <= 0) {
        feverActive = false;
        feverTimer = 0;
        fever = 0;
        syncComboVisuals();
        C.audio.setMusicTempo(1 + Math.min(0.28, level * 0.015));
      }
      syncFeverBar();
    }

    updateCursor(rawDt, 1);

    if (target.moveAmp > 0) {
      target.phase += (rawDt / 1000) * target.moveSpeed;
      target.x = target.baseX + Math.sin(target.phase) * target.moveAmp;
    }

    if (hitFlash > 0) hitFlash = Math.max(0, hitFlash - rawDt * 0.0038);
    fx.update(rawDt);
    drawArena();
    raf = requestAnimationFrame(loop);
  }

  function ensureLoop() {
    if (!raf) {
      lastFrame = performance.now();
      raf = requestAnimationFrame(loop);
    }
  }

  function stopLoop() {
    if (raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
  }

  function chooseMode(next) {
    if (!modes[next]) return;
    mode = next;
    modeLabelEl.textContent = 'MODE ' + modes[mode].name;
    briefingTitleEl.textContent = 'MODE ' + modes[mode].name;
    briefingDescEl.textContent = modes[mode].brief;
    bestEl.textContent = C.formatNumber(mainData.bestScores[mode] || 0);
    buildLifeDots();
    syncRecordGap();
  }

  function reset() {
    stopLoop();
    fx.clear();
    trail = [];
    missInfo = null;
    hitFlash = 0;
    hitStop = 0;
    state = 'ready';
    score = 0;
    level = 1;
    lives = modes[mode].lives;
    combo = 0;
    bestCombo = 0;
    perfects = 0;
    perfectStreak = 0;
    hasShield = false;
    fever = 0;
    feverActive = false;
    feverTimer = 0;
    beatRecordThisRun = false;
    pos = PAD + 20;
    dir = 1;

    scoreEl.textContent = '0';
    levelEl.textContent = '1';
    bestComboEl.textContent = '0';
    perfectEl.textContent = '0';
    briefingEl.classList.remove('is-collapsed');
    sharePanel.hidden = true;
    playBtn.hidden = false;
    playBtn.innerHTML = 'JOUER <span>↗</span>';
    hintEl.textContent = 'TAPE POUR COMMENCER';
    feedbackEl.textContent = 'Prêt à battre ton record ?';

    buildLifeDots();
    syncComboVisuals();
    syncFeverBar();
    syncRecordGap();
    spawnZone();
    drawArena();

    if (document.body.classList.contains('game-active')) ensureLoop();
  }

  function start() {
    if (state === 'running') return;
    C.audio.unlock();
    C.audio.startMusic(modes[mode].speed > 1.2 ? 1.1 : 1);
    fx.clear();
    trail = [];
    missInfo = null;
    hitFlash = 0;
    hitStop = 0;
    score = 0;
    level = 1;
    lives = modes[mode].lives;
    combo = 0;
    bestCombo = 0;
    perfects = 0;
    perfectStreak = 0;
    hasShield = false;
    fever = 0;
    feverActive = false;
    feverTimer = 0;
    beatRecordThisRun = false;
    pos = PAD + 14;
    dir = 1;
    state = 'running';

    scoreEl.textContent = '0';
    levelEl.textContent = '1';
    bestComboEl.textContent = '0';
    perfectEl.textContent = '0';
    briefingEl.classList.add('is-collapsed');
    sharePanel.hidden = true;
    playBtn.hidden = true;
    hintEl.textContent = '';
    feedbackEl.textContent = 'Concentre-toi…';

    buildLifeDots();
    syncComboVisuals();
    syncFeverBar();
    syncRecordGap();
    spawnZone();
    C.audio.tone(440, 0.08, 'triangle', 0.035, 580);
    C.vibrate(10);
    ensureLoop();
  }

  function activateFever() {
    feverActive = true;
    feverTimer = FEVER_DURATION;
    fever = 100;
    C.audio.fever();
    C.audio.setMusicTempo(1.28);
    C.celebrate(C.getPalette().gold);
    C.pulseClass(pixelCard, 'card-pop', 320);
    C.showToast('🔥 MODE FEVER ×2 ACTIVÉ !', 'gold');
    fx.ring(pos, TRACK_Y, 120, C.getPalette().gold, 6);
    fx.text(W / 2, 54, 'FEVER ×2 !', C.getPalette().gold, 28);
    C.vibrate([25, 30, 40]);
    syncComboVisuals();
  }

  function saveBest() {
    const prev = Number(mainData.bestScores[mode]) || 0;
    if (score > prev) {
      mainData.bestScores[mode] = score;
      if (mode === 'classic') mainData.best = score;
      bestEl.textContent = C.formatNumber(score);
      updateHomeRecords();
      C.saveMain();
      return true;
    }
    return false;
  }

  function tap() {
    if (state === 'ready' || state === 'over') {
      start();
      return;
    }
    if (state !== 'running') return;

    const p = C.getPalette();
    const x1 = target.x;
    const x2 = target.x + target.w;
    const center = x1 + target.w / 2;
    const dist = Math.abs(pos - center);
    const half = target.w / 2;

    if (pos >= x1 && pos <= x2) {
      const perfect = dist <= target.w * 0.2;
      const near = !perfect && dist <= target.w * 0.34;
      const hitStar = target.hasStar && perfect;

      combo++;
      bestCombo = Math.max(bestCombo, combo);
      if (combo > (mainData.bestStreak || 0)) mainData.bestStreak = combo;

      // Base points + precision bonus
      let base = Math.max(18, Math.round(115 - (dist / half) * 52));
      let feverGain = 16;

      if (perfect) {
        base += 70;
        perfects++;
        perfectStreak++;
        feverGain = 34;
        hitStop = 46;
        fx.burst(pos, TRACK_Y, 28, feverActive ? p.gold : p.purple, { speedMax: 7.5 });
        fx.ring(pos, TRACK_Y, 72, feverActive ? p.gold : p.purple, 4.5);
        C.audio.perfect(combo);
        C.vibrate([12, 18, 12]);
        if (hitStar) {
          base += 120;
          feverGain += 26;
          fx.text(pos, TRACK_Y - 56, '⭐ +BONUS !', p.gold, 20);
          C.confetti(0.5, 0.42, 18, p.gold);
        }
        if (perfectStreak >= 5 && !hasShield) {
          hasShield = true;
          perfectStreak = 0;
          syncLives();
          C.showToast('🛡️ BOUCLIER OBTENU (5 parfaits) !', 'lime');
        }
      } else if (near) {
        perfectStreak = 0;
        base += 28;
        feverGain = 22;
        fx.burst(pos, TRACK_Y, 16, p.blue);
        fx.ring(pos, TRACK_Y, 44, p.blue, 3);
        C.audio.hit(combo, 2);
        C.vibrate(10);
      } else {
        perfectStreak = 0;
        fx.burst(pos, TRACK_Y, 12, p.lime);
        C.audio.hit(combo, 0);
        C.vibrate(8);
      }

      const multiplier = getMultiplier();
      const points = Math.round(base * multiplier);
      score += points;
      level++;

      const label = hitStar
        ? `⭐ +${points}`
        : perfect
          ? `PARFAIT +${points}`
          : near
            ? `PRESQUE +${points}`
            : `+${points}`;
      fx.text(pos, TRACK_Y - 26, label, perfect ? p.purple : near ? p.blue : p.limeDark, perfect ? 20 : 16);

      // Update fever gauge
      if (!feverActive) {
        fever = Math.min(100, fever + feverGain);
        if (fever >= 100) activateFever();
      } else {
        feverTimer = Math.min(FEVER_DURATION, feverTimer + (perfect ? 650 : 280));
      }

      // Live combo milestone
      if (combo > 0 && combo % 5 === 0) {
        C.pulseClass(pixelCard, 'card-pop', 280);
        C.confetti(0.5, 0.4, 16, currentAccent());
        if (!feverActive) C.showToast(`🔥 COMBO ×${combo} !`, 'lime');
      }

      // Mid-run record shatter!
      const prevBest = Number(mainData.bestScores[mode]) || 0;
      if (prevBest > 0 && score > prevBest && !beatRecordThisRun) {
        beatRecordThisRun = true;
        C.audio.record();
        C.celebrate(p.lime);
        C.showToast('👑 NOUVEAU RECORD BATTU !', 'lime');
        fx.text(W / 2, 38, 'NOUVEAU RECORD !', p.limeDark, 22);
      }

      scoreEl.textContent = C.formatNumber(score);
      levelEl.textContent = String(level);
      bestComboEl.textContent = String(bestCombo);
      perfectEl.textContent = String(perfects);
      C.pulseClass(scoreEl, 'score-pop', 250);
      syncComboVisuals();
      syncFeverBar();
      syncRecordGap();

      if (perfect) feedbackEl.textContent = `💎 PARFAIT ! +${points} PTS` + (perfectStreak >= 3 && !hasShield ? ` · ${5 - perfectStreak} pour Bouclier` : '');
      else if (near) feedbackEl.textContent = `✨ PRESQUE ! +${points} PTS`;
      else feedbackEl.textContent = `🔥 +${points} PTS · Continue !`;

      if (score >= 500 && !mainData.dailyDone) {
        $('daily-mission').classList.add('mission-done');
      }

      if (!feverActive) C.audio.setMusicTempo(1 + Math.min(0.24, level * 0.012));
      spawnZone();
    } else {
      // Missed!
      const missDist = Math.round(Math.min(Math.abs(pos - x1), Math.abs(pos - x2)));
      const nearMiss = missDist <= 28;

      if (hasShield) {
        hasShield = false;
        syncLives();
        hitFlash = 0.55;
        fx.burst(pos, TRACK_Y, 18, p.mint);
        fx.ring(pos, TRACK_Y, 64, p.mint, 4);
        fx.text(pos, TRACK_Y - 26, 'BOUCLIER !', p.mintDark, 19);
        feedbackEl.textContent = '🛡️ Ton bouclier t’a sauvé !';
        C.audio.tone(520, 0.14, 'triangle', 0.045, 780);
        C.vibrate([18, 25]);
        spawnZone();
        drawArena();
        return;
      }

      lives--;
      combo = 0;
      perfectStreak = 0;
      fever = Math.max(0, fever - 28);
      if (feverActive) {
        feverActive = false;
        feverTimer = 0;
      }
      hitFlash = 1;
      syncLives();
      syncComboVisuals();
      syncFeverBar();

      fx.burst(pos, TRACK_Y, 16, '#ff5555');
      fx.text(pos, TRACK_Y - 26, nearMiss ? `FRÔLÉ ! (${missDist}px)` : 'RATÉ !', '#e04848', 18);
      C.pulseClass(arenaWrap, 'arena-shake', 280);
      C.pulseClass(arenaWrap, 'hit-flash', 420);
      C.audio.miss();
      C.vibrate([28, 35, 28]);

      if (lives <= 0) {
        missInfo = { pos, x1, x2 };
        finish(nearMiss ? `Frôlé à ${missDist} px !` : null);
        return;
      }

      feedbackEl.textContent = nearMiss
        ? `😱 FRÔLÉ à ${missDist} px ! Encore ${lives} vie(s).`
        : `RATÉ ! Encore ${lives} vie(s).`;
      spawnZone();
    }

    drawArena();
  }

  function finish(missNote) {
    state = 'over';
    overAt = performance.now();
    C.audio.stopMusic();
    hintEl.textContent = 'TAPE POUR REJOUER';

    const newRecord = saveBest();
    feedbackEl.textContent = newRecord
      ? `👑 NOUVEAU RECORD : ${C.formatNumber(score)} pts !`
      : `${missNote ? missNote + ' · ' : ''}Score : ${C.formatNumber(score)} pts`;

    $('result-title').textContent = newRecord ? 'NOUVEAU RECORD !' : (missNote || 'Tu peux faire mieux ?');
    $('result-detail').textContent = `${C.formatNumber(score)} pts · niv. ${level} · ${perfects} parfait(s) · combo max ${bestCombo}`;

    const earned = [];
    if (score >= 500) earned.push('centenaire');
    if (score >= 2500) earned.push('machine');
    if (score >= 7500) earned.push('legende');
    if (bestCombo >= 8) earned.push('serie5');
    if (bestCombo >= 15) earned.push('serie10');
    if (perfects >= 10) earned.push('lynx');
    if (perfects >= 25) earned.push('laser');
    if (score >= 1500 && perfects >= 8) earned.push('precision');
    if (bestCombo >= 20) earned.push('combo20');
    if (score >= 3000 && perfects >= 20) earned.push('maitre');
    if (score >= 10000 && bestCombo >= 25) earned.push('mythique');
    if (mainData.stats.games + 1 >= 50) earned.push('habitue');
    if (mainData.stats.total + score >= 50000) earned.push('collectionneur');
    earned.forEach(id => { mainData.stats.badges[id] = (Number(mainData.stats.badges[id]) || 0) + 1; });

    mainData.stats.games++;
    mainData.stats.total += score;
    mainData.stats.perfects += perfects;

    const wasDone = mainData.dailyDone;
    if (score >= 500) mainData.dailyDone = true;
    if (!wasDone && mainData.dailyDone) {
      C.showToast('🏆 Défi du jour validé !', 'lime');
      $('daily-mission').classList.add('mission-done');
      $('daily-mission').querySelector('strong').textContent = 'Validé ! Reviens demain.';
    }

    C.saveMain();
    renderTrophies();

    const badgeNames = Object.fromEntries(allTrophyDefinitions.map(b => [b.id, `${b.icon} ${b.name}`]));
    $('achievement').textContent = earned.length
      ? 'BADGES : ' + earned.map(id => badgeNames[id]).join(' · ')
      : 'Enchaîne les parfaits pour débloquer tes prochains badges !';

    sharePanel.hidden = false;
    playBtn.hidden = false;
    playBtn.innerHTML = 'REJOUER <span>↻</span>';
    drawArena();
  }

  // ── Rank helper for TikTok-ready Share Card ──
  function getRank(s) {
    if (s >= 10000) return { label: 'MYTHIQUE', color: '#ff8c83' };
    if (s >= 5000) return { label: 'LÉGENDE', color: '#ffd06e' };
    if (s >= 2500) return { label: 'MAÎTRE', color: '#b7a0f4' };
    if (s >= 1000) return { label: 'RAPIDE', color: '#8eb8ff' };
    return { label: 'CHALLENGER', color: '#b9ed65' };
  }

  function generateScoreCard() {
    const p = C.getPalette();
    const card = document.createElement('canvas');
    card.width = 720;
    card.height = 960;
    const c = card.getContext('2d');
    const rank = getRank(score);

    c.fillStyle = C.isDark() ? '#111522' : '#fff8ed';
    c.fillRect(0, 0, 720, 960);

    // Accent circles
    c.fillStyle = C.isDark() ? 'rgba(185,237,101,0.12)' : 'rgba(185,237,101,0.28)';
    c.beginPath(); c.arc(110, 140, 180, 0, Math.PI * 2); c.fill();
    c.fillStyle = C.isDark() ? 'rgba(183,160,244,0.14)' : 'rgba(183,160,244,0.24)';
    c.beginPath(); c.arc(620, 820, 210, 0, Math.PI * 2); c.fill();

    // Inner card
    c.fillStyle = p.surface;
    c.strokeStyle = p.line;
    c.lineWidth = 4;
    C.roundRect(c, 52, 72, 616, 816, 40, 'fill');
    C.roundRect(c, 52, 72, 616, 816, 40, 'stroke');

    c.fillStyle = p.ink;
    c.font = '900 32px Manrope, system-ui, sans-serif';
    c.textAlign = 'center';
    c.fillText('⚡ PIXEL RUSH', 360, 152);

    c.fillStyle = p.muted;
    c.font = '700 18px "DM Mono", monospace';
    c.fillText(`MODE ${modes[mode].name}`, 360, 195);

    // Rank pill
    c.fillStyle = rank.color;
    C.roundRect(c, 250, 232, 220, 48, 24, 'fill');
    c.fillStyle = '#1e2433';
    c.font = '900 18px "DM Mono", monospace';
    c.fillText(rank.label, 360, 263);

    // Huge score
    c.fillStyle = p.ink;
    c.font = '900 112px Manrope, system-ui, sans-serif';
    c.fillText(C.formatNumber(score), 360, 418);
    c.fillStyle = p.muted;
    c.font = '700 22px "DM Mono", monospace';
    c.fillText('POINTS', 360, 458);

    // Stats boxes
    const y = 515;
    const statsList = [
      { k: 'NIVEAU', v: String(level), x: 100 },
      { k: 'COMBO MAX', v: `×${bestCombo}`, x: 280 },
      { k: 'PARFAITS', v: String(perfects), x: 460 }
    ];
    statsList.forEach(item => {
      c.fillStyle = p.bg;
      c.strokeStyle = p.line;
      c.lineWidth = 3;
      C.roundRect(c, item.x, y, 160, 118, 22, 'fill');
      C.roundRect(c, item.x, y, 160, 118, 22, 'stroke');
      c.fillStyle = p.muted;
      c.font = '700 13px "DM Mono", monospace';
      c.fillText(item.k, item.x + 80, y + 40);
      c.fillStyle = p.ink;
      c.font = '900 36px Manrope, system-ui, sans-serif';
      c.fillText(item.v, item.x + 80, y + 86);
    });

    c.fillStyle = p.ink;
    c.font = '800 26px Manrope, system-ui, sans-serif';
    c.fillText('Tu peux battre mon score ?', 360, 706);

    c.fillStyle = p.lime;
    C.roundRect(c, 165, 744, 390, 72, 22, 'fill');
    c.fillStyle = '#26331b';
    c.font = '900 22px Manrope, system-ui, sans-serif';
    c.fillText('JOUER MAINTENANT ↗', 360, 788);

    c.fillStyle = p.muted;
    c.font = '500 16px "DM Mono", monospace';
    c.fillText('ncepp.github.io', 360, 858);

    return card;
  }

  // ── Full Trophies Catalog (All 6 Games!) ──
  const allTrophyDefinitions = [
    // Pixel Rush (existing IDs preserved!)
    { id: 'centenaire', game: 'PIXEL RUSH', icon: '🔥', name: 'Échauffement', desc: '500 points en une partie.', rarity: 'Commun' },
    { id: 'serie5', game: 'PIXEL RUSH', icon: '🎯', name: 'En rythme', desc: 'Combo de 8.', rarity: 'Commun' },
    { id: 'lynx', game: 'PIXEL RUSH', icon: '💎', name: 'Œil de lynx', desc: '10 parfaits en une partie.', rarity: 'Peu commun' },
    { id: 'habitue', game: 'PIXEL RUSH', icon: '🎮', name: 'Habitué', desc: 'Termine 50 parties.', rarity: 'Peu commun' },
    { id: 'machine', game: 'PIXEL RUSH', icon: '⚡', name: 'Machine de guerre', desc: '2 500 points en une partie.', rarity: 'Rare' },
    { id: 'precision', game: 'PIXEL RUSH', icon: '🔮', name: 'Précision', desc: '1 500 points et 8 parfaits.', rarity: 'Rare' },
    { id: 'serie10', game: 'PIXEL RUSH', icon: '🔥', name: 'Sans faute', desc: 'Combo de 15.', rarity: 'Épique' },
    { id: 'laser', game: 'PIXEL RUSH', icon: '👁️', name: 'Vision laser', desc: '25 parfaits en une partie.', rarity: 'Épique' },
    { id: 'collectionneur', game: 'PIXEL RUSH', icon: '🏅', name: 'Collectionneur', desc: '50 000 points cumulés.', rarity: 'Épique' },
    { id: 'combo20', game: 'PIXEL RUSH', icon: '☄️', name: 'Déchaîné', desc: 'Combo de 20.', rarity: 'Légendaire' },
    { id: 'maitre', game: 'PIXEL RUSH', icon: '💠', name: 'Maître du timing', desc: '3 000 points et 20 parfaits.', rarity: 'Légendaire' },
    { id: 'legende', game: 'PIXEL RUSH', icon: '👑', name: 'Légende', desc: '7 500 points en une partie.', rarity: 'Légendaire' },
    { id: 'mythique', game: 'PIXEL RUSH', icon: '🌌', name: 'Mythique', desc: '10 000 points et combo de 25.', rarity: 'Mythique' },
    // Neon Dodge (existing IDs preserved!)
    { id: 'dodge_first', game: 'NEON DODGE', icon: '🛸', name: 'Premier slalom', desc: '100 points en une partie.', rarity: 'Commun' },
    { id: 'dodge_collector', game: 'NEON DODGE', icon: '💎', name: 'Ramasseur d’éclats', desc: 'Récupère 10 éclats en une partie.', rarity: 'Peu commun' },
    { id: 'dodge_survivor', game: 'NEON DODGE', icon: '⏱️', name: 'Zone de turbulence', desc: 'Survis 45 secondes.', rarity: 'Rare' },
    { id: 'dodge_untouched', game: 'NEON DODGE', icon: '🛡️', name: 'Sans égratignure', desc: 'Survis 30 secondes sans collision.', rarity: 'Épique' },
    { id: 'dodge_ace', game: 'NEON DODGE', icon: '🏁', name: 'As du circuit', desc: 'Atteins 2 500 points.', rarity: 'Légendaire' },
    { id: 'dodge_mythic', game: 'NEON DODGE', icon: '🌌', name: 'Fantôme néon', desc: 'Survis 180 s et récupère 30 éclats.', rarity: 'Mythique' },
    // Echo Grid (existing IDs preserved!)
    { id: 'echo_first', game: 'ECHO GRID', icon: '🧠', name: 'Écho d’ouverture', desc: 'Valide 3 manches en une partie.', rarity: 'Commun' },
    { id: 'echo_streak', game: 'ECHO GRID', icon: '🔁', name: 'Mémoire active', desc: 'Valide 8 manches en une partie.', rarity: 'Peu commun' },
    { id: 'echo_flawless', game: 'ECHO GRID', icon: '✨', name: 'Sans hésitation', desc: 'Valide 10 manches sans erreur.', rarity: 'Rare' },
    { id: 'echo_mirror', game: 'ECHO GRID', icon: '🪞', name: 'Miroir brisé', desc: 'Valide 8 manches en Miroir.', rarity: 'Épique' },
    { id: 'echo_master', game: 'ECHO GRID', icon: '📚', name: 'Mémoire d’acier', desc: 'Valide 15 manches en une partie.', rarity: 'Légendaire' },
    { id: 'echo_mythic', game: 'ECHO GRID', icon: '🌠', name: 'Écho absolu', desc: '20 manches en Miroir sans erreur.', rarity: 'Mythique' },
    // Stack Pulse (NEW!)
    { id: 'stack_10', game: 'STACK PULSE', icon: '🏗️', name: 'Première tour', desc: 'Empile 10 blocs.', rarity: 'Commun' },
    { id: 'stack_perf3', game: 'STACK PULSE', icon: '✨', name: 'Alignement pur', desc: '3 parfaits d’affilée.', rarity: 'Peu commun' },
    { id: 'stack_25', game: 'STACK PULSE', icon: '🏙️', name: 'Gratte-ciel', desc: 'Empile 25 blocs.', rarity: 'Rare' },
    { id: 'stack_perf8', game: 'STACK PULSE', icon: '📐', name: 'Architecte laser', desc: '8 parfaits d’affilée.', rarity: 'Épique' },
    { id: 'stack_50', game: 'STACK PULSE', icon: '🚀', name: 'Vers les nuages', desc: 'Empile 50 blocs.', rarity: 'Légendaire' },
    // Color Flux (NEW!)
    { id: 'flux_10', game: 'COLOR FLUX', icon: '🎨', name: 'Bon réflexe', desc: '10 bonnes réponses.', rarity: 'Commun' },
    { id: 'flux_streak10', game: 'COLOR FLUX', icon: '⚡', name: 'Cerveau rapide', desc: 'Série de 10 sans erreur.', rarity: 'Peu commun' },
    { id: 'flux_30', game: 'COLOR FLUX', icon: '🌈', name: 'Arc-en-ciel', desc: 'Atteins 30 points.', rarity: 'Rare' },
    { id: 'flux_trap20', game: 'COLOR FLUX', icon: '🌀', name: 'Anti-piège', desc: '20 points en mode Piège.', rarity: 'Épique' },
    // Orbit Snap (NEW!)
    { id: 'orbit_10', game: 'ORBIT SNAP', icon: '🌀', name: 'En orbite', desc: 'Enchaîne 10 snaps.', rarity: 'Commun' },
    { id: 'orbit_25', game: 'ORBIT SNAP', icon: '🪐', name: 'Gravité zéro', desc: 'Enchaîne 25 snaps.', rarity: 'Rare' },
    { id: 'orbit_50', game: 'ORBIT SNAP', icon: '☀️', name: 'Supernova', desc: 'Atteins 50 snaps en une partie.', rarity: 'Légendaire' }
  ];

  window.PixelRushAwardTrophies = ids => {
    const valid = new Set(allTrophyDefinitions.map(b => b.id));
    const awarded = [...new Set((Array.isArray(ids) ? ids : []).filter(id => valid.has(id)))];
    awarded.forEach(id => { mainData.stats.badges[id] = (Number(mainData.stats.badges[id]) || 0) + 1; });
    if (awarded.length) {
      C.saveMain();
      renderTrophies();
    }
    return awarded;
  };

  function renderTrophies() {
    const list = $('trophy-list');
    if (!list) return;
    list.replaceChildren();
    const rarityOrder = ['Commun', 'Peu commun', 'Rare', 'Épique', 'Légendaire', 'Mythique'];
    let total = 0;
    let unlocked = 0;

    allTrophyDefinitions.forEach(b => {
      const cnt = Number(mainData.stats.badges[b.id]) || 0;
      total += cnt;
      if (cnt > 0) unlocked++;
    });

    rarityOrder.forEach(rarity => {
      const group = allTrophyDefinitions.filter(b =>
        b.rarity === rarity && (trophyFilter === 'ALL' || b.game === trophyFilter)
      );
      if (!group.length) return;
      const heading = document.createElement('h3');
      heading.className = 'trophy-rarity-heading';
      heading.dataset.rarity = rarity;
      heading.textContent = rarity;
      list.appendChild(heading);

      group.forEach(badge => {
        const count = Number(mainData.stats.badges[badge.id]) || 0;
        const item = document.createElement('div');
        item.className = 'trophy-item' + (count ? ' unlocked' : ' locked');
        item.dataset.rarity = rarity;
        const icon = document.createElement('span');
        icon.className = 'trophy-icon';
        icon.textContent = count ? badge.icon : '🔒';
        const details = document.createElement('div');
        details.className = 'trophy-details';
        const name = document.createElement('strong');
        name.textContent = badge.name;
        const desc = document.createElement('small');
        desc.textContent = `${badge.game} · ${badge.desc}`;
        details.append(name, desc);
        const num = document.createElement('span');
        num.className = 'trophy-count';
        num.textContent = `×${count}`;
        item.append(icon, details, num);
        list.appendChild(item);
      });
    });

    $('trophies-summary').textContent =
      `${total} badge${total > 1 ? 's' : ''} obtenu${total > 1 ? 's' : ''} · ${unlocked}/${allTrophyDefinitions.length} débloqués`;
  }

  function updateHomeRecords() {
    const pixelMax = Math.max(mainData.bestScores.classic, mainData.bestScores.rush, mainData.bestScores.endless);
    $('home-record').textContent = `RECORD PIXEL : ${C.formatNumber(pixelMax)}`;
    const cardBest = document.querySelector('[data-best-game="pixel"]');
    if (cardBest) cardBest.textContent = `REC. ${C.formatNumber(pixelMax)}`;
    window.dispatchEvent(new CustomEvent('pixelrush-records-updated'));
  }

  window.PixelRushGetPixelBest = m => Number(mainData.bestScores[m]) || 0;

  // ── Theme & Settings ──
  const settingsBackdrop = $('settings-backdrop');
  const trophiesBackdrop = $('trophies-backdrop');
  const settingsSound = $('settings-sound');
  const themeLight = $('theme-light');
  const themeDark = $('theme-dark');

  function applyTheme() {
    document.body.dataset.theme = mainData.theme;
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.content = mainData.theme === 'dark' ? '#111522' : '#fff8ed';
    $('theme-options').dataset.themePosition = mainData.theme;
    themeLight.setAttribute('aria-pressed', String(mainData.theme === 'light'));
    themeDark.setAttribute('aria-pressed', String(mainData.theme === 'dark'));
    drawArena();
  }

  function setTheme(next) {
    if (mainData.theme === next) return;
    mainData.theme = next;
    applyTheme();
    window.dispatchEvent(new Event('pixelrush-theme-change'));
    C.audio.click();
    C.saveMain();
  }

  function syncSoundBtn() {
    settingsSound.textContent = mainData.soundOn ? 'ON' : 'OFF';
    settingsSound.setAttribute('aria-checked', String(mainData.soundOn));
  }

  // ── Listeners ──
  playBtn.addEventListener('click', () => {
    C.audio.click();
    start();
  });

  arenaWrap.addEventListener('pointerdown', e => {
    if (e.isPrimary === false || e.button !== 0) return;
    e.preventDefault();
    tap();
  });

  document.addEventListener('keydown', e => {
    if (!document.body.classList.contains('game-active')) return;
    if (!settingsBackdrop.hidden || !trophiesBackdrop.hidden) return;
    if (e.code === 'Space' || e.code === 'Enter') {
      e.preventDefault();
      tap();
    }
  });

  backHomeBtn.addEventListener('click', () => {
    C.audio.click();
    C.audio.stopMusic();
    stopLoop();
    reset();
    window.dispatchEvent(new CustomEvent('pixelrush-return-home'));
  });

  window.addEventListener('pixelrush-mode-selected', e => {
    const next = e.detail && e.detail.mode;
    if (!modes[next]) return;
    chooseMode(next);
    reset();
    ensureLoop();
  });

  // Trophies modal
  $('open-trophies').addEventListener('click', () => {
    C.audio.click();
    renderTrophies();
    C.openModal(trophiesBackdrop, $('close-trophies'));
  });
  $('close-trophies').addEventListener('click', () => {
    C.audio.click();
    C.closeModal(trophiesBackdrop, $('open-trophies'));
  });
  trophiesBackdrop.addEventListener('click', e => {
    if (e.target === trophiesBackdrop) C.closeModal(trophiesBackdrop, $('open-trophies'));
  });

  $('trophy-filters').addEventListener('click', e => {
    const btn = e.target.closest('[data-filter]');
    if (!btn) return;
    trophyFilter = btn.dataset.filter;
    document.querySelectorAll('.trophy-filter').forEach(el => {
      el.classList.toggle('is-active', el === btn);
    });
    C.audio.click();
    renderTrophies();
  });

  // Settings modal
  $('open-settings').addEventListener('click', () => {
    C.audio.click();
    C.openModal(settingsBackdrop, $('close-settings'));
  });
  $('close-settings').addEventListener('click', () => {
    C.audio.click();
    C.closeModal(settingsBackdrop, $('open-settings'));
  });
  settingsBackdrop.addEventListener('click', e => {
    if (e.target === settingsBackdrop) C.closeModal(settingsBackdrop, $('open-settings'));
  });

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      if (!trophiesBackdrop.hidden) C.closeModal(trophiesBackdrop, $('open-trophies'));
      else if (!settingsBackdrop.hidden) C.closeModal(settingsBackdrop, $('open-settings'));
    }
  });

  themeLight.addEventListener('click', () => setTheme('light'));
  themeDark.addEventListener('click', () => setTheme('dark'));

  settingsSound.addEventListener('click', () => {
    mainData.soundOn = !mainData.soundOn;
    syncSoundBtn();
    C.saveMain();
    if (mainData.soundOn) {
      C.audio.click();
      if (state === 'running') C.audio.startMusic();
    } else {
      C.audio.stopMusic();
    }
  });

  shareBtn.addEventListener('click', async () => {
    C.audio.click();
    const message = `J’ai fait ${C.formatNumber(score)} points sur PIXEL RUSH ⚡ (${modes[mode].name}) ! Tu peux faire mieux ? ${location.href}`;
    try {
      const card = generateScoreCard();
      const blob = await new Promise(res => card.toBlob(res, 'image/png'));
      if (blob) {
        const file = new File([blob], 'pixel-rush-score.png', { type: 'image/png' });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({ title: 'PIXEL RUSH', text: message, files: [file] });
          return;
        }
      }
    } catch {}

    if (navigator.share) {
      try { await navigator.share({ title: 'PIXEL RUSH', text: message }); return; }
      catch (err) { if (err && err.name === 'AbortError') return; }
    }
    if (navigator.clipboard && window.isSecureContext) {
      try {
        await navigator.clipboard.writeText(message);
        C.showToast('Défi copié ! Envoie-le à tes amis.', 'lime');
        return;
      } catch {}
    }
    C.showToast(message);
  });

  window.addEventListener('resize', () => {
    ctx = C.setupCanvas(canvas, W, H);
    drawArena();
  }, { passive: true });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state === 'running') {
      state = 'paused';
      stopLoop();
      feedbackEl.textContent = 'Partie en pause';
      hintEl.textContent = 'REVIENS POUR REPRENDRE';
    } else if (!document.hidden && state === 'paused') {
      state = 'running';
      hintEl.textContent = '';
      feedbackEl.textContent = 'Reprise !';
      if (mainData.soundOn) C.audio.startMusic();
      ensureLoop();
    }
  });

  window.addEventListener('pagehide', () => {
    stopLoop();
    C.audio.stopMusic();
  });

  // Boot
  applyTheme();
  syncSoundBtn();
  renderTrophies();
  if (mainData.dailyDone) {
    $('daily-mission').classList.add('mission-done');
    $('daily-mission').querySelector('strong').textContent = 'Validé ! Reviens demain.';
  }
  chooseMode('classic');
  reset();
  updateHomeRecords();
})();