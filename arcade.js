(() => {
  'use strict';

  const C = window.PixelCore;
  if (!C) return;

  const $ = id => document.getElementById(id);
  const homeScreen = $('home');
  const miniScreen = $('mini-screen');
  const miniCard = $('mini-card');
  const startBtn = $('mini-start');
  const statusEl = $('mini-status');
  const briefingEl = $('mini-briefing');

  const dodgeCanvas = $('dodge-canvas');
  const stackCanvas = $('stack-canvas');
  const orbitCanvas = $('orbit-canvas');
  const echoPads = Array.from($('echo-grid').querySelectorAll('[data-cell]'));
  const echoProgressEl = $('echo-progress');
  const fluxPads = Array.from($('flux-grid').querySelectorAll('[data-flux]'));
  const fluxTimerFill = $('flux-timer-fill');
  const fluxStageCard = $('flux-stage-card');
  const fluxRulePill = $('flux-rule-pill');
  const fluxWordEl = $('flux-word');
  const fluxStreakEl = $('flux-streak');

  const dodgeFX = C.createFX(70);
  const stackFX = C.createFX(70);
  const orbitFX = C.createFX(80);

  let dodgeCtx = C.setupCanvas(dodgeCanvas, 480, 560);
  let stackCtx = C.setupCanvas(stackCanvas, 390, 520);
  let orbitCtx = C.setupCanvas(orbitCanvas, 440, 440);

  const ECHO_NOTES = [392, 440, 523.25, 587.33, 659.25, 783.99, 880, 987.77, 1046.5];

  const FLUX_COLORS = [
    { name: 'LIME', light: '#68a41e', dark: '#b9ed65', swatch: '#b9ed65' },
    { name: 'BLEU', light: '#4476dc', dark: '#8eb8ff', swatch: '#8eb8ff' },
    { name: 'CORAIL', light: '#df534b', dark: '#ff8c83', swatch: '#ff8c83' },
    { name: 'VIOLET', light: '#7c58d8', dark: '#b7a0f4', swatch: '#b7a0f4' }
  ];

  const GAMES = {
    pixel: {
      title: 'PIXEL RUSH',
      icon: '⚡',
      description: 'Timing laser, Fever ×2, zones mouvantes et bouclier.',
      modes: {
        classic: { label: 'CLASSIQUE', desc: '3 vies · rythme équilibré et zones spéciales' },
        rush: { label: 'RUSH', desc: '1 vie · vitesse explosive · score ×1.5' },
        endless: { label: 'ENDURANCE', desc: '5 vies · progression fluide pour les gros combos' }
      }
    },
    dodge: {
      title: 'NEON DODGE',
      icon: '🛸',
      eyebrow: 'ARCADE · AGILITÉ',
      description: 'Glisse entre 3 voies, frôle les blocs et chope les boucliers.',
      modes: {
        classic: { label: 'CLASSIQUE', desc: '3 vies · difficulté progressive', brief: 'Évite les blocs corail, récupère les éclats dorés et les boucliers.', lives: 3, speed: 1, spawn: 940, multi: 0.22, scoreRate: 2.0 },
        rush: { label: 'RUSH', desc: '1 vie · vagues rapides', brief: 'Une seule vie, vagues intenses et score boosté.', lives: 1, speed: 1.4, spawn: 680, multi: 0.48, scoreRate: 2.8 },
        endurance: { label: 'ENDURANCE', desc: '5 vies · départ doux', brief: 'Cinq vies pour maîtriser les frôlages et les combos.', lives: 5, speed: 0.84, spawn: 1080, multi: 0.14, scoreRate: 1.6 }
      }
    },
    echo: {
      title: 'ECHO GRID',
      icon: '🧠',
      eyebrow: 'ARCADE · MÉMOIRE',
      description: 'Mémorise les flashs musicaux et bats le mode miroir.',
      modes: {
        classic: { label: 'CLASSIQUE', desc: '3 erreurs · séquences croissantes', brief: 'Observe les cases lumineuses puis reproduis exactement le même ordre.', lives: 3, length: 3, reverse: false, seconds: 0, penalty: 0, bonus: 0 },
        sprint: { label: 'SPRINT', desc: '45 s · +4 s par manche gagnée', brief: 'Enchaîne les manches avant la fin du chrono ! Erreur = -5 s.', lives: 99, length: 3, reverse: false, seconds: 45, penalty: 5, bonus: 4 },
        reverse: { label: 'MIROIR', desc: '1 erreur · ordre inversé', brief: 'Reproduis la séquence en commençant par la DERNIÈRE case.', lives: 1, length: 3, reverse: true, seconds: 0, penalty: 0, bonus: 0 }
      }
    },
    stack: {
      title: 'STACK PULSE',
      icon: '🏗️',
      eyebrow: 'ARCADE · PRÉCISION',
      description: 'Empile les blocs pastel. Aligne parfait pour agrandir la tour.',
      modes: {
        classic: { label: 'CLASSIQUE', desc: 'Vitesse progressive · 3 parfaits = bonus taille', brief: 'Tape au bon moment pour empiler. Ce qui dépasse est tranché !', speed: 1.0, perfectTol: 9, scoreMul: 1 },
        turbo: { label: 'TURBO', desc: 'Rapide dès le début · score ×1.5', brief: 'Vitesse nerveuse dès le premier bloc, points ×1.5.', speed: 1.48, perfectTol: 8, scoreMul: 1.5 },
        zen: { label: 'ZEN', desc: 'Doux · tolérance parfaite élargie', brief: 'Rythme apaisant pour monter très haut et enchaîner les parfaits.', speed: 0.78, perfectTol: 14, scoreMul: 1 }
      }
    },
    flux: {
      title: 'COLOR FLUX',
      icon: '🎨',
      eyebrow: 'ARCADE · RÉFLEXE',
      description: 'Le piège Stroop : touche l’encre ou le mot avant la fin du chrono.',
      modes: {
        ink: { label: 'ENCRE', desc: '3 vies · touche la COULEUR du texte', brief: 'Ignore le mot écrit ! Touche uniquement la couleur de son encre.', lives: 3, seconds: 0, modeType: 'ink', baseTime: 3200 },
        blitz: { label: 'BLITZ 30S', desc: '30 s chrono · +1 s par série de 5', brief: 'Touche la couleur de l’encre un max de fois en 30 secondes.', lives: 99, seconds: 30, modeType: 'ink', baseTime: 0 },
        trap: { label: 'PIÈGE', desc: '2 vies · alterne ENCRE et MOT !', brief: 'Attention à l’indice en haut : tantôt ENCRE, tantôt MOT écrit !', lives: 2, seconds: 0, modeType: 'trap', baseTime: 3400 }
      }
    },
    orbit: {
      title: 'ORBIT SNAP',
      icon: '🌀',
      eyebrow: 'ARCADE · RYTHME',
      description: 'Stoppe l’orbe pile dans l’arc lumineux et active le Fever.',
      modes: {
        classic: { label: 'CLASSIQUE', desc: '3 vies · inverse à chaque snap', brief: 'Tape quand l’orbe passe dans l’arc coloré. Chaque réussite inverse le sens.', lives: 3, speed: 1.95, double: false, scoreMul: 1 },
        rush: { label: 'FLUIDE', desc: '1 vie · nerveux · points ×2', brief: 'Une seule erreur met fin à la partie, mais chaque snap compte double.', lives: 1, speed: 2.45, double: false, scoreMul: 2 },
        double: { label: 'DOUBLE', desc: '3 vies · 2 arcs dont 1 doré bonus', brief: 'Un arc normal et un arc doré plus court qui rapporte +30 pts bonus.', lives: 3, speed: 2.1, double: true, scoreMul: 1 }
      }
    }
  };

  let activeGame = 'dodge';
  let activeMode = 'classic';
  let phase = 'idle'; // 'idle' | 'running' | 'showing' | 'input' | 'over' | 'paused'
  let st = null;
  let rafId = 0;
  let lastFrame = 0;
  let overAt = 0;
  let sessionId = 0;
  let timeoutIds = new Set();
  let intervalId = 0;
  let pointerStart = null;

  // ── Records Helpers ──
  function getRecord(g, m) {
    if (g === 'pixel' && typeof window.PixelRushGetPixelBest === 'function') {
      return window.PixelRushGetPixelBest(m);
    }
    return Number(C.arcadeData.records[`${g}:${m}`]) || 0;
  }

  function getGameBest(g) {
    return Math.max(...Object.keys(GAMES[g].modes).map(m => getRecord(g, m)), 0);
  }

  function saveRecord(val) {
    const clean = Math.max(0, Math.floor(Number(val) || 0));
    const key = `${activeGame}:${activeMode}`;
    const prev = Number(C.arcadeData.records[key]) || 0;
    if (clean > prev) {
      C.arcadeData.records[key] = clean;
      C.saveArcade();
      $('mini-best').textContent = C.formatNumber(clean);
      refreshHomeCardRecords();
      return true;
    }
    return false;
  }

  function refreshHomeCardRecords() {
    Object.keys(GAMES).forEach(g => {
      const el = document.querySelector(`[data-best-game="${g}"]`);
      if (el) el.textContent = `REC. ${C.formatNumber(getGameBest(g))}`;
    });
  }

  // ── Timer Cleanup ──
  function clearTimers() {
    timeoutIds.forEach(id => clearTimeout(id));
    timeoutIds.clear();
    if (intervalId) { clearInterval(intervalId); intervalId = 0; }
  }

  function schedule(cb, delay) {
    const token = sessionId;
    const id = window.setTimeout(() => {
      timeoutIds.delete(id);
      if (token === sessionId && phase !== 'idle' && phase !== 'over' && phase !== 'paused') cb();
    }, Math.max(0, delay));
    timeoutIds.add(id);
    return id;
  }

  function stopSession() {
    sessionId++;
    clearTimers();
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    pointerStart = null;
    phase = 'idle';
    st = null;
    clearEchoFeedback();
    dodgeFX.clear();
    stackFX.clear();
    orbitFX.clear();
  }

  // ── Shared HUD Helpers ──
  function setStatus(msg) { statusEl.textContent = msg; }
  function setStartBtn(label, hidden = false) {
    startBtn.textContent = label;
    startBtn.hidden = !!hidden;
  }
  function updateHud(score, midLabel, midVal) {
    $('mini-score').textContent = C.formatNumber(score);
    $('mini-middle-label').textContent = midLabel;
    $('mini-middle').textContent = String(midVal);
    $('mini-best').textContent = C.formatNumber(getRecord(activeGame, activeMode));
  }
  function dotsText(cur, max) {
    const clampedMax = Math.min(5, Math.max(1, max));
    return Array.from({ length: clampedMax }, (_, i) => i < cur ? '●' : '○').join(' ');
  }

  function finishMini(title, detail, earned = []) {
    if (phase === 'over') return;
    phase = 'over';
    overAt = performance.now();
    clearTimers();
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    C.audio.stopMusic();

    const score = st ? st.score : 0;
    const isNew = saveRecord(score);
    if (isNew) {
      C.audio.record();
      C.celebrate(C.getPalette().lime);
    }

    const awarded = earned.length && typeof window.PixelRushAwardTrophies === 'function'
      ? window.PixelRushAwardTrophies(earned)
      : [];
    const trophyTag = awarded.length ? ` · 🏆 +${awarded.length} badge${awarded.length > 1 ? 's' : ''}` : '';
    setStatus(`${title} — ${detail}${isNew ? ' · 👑 NOUVEAU RECORD !' : ''}${trophyTag}`);
    setStartBtn('REJOUER ↻', false);
    briefingEl.classList.remove('is-collapsed');

    if (activeGame === 'echo') echoPads.forEach(p => { p.disabled = true; });
    if (activeGame === 'flux') fluxPads.forEach(p => { p.disabled = true; });
    if (activeGame === 'dodge') drawDodge();
    if (activeGame === 'stack') drawStack();
    if (activeGame === 'orbit') drawOrbit();
  }

  // ── Smooth Navigation (Home Games <-> Home Modes <-> Pixel <-> Mini) ──
  function renderModes(gameId) {
    const cfg = GAMES[gameId];
    if (!cfg) return;
    $('home-mode-icon').textContent = cfg.icon;
    $('home-mode-title').textContent = cfg.title;
    $('home-mode-desc').textContent = cfg.description;
    const list = $('home-mode-list');
    list.replaceChildren();

    Object.entries(cfg.modes).forEach(([mId, m]) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'home-mode-option';
      const copy = document.createElement('span');
      copy.className = 'home-mode-copy';
      const top = document.createElement('span');
      top.className = 'home-mode-top';
      const strong = document.createElement('strong');
      strong.textContent = m.label;
      const bestTag = document.createElement('span');
      bestTag.className = 'home-mode-best';
      bestTag.textContent = `REC. ${C.formatNumber(getRecord(gameId, mId))}`;
      top.append(strong, bestTag);
      const small = document.createElement('small');
      small.textContent = m.desc;
      copy.append(top, small);
      const arrow = document.createElement('span');
      arrow.className = 'home-mode-arrow';
      arrow.textContent = '↗';
      btn.append(copy, arrow);
      btn.addEventListener('click', () => {
        C.audio.click();
        openGame(gameId, mId);
      });
      list.appendChild(btn);
    });

    homeScreen.dataset.subview = 'modes';
    C.audio.click();
  }

  function showHome(toGames = true) {
    stopSession();
    C.audio.stopMusic();
    document.body.classList.remove('game-active', 'mini-active');
    document.body.removeAttribute('data-combo-tier');
    document.body.removeAttribute('data-fever');
    document.documentElement.style.removeProperty('--combo-color');
    homeScreen.setAttribute('aria-hidden', 'false');
    $('main-game-screen').setAttribute('aria-hidden', 'true');
    miniScreen.setAttribute('aria-hidden', 'true');
    if (toGames) homeScreen.dataset.subview = 'games';
    refreshHomeCardRecords();
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function openGame(gameId, modeId) {
    const cfg = GAMES[gameId];
    if (!cfg || !cfg.modes[modeId]) return;
    stopSession();
    homeScreen.setAttribute('aria-hidden', 'true');

    if (gameId === 'pixel') {
      document.body.classList.remove('mini-active');
      document.body.classList.add('game-active');
      $('main-game-screen').setAttribute('aria-hidden', 'false');
      miniScreen.setAttribute('aria-hidden', 'true');
      window.dispatchEvent(new CustomEvent('pixelrush-mode-selected', { detail: { mode: modeId } }));
    } else {
      activeGame = gameId;
      activeMode = modeId;
      document.body.classList.remove('game-active');
      document.body.classList.add('mini-active');
      $('main-game-screen').setAttribute('aria-hidden', 'true');
      miniScreen.setAttribute('aria-hidden', 'false');
      setupMiniChrome();
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function setupMiniChrome() {
    const cfg = GAMES[activeGame];
    const modeCfg = cfg.modes[activeMode];
    $('mini-eyebrow').textContent = cfg.eyebrow;
    $('mini-title').textContent = cfg.title;
    $('mini-mode-name').textContent = 'MODE ' + modeCfg.label;
    $('mini-mode-description').textContent = modeCfg.brief;
    briefingEl.classList.remove('is-collapsed');

    $('dodge-view').hidden = activeGame !== 'dodge';
    $('echo-view').hidden = activeGame !== 'echo';
    $('stack-view').hidden = activeGame !== 'stack';
    $('flux-view').hidden = activeGame !== 'flux';
    $('orbit-view').hidden = activeGame !== 'orbit';

    const initMidLabel = activeGame === 'stack' ? 'COMBO' : activeGame === 'echo' ? (modeCfg.seconds ? 'TEMPS' : 'VIES') : activeGame === 'flux' ? (modeCfg.seconds ? 'TEMPS' : 'VIES') : 'VIES';
    const initMidVal = activeGame === 'stack' ? '×0' : (modeCfg.seconds ? `0:${modeCfg.seconds}` : dotsText(modeCfg.lives || 3, modeCfg.lives || 3));
    updateHud(0, initMidLabel, initMidVal);
    setStartBtn('JOUER ↗', false);

    if (activeGame === 'dodge') {
      dodgeCtx = C.setupCanvas(dodgeCanvas, 480, 560);
      drawDodge();
      setStatus('Tape JOUER puis glisse ou utilise ← →.');
    } else if (activeGame === 'echo') {
      echoProgressEl.replaceChildren();
      echoPads.forEach(p => { p.disabled = true; });
      $('echo-note').textContent = modeCfg.reverse ? 'Observe bien puis inverse la séquence !' : 'Observe les flashs, puis reproduis l’ordre.';
      setStatus('Tape JOUER pour lancer la première séquence.');
    } else if (activeGame === 'stack') {
      stackCtx = C.setupCanvas(stackCanvas, 390, 520);
      drawStack();
      setStatus('Tape pour empiler et trancher ce qui dépasse.');
    } else if (activeGame === 'flux') {
      fluxPads.forEach((p, i) => {
        p.disabled = true;
        p.querySelector('.flux-swatch').style.background = FLUX_COLORS[i].swatch;
        p.querySelector('.flux-label').textContent = FLUX_COLORS[i].name;
      });
      fluxTimerFill.style.transform = 'scaleX(1)';
      fluxRulePill.textContent = modeCfg.modeType === 'trap' ? 'ENCRE OU MOT !' : "COULEUR DE L'ENCRE";
      fluxWordEl.textContent = 'PRÊT ?';
      fluxWordEl.style.color = C.getPalette().blue;
      fluxStreakEl.textContent = 'Tape JOUER pour démarrer';
      setStatus('Réagis avant que la barre ne se vide.');
    } else if (activeGame === 'orbit') {
      orbitCtx = C.setupCanvas(orbitCanvas, 440, 440);
      drawOrbit();
      setStatus('Tape quand l’orbe passe dans l’arc lumineux.');
    }
  }

  function startActiveGame() {
    C.audio.unlock();
    C.audio.click();
    stopSession();
    sessionId++;
    briefingEl.classList.add('is-collapsed');

    if (activeGame === 'dodge') startDodge();
    else if (activeGame === 'echo') startEcho();
    else if (activeGame === 'stack') startStack();
    else if (activeGame === 'flux') startFlux();
    else if (activeGame === 'orbit') startOrbit();
  }

  // ═══════════════════════════════════════════════════
  // 1. NEON DODGE (Upgraded: lerp tilt, shield orb, near-miss sparks!)
  // ═══════════════════════════════════════════════════
  function startDodge() {
    const cfg = GAMES.dodge.modes[activeMode];
    st = {
      score: 0, elapsed: 0, lives: cfg.lives, lane: 1,
      visualX: 240, tilt: 0, shield: false,
      objects: [], spawnClock: 0, invuln: 0, flash: 0,
      gems: 0, gemStreak: 0, hits: 0, nearMisses: 0, untouched30: false
    };
    phase = 'running';
    lastFrame = performance.now();
    setStartBtn('REJOUER', true);
    setStatus('Esquive, frôle les blocs et ramasse les boucliers !');
    C.audio.startMusic(cfg.speed > 1.2 ? 1.12 : 1);
    updateHud(0, 'VIES', dotsText(st.lives, cfg.lives));
    rafId = requestAnimationFrame(dodgeLoop);
  }

  function moveDodge(dir) {
    if (activeGame !== 'dodge' || phase !== 'running' || !st) return;
    const next = Math.max(0, Math.min(2, st.lane + dir));
    if (next !== st.lane) {
      st.lane = next;
      st.tilt = dir * 0.24;
      C.audio.tone(dir < 0 ? 440 : 587, 0.045, 'triangle', 0.028);
      C.vibrate(7);
    }
  }

  function spawnDodgeWave() {
    const cfg = GAMES.dodge.modes[activeMode];
    const lanes = [0, 1, 2];
    for (let i = 2; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [lanes[i], lanes[j]] = [lanes[j], lanes[i]];
    }
    const count = Math.random() < Math.min(0.7, cfg.multi + st.elapsed * 0.004) ? 2 : 1;
    const blocked = lanes.slice(0, count);
    blocked.forEach(lane => st.objects.push({ lane, y: -36, type: 'hazard', nearAwarded: false }));
    const safe = [0, 1, 2].filter(l => !blocked.includes(l));
    if (safe.length) {
      const r = Math.random();
      if (r < 0.08 && !st.shield) {
        st.objects.push({ lane: safe[Math.floor(Math.random() * safe.length)], y: -56, type: 'shield' });
      } else if (r < 0.56) {
        st.objects.push({ lane: safe[Math.floor(Math.random() * safe.length)], y: -56, type: 'gem' });
      }
    }
  }

  function dodgeLoop(now) {
    if (phase !== 'running' || !st || activeGame !== 'dodge') return;
    const dt = Math.min(40, Math.max(0, now - lastFrame));
    lastFrame = now;
    const cfg = GAMES.dodge.modes[activeMode];
    const p = C.getPalette();

    st.elapsed += dt / 1000;
    if (!st.untouched30 && st.elapsed >= 30 && st.hits === 0) st.untouched30 = true;
    st.invuln = Math.max(0, st.invuln - dt);
    st.flash = Math.max(0, st.flash - dt);

    const targetX = 22 + st.lane * 145 + 72.5;
    st.visualX += (targetX - st.visualX) * Math.min(1, dt * 0.022);
    st.tilt *= Math.pow(0.84, dt / 16.67);

    const diff = 1 + Math.min(1.55, st.elapsed / 42);
    const speed = 225 * cfg.speed * diff;
    const interval = Math.max(360, cfg.spawn - st.elapsed * 5);

    st.spawnClock += dt;
    if (st.spawnClock >= interval) {
      st.spawnClock %= interval;
      spawnDodgeWave();
    }

    const playerY = 462;
    for (let i = st.objects.length - 1; i >= 0; i--) {
      const o = st.objects[i];
      o.y += speed * dt / 1000;
      const ox = 22 + o.lane * 145 + 72.5;

      // Near-miss reward when passing adjacent lane!
      if (o.type === 'hazard' && !o.nearAwarded && o.y > playerY + 12 && Math.abs(o.lane - st.lane) === 1) {
        o.nearAwarded = true;
        st.nearMisses++;
        st.score += 12;
        dodgeFX.text(st.visualX, playerY - 38, 'FRÔLÉ +12', p.mintDark, 15);
        dodgeFX.burst(st.visualX, playerY, 6, p.mint, { speedMax: 3.5 });
      }

      if (Math.abs(o.y - playerY) < 28 && o.lane === st.lane) {
        if (o.type === 'gem') {
          st.gems++;
          st.gemStreak++;
          const bonus = 15 + Math.min(25, st.gemStreak * 3);
          st.score += bonus;
          dodgeFX.burst(ox, o.y, 12, p.gold);
          dodgeFX.text(ox, o.y - 20, `+${bonus}`, p.goldDark, 16);
          C.audio.hit(st.gemStreak, 3);
          C.vibrate(9);
        } else if (o.type === 'shield') {
          st.shield = true;
          dodgeFX.burst(ox, o.y, 16, p.mint);
          dodgeFX.ring(ox, o.y, 50, p.mint, 3.5);
          dodgeFX.text(ox, o.y - 24, 'BOUCLIER !', p.mintDark, 16);
          C.audio.perfect(3);
          C.vibrate([12, 18]);
        } else if (st.invuln <= 0) {
          if (st.shield) {
            st.shield = false;
            st.invuln = 650;
            dodgeFX.burst(ox, o.y, 18, p.mint);
            dodgeFX.ring(ox, o.y, 64, p.mint, 4);
            C.audio.tone(520, 0.14, 'triangle', 0.04, 780);
            C.vibrate([18, 22]);
          } else {
            st.lives--;
            st.hits++;
            st.gemStreak = 0;
            st.invuln = 850;
            st.flash = 260;
            dodgeFX.burst(ox, o.y, 18, '#ff5555');
            C.audio.miss();
            C.vibrate([25, 35, 25]);
            if (st.lives <= 0) {
              const earned = [];
              if (st.score >= 100) earned.push('dodge_first');
              if (st.gems >= 10) earned.push('dodge_collector');
              if (st.elapsed >= 45) earned.push('dodge_survivor');
              if (st.untouched30) earned.push('dodge_untouched');
              if (st.score >= 2500) earned.push('dodge_ace');
              if (st.elapsed >= 180 && st.gems >= 30) earned.push('dodge_mythic');
              st.objects.splice(i, 1);
              updateHud(st.score, 'VIES', dotsText(0, cfg.lives));
              finishMini('Circuit terminé', `${C.formatNumber(st.score)} pts · ${Math.floor(st.elapsed)} s · ${st.gems} éclat(s)`, earned);
              return;
            }
          }
        }
        st.objects.splice(i, 1);
        continue;
      }
      if (o.y > 590) st.objects.splice(i, 1);
    }

    st.score += (dt / 1000) * cfg.scoreRate * diff * 2;
    dodgeFX.update(dt);
    updateHud(st.score, st.shield ? 'BOUCLIER' : 'VIES', st.shield ? '🛡️ ' + dotsText(st.lives, cfg.lives) : dotsText(st.lives, cfg.lives));
    drawDodge();
    rafId = requestAnimationFrame(dodgeLoop);
  }

  function drawDodge() {
    if (!dodgeCtx) return;
    const c = dodgeCtx;
    const p = C.getPalette();
    c.fillStyle = p.bg;
    c.fillRect(0, 0, 480, 560);
    c.fillStyle = p.track;
    c.fillRect(22, 0, 436, 560);

    // Moving lane horizon ticks
    const elapsed = st ? st.elapsed : 0;
    const offset = (elapsed * 180) % 56;
    c.strokeStyle = p.grid;
    c.lineWidth = 2;
    c.beginPath();
    for (let y = -56 + offset; y < 560; y += 56) {
      c.moveTo(22, y); c.lineTo(458, y);
    }
    c.stroke();

    // Dashed dividers
    c.strokeStyle = p.line;
    c.lineWidth = 2.5;
    c.setLineDash([12, 14]);
    for (let i = 1; i < 3; i++) {
      c.beginPath();
      c.moveTo(22 + i * 145, 0);
      c.lineTo(22 + i * 145, 560);
      c.stroke();
    }
    c.setLineDash([]);

    if (st) {
      for (const o of st.objects) {
        const x = 22 + o.lane * 145 + 72.5;
        if (o.type === 'hazard') {
          c.save();
          c.translate(x, o.y);
          c.rotate(Math.PI / 4);
          C.roundRect(c, -16, -16, 32, 32, 7, 'fill');
          c.fillStyle = p.pink;
          C.roundRect(c, -16, -16, 32, 32, 7, 'fill');
          c.strokeStyle = p.pinkDark;
          c.lineWidth = 3;
          C.roundRect(c, -16, -16, 32, 32, 7, 'stroke');
          c.restore();
        } else if (o.type === 'gem') {
          c.save();
          c.translate(x, o.y);
          c.rotate(elapsed * 2.5);
          c.fillStyle = p.gold;
          C.roundRect(c, -10, -10, 20, 20, 4, 'fill');
          c.strokeStyle = p.goldDark;
          c.lineWidth = 2.5;
          C.roundRect(c, -10, -10, 20, 20, 4, 'stroke');
          c.restore();
        } else if (o.type === 'shield') {
          c.save();
          c.translate(x, o.y);
          c.fillStyle = p.mint;
          c.beginPath(); c.arc(0, 0, 14, 0, Math.PI * 2); c.fill();
          c.strokeStyle = '#fff'; c.lineWidth = 3; c.stroke();
          c.fillStyle = '#1d3c37'; c.font = '900 13px Manrope, sans-serif';
          c.textAlign = 'center'; c.textBaseline = 'middle';
          c.fillText('✦', 0, 1);
          c.restore();
        }
      }

      // Player ship with smooth tilt & thruster flame
      c.save();
      c.translate(st.visualX, 462);
      c.rotate(st.tilt);
      if (st.invuln > 0 && Math.floor(st.invuln / 85) % 2 === 0) c.globalAlpha = 0.4;

      // Thruster
      const flameH = 12 + Math.sin(elapsed * 45) * 5;
      c.fillStyle = p.gold;
      c.beginPath(); c.moveTo(-10, 24); c.lineTo(10, 24); c.lineTo(0, 24 + flameH); c.closePath(); c.fill();

      // Shield halo
      if (st.shield) {
        c.strokeStyle = p.mint;
        c.lineWidth = 3.5;
        c.beginPath(); c.arc(0, 0, 34, 0, Math.PI * 2); c.stroke();
      }

      // Body
      c.fillStyle = p.purple;
      C.roundRect(c, -23, -24, 46, 48, 14, 'fill');
      c.strokeStyle = p.purpleDark;
      c.lineWidth = 3.5;
      C.roundRect(c, -23, -24, 46, 48, 14, 'stroke');
      c.fillStyle = '#fff';
      c.beginPath(); c.arc(0, -6, 6, 0, Math.PI * 2); c.fill();
      c.restore();

      dodgeFX.draw(c);

      if (st.flash > 0) {
        c.fillStyle = `rgba(255, 80, 90, ${(st.flash / 260) * 0.22})`;
        c.fillRect(0, 0, 480, 560);
      }
    } else {
      c.fillStyle = p.ink;
      c.textAlign = 'center';
      c.font = '900 28px Manrope, system-ui, sans-serif';
      c.fillText('NEON DODGE', 240, 245);
      c.fillStyle = p.muted;
      c.font = '700 12px "DM Mono", monospace';
      c.fillText('ESQUIVE · FRÔLE · SURVIS', 240, 276);
    }
  }

  // ═══════════════════════════════════════════════════
  // 2. ECHO GRID (Upgraded: progress dots + dynamic pace)
  // ═══════════════════════════════════════════════════
  function clearEchoFeedback() {
    echoPads.forEach(p => p.classList.remove('active', 'correct', 'wrong'));
  }

  function renderEchoProgress() {
    if (!st || activeGame !== 'echo') return;
    echoProgressEl.replaceChildren();
    for (let i = 0; i < st.seq.length; i++) {
      const dot = document.createElement('i');
      if (i < st.idx) dot.className = 'done';
      else if (i === st.idx && phase === 'input') dot.className = 'active';
      echoProgressEl.appendChild(dot);
    }
  }

  function startEcho() {
    const cfg = GAMES.echo.modes[activeMode];
    st = {
      score: 0, round: 1, lives: cfg.lives, seq: [], idx: 0,
      deadline: cfg.seconds ? Date.now() + cfg.seconds * 1000 : 0,
      cfg, mistakes: 0
    };
    for (let i = 0; i < cfg.length; i++) st.seq.push(Math.floor(Math.random() * 9));
    setStartBtn('REJOUER', true);
    updateEchoHud();
    if (cfg.seconds) {
      intervalId = window.setInterval(() => {
        if (!st || phase === 'over') return;
        const left = Math.max(0, st.deadline - Date.now());
        updateHud(st.score, 'TEMPS', `0:${String(Math.ceil(left / 1000)).padStart(2, '0')}`);
        if (left <= 0) finishMini('Temps écoulé', `${st.round - 1} manche(s) validée(s).`, computeEchoTrophies());
      }, 200);
    }
    playEchoSeq();
  }

  function updateEchoHud() {
    if (!st) return;
    if (st.cfg.seconds) {
      const s = Math.max(0, Math.ceil((st.deadline - Date.now()) / 1000));
      updateHud(st.score, 'TEMPS', `0:${String(s).padStart(2, '0')}`);
    } else {
      updateHud(st.score, 'VIES', dotsText(st.lives, st.cfg.lives));
    }
  }

  function flashEchoPad(cell) {
    const pad = echoPads[cell];
    if (!pad) return;
    pad.classList.add('active');
    C.audio.tone(ECHO_NOTES[cell], 0.2, 'triangle', 0.045);
    schedule(() => pad.classList.remove('active'), 250);
  }

  function playEchoSeq() {
    if (!st || phase === 'over') return;
    phase = 'showing';
    st.idx = 0;
    echoPads.forEach(p => { p.disabled = true; p.classList.remove('active', 'correct', 'wrong'); });
    renderEchoProgress();
    setStatus(st.cfg.reverse ? 'Observe… puis reproduis À L’ENVERS !' : `Manche ${st.round} · Observe bien la séquence.`);
    const gap = Math.max(330, 520 - st.round * 14);
    st.seq.forEach((cell, i) => schedule(() => flashEchoPad(cell), 360 + i * gap));
    schedule(() => {
      phase = 'input';
      echoPads.forEach(p => { p.disabled = false; });
      renderEchoProgress();
      setStatus(st.cfg.reverse ? 'À toi : commence par la DERNIÈRE case !' : 'À toi !');
    }, 360 + st.seq.length * gap);
  }

  function computeEchoTrophies() {
    const r = st ? st.round - 1 : 0;
    const e = [];
    if (r >= 3) e.push('echo_first');
    if (r >= 8) e.push('echo_streak');
    if (r >= 10 && st.mistakes === 0) e.push('echo_flawless');
    if (activeMode === 'reverse' && r >= 8) e.push('echo_mirror');
    if (r >= 15) e.push('echo_master');
    if (activeMode === 'reverse' && r >= 20 && st.mistakes === 0) e.push('echo_mythic');
    return e;
  }

  function handleEchoInput(cell) {
    if (activeGame !== 'echo' || phase !== 'input' || !st) return;
    const expected = st.cfg.reverse ? [...st.seq].reverse() : st.seq;
    const pad = echoPads[cell];
    if (cell !== expected[st.idx]) {
      pad.classList.add('wrong');
      schedule(() => pad.classList.remove('wrong'), 340);
      st.mistakes++;
      st.lives--;
      if (st.cfg.seconds) st.deadline -= st.cfg.penalty * 1000;
      echoPads.forEach(p => { p.disabled = true; });
      C.audio.miss();
      C.vibrate([22, 30, 22]);
      updateEchoHud();
      if (st.lives <= 0 || (st.cfg.seconds && st.deadline <= Date.now())) {
        finishMini('Séquence coupée', `Manche ${st.round} · ${C.formatNumber(st.score)} pts.`, computeEchoTrophies());
        return;
      }
      setStatus(st.cfg.seconds ? `Raté ! -${st.cfg.penalty} s` : 'Raté ! Regarde encore la séquence.');
      schedule(playEchoSeq, 650);
      return;
    }

    pad.classList.add('correct');
    schedule(() => pad.classList.remove('correct'), 240);
    C.audio.tone(ECHO_NOTES[cell], 0.12, 'triangle', 0.045);
    C.vibrate(8);
    st.idx++;
    renderEchoProgress();

    if (st.idx >= expected.length) {
      st.score += st.seq.length * 15 + st.round * 8;
      st.round++;
      st.seq.push(Math.floor(Math.random() * 9));
      if (st.cfg.seconds) st.deadline += st.cfg.bonus * 1000;
      echoPads.forEach(p => { p.disabled = true; });
      saveRecord(st.score);
      updateEchoHud();
      C.audio.perfect(st.round);
      C.confetti(0.5, 0.45, 14, C.getPalette().blue);
      setStatus(`✓ Manche ${st.round - 1} validée !`);
      schedule(playEchoSeq, 580);
    }
  }

  // ═══════════════════════════════════════════════════
  // 3. STACK PULSE (NEW! Viral TikTok pastel tower stacker!)
  // ═══════════════════════════════════════════════════
  const STACK_W = 390;
  const STACK_H = 520;
  const BLOCK_H = 30;
  const BASE_Y = 435;
  const STACK_COLORS = ['#b9ed65', '#8eb8ff', '#b7a0f4', '#ff8c83', '#ffd06e', '#69d9c8'];

  function startStack() {
    const cfg = GAMES.stack.modes[activeMode];
    const startW = 190;
    st = {
      score: 0,
      height: 0,
      combo: 0,
      maxCombo: 0,
      cameraY: 0,
      targetCameraY: 0,
      blocks: [{ x: (STACK_W - startW) / 2, w: startW, y: BASE_Y, color: STACK_COLORS[0] }],
      moving: { x: 20, w: startW, dir: 1, speed: 175 * cfg.speed, color: STACK_COLORS[1] },
      pieces: [],
      pulseAlpha: 0,
      pulseY: 0
    };
    phase = 'running';
    lastFrame = performance.now();
    setStartBtn('REJOUER', true);
    setStatus('Tape n’importe où sur la tour pour empiler !');
    C.audio.startMusic(cfg.speed > 1.2 ? 1.1 : 1);
    updateHud(0, 'COMBO', '×0');
    rafId = requestAnimationFrame(stackLoop);
  }

  function dropStackBlock() {
    if (activeGame !== 'stack') return;
    if (phase === 'idle' || phase === 'over') { startActiveGame(); return; }
    if (phase !== 'running' || !st) return;

    const cfg = GAMES.stack.modes[activeMode];
    const top = st.blocks[st.blocks.length - 1];
    const m = st.moving;
    const left = Math.max(top.x, m.x);
    const right = Math.min(top.x + top.w, m.x + m.w);
    const overlap = right - left;

    if (overlap <= 4) {
      // Missed completely!
      st.pieces.push({ x: m.x, w: m.w, y: top.y - BLOCK_H, vy: -1.2, vx: m.dir * 1.4, rot: 0, spin: m.dir * 0.06, color: m.color, life: 1 });
      C.audio.miss();
      C.vibrate([30, 35, 30]);
      const earned = [];
      if (st.height >= 10) earned.push('stack_10');
      if (st.maxCombo >= 3) earned.push('stack_perf3');
      if (st.height >= 25) earned.push('stack_25');
      if (st.maxCombo >= 8) earned.push('stack_perf8');
      if (st.height >= 50) earned.push('stack_50');
      finishMini('Tour tombée !', `${st.height} étage(s) · ${C.formatNumber(st.score)} pts`, earned);
      return;
    }

    const diff = Math.abs(m.x - top.x);
    const isPerfect = diff <= cfg.perfectTol;
    let newX = left;
    let newW = overlap;

    if (isPerfect) {
      st.combo++;
      st.maxCombo = Math.max(st.maxCombo, st.combo);
      newX = top.x;
      newW = top.w;
      if (st.combo >= 3 && newW < 200) {
        newW = Math.min(200, newW + 10);
        newX = Math.max(12, Math.min(STACK_W - newW - 12, newX - 5));
        stackFX.text(STACK_W / 2, top.y - BLOCK_H - 36, 'TAILLE +', C.getPalette().limeDark, 17);
      }
      st.pulseAlpha = 1;
      st.pulseY = top.y - BLOCK_H;
      stackFX.burst(newX + newW / 2, top.y - BLOCK_H / 2, 20, m.color);
      stackFX.ring(newX + newW / 2, top.y - BLOCK_H / 2, 68, '#fff', 4);
      stackFX.text(STACK_W / 2, top.y - BLOCK_H - 18, `PARFAIT ×${st.combo}`, C.getPalette().goldDark, 19);
      C.audio.slice(st.combo);
      C.vibrate([12, 16]);
      if (st.combo % 5 === 0) C.confetti(0.5, 0.42, 18, m.color);
    } else {
      st.combo = 0;
      const cutX = m.x < top.x ? m.x : right;
      const cutW = m.w - overlap;
      const side = m.x < top.x ? -1 : 1;
      st.pieces.push({
        x: cutX, w: cutW, y: top.y - BLOCK_H,
        vx: side * 2.2, vy: -1.6, rot: 0, spin: side * 0.055,
        color: m.color, life: 1
      });
      C.audio.hit(1, 0);
      C.vibrate(8);
    }

    st.height++;
    st.score += Math.round((1 + st.combo) * 10 * cfg.scoreMul);
    const nextY = top.y - BLOCK_H;
    st.blocks.push({ x: newX, w: newW, y: nextY, color: m.color });
    if (st.blocks.length > 26) st.blocks.shift();

    // Smooth camera follows top
    st.targetCameraY = Math.max(0, (BASE_Y - nextY) - 180);

    const nextColor = STACK_COLORS[(st.height + 1) % STACK_COLORS.length];
    const startLeft = st.height % 2 === 0;
    st.moving = {
      x: startLeft ? 10 : STACK_W - newW - 10,
      w: newW,
      dir: startLeft ? 1 : -1,
      speed: (175 + Math.min(220, st.height * 5.2)) * cfg.speed,
      color: nextColor
    };

    updateHud(st.score, 'COMBO', `×${st.combo}`);
    setStatus(isPerfect ? `✨ PARFAIT ! Étage ${st.height}` : `Étage ${st.height}`);
  }

  function stackLoop(now) {
    if (phase !== 'running' || !st || activeGame !== 'stack') return;
    const dt = Math.min(40, Math.max(0, now - lastFrame));
    lastFrame = now;
    const step = dt / 16.667;

    const m = st.moving;
    m.x += m.dir * m.speed * dt / 1000;
    if (m.x + m.w >= STACK_W - 8) { m.x = STACK_W - 8 - m.w; m.dir = -1; }
    if (m.x <= 8) { m.x = 8; m.dir = 1; }

    st.cameraY += (st.targetCameraY - st.cameraY) * Math.min(1, dt * 0.0085);
    if (st.pulseAlpha > 0) st.pulseAlpha = Math.max(0, st.pulseAlpha - dt * 0.003);

    for (let i = st.pieces.length - 1; i >= 0; i--) {
      const pc = st.pieces[i];
      pc.x += pc.vx * step;
      pc.y += pc.vy * step;
      pc.vy += 0.34 * step;
      pc.rot += pc.spin * step;
      pc.life -= dt * 0.0014;
      if (pc.life <= 0) st.pieces.splice(i, 1);
    }

    stackFX.update(dt);
    drawStack();
    rafId = requestAnimationFrame(stackLoop);
  }

  function drawStack() {
    if (!stackCtx) return;
    const c = stackCtx;
    const p = C.getPalette();

    c.fillStyle = p.bg;
    c.fillRect(0, 0, STACK_W, STACK_H);

    // Subtle rising horizon grid
    c.strokeStyle = p.grid;
    c.lineWidth = 1;
    const gOff = st ? (st.cameraY % 36) : 0;
    c.beginPath();
    for (let y = gOff; y < STACK_H; y += 36) {
      c.moveTo(0, y); c.lineTo(STACK_W, y);
    }
    c.stroke();

    if (!st) {
      c.fillStyle = p.ink;
      c.textAlign = 'center';
      c.font = '900 28px Manrope, system-ui, sans-serif';
      c.fillText('STACK PULSE', STACK_W / 2, 235);
      c.fillStyle = p.muted;
      c.font = '700 11px "DM Mono", monospace';
      c.fillText('EMPILE · TRANCHE · PARFAIT', STACK_W / 2, 265);
      return;
    }

    c.save();
    c.translate(0, st.cameraY);

    // Placed blocks
    for (const b of st.blocks) {
      c.fillStyle = b.color;
      C.roundRect(c, b.x, b.y, b.w, BLOCK_H - 2, 7, 'fill');
      c.fillStyle = 'rgba(255,255,255,0.28)';
      c.fillRect(b.x + 5, b.y + 3, Math.max(0, b.w - 10), 5);
      c.strokeStyle = 'rgba(0,0,0,0.12)';
      c.lineWidth = 1.5;
      C.roundRect(c, b.x, b.y, b.w, BLOCK_H - 2, 7, 'stroke');
    }

    // Perfect snap glow bar
    if (st.pulseAlpha > 0) {
      const top = st.blocks[st.blocks.length - 1];
      c.save();
      c.globalAlpha = st.pulseAlpha;
      c.strokeStyle = p.gold;
      c.lineWidth = 5;
      C.roundRect(c, top.x - 4, top.y - 4, top.w + 8, BLOCK_H + 6, 9, 'stroke');
      c.restore();
    }

    // Moving block
    if (phase === 'running') {
      const top = st.blocks[st.blocks.length - 1];
      const m = st.moving;
      const my = top.y - BLOCK_H;
      c.fillStyle = m.color;
      C.roundRect(c, m.x, my, m.w, BLOCK_H - 2, 7, 'fill');
      c.fillStyle = 'rgba(255,255,255,0.34)';
      c.fillRect(m.x + 5, my + 3, Math.max(0, m.w - 10), 5);
      c.strokeStyle = p.ink;
      c.lineWidth = 2;
      C.roundRect(c, m.x, my, m.w, BLOCK_H - 2, 7, 'stroke');
    }

    // Sliced tumbling pieces
    for (const pc of st.pieces) {
      c.save();
      c.globalAlpha = Math.max(0, pc.life);
      c.translate(pc.x + pc.w / 2, pc.y + BLOCK_H / 2);
      c.rotate(pc.rot);
      c.fillStyle = pc.color;
      C.roundRect(c, -pc.w / 2, -BLOCK_H / 2, pc.w, BLOCK_H - 2, 6, 'fill');
      c.restore();
    }

    stackFX.draw(c);
    c.restore();

    // Big clean floating floor counter
    c.save();
    c.fillStyle = p.ink;
    c.globalAlpha = 0.14;
    c.font = '900 74px Manrope, system-ui, sans-serif';
    c.textAlign = 'center';
    c.fillText(String(st.height), STACK_W / 2, 92);
    c.restore();
  }

  // ═══════════════════════════════════════════════════
  // 4. COLOR FLUX (NEW! Viral Stroop reflex game!)
  // ═══════════════════════════════════════════════════
  function startFlux() {
    const cfg = GAMES.flux.modes[activeMode];
    st = {
      score: 0, lives: cfg.lives, streak: 0, maxStreak: 0,
      cfg, rule: 'ink', targetIdx: 0, deadline: 0, turnMs: cfg.baseTime,
      blitzEnd: cfg.seconds ? Date.now() + cfg.seconds * 1000 : 0
    };
    phase = 'running';
    fluxPads.forEach(p => { p.disabled = false; });
    setStartBtn('REJOUER', true);
    nextFluxRound();
    rafId = requestAnimationFrame(fluxLoop);
    setStatus(cfg.modeType === 'trap' ? 'Lis bien ENCRE ou MOT !' : 'Touche uniquement la couleur de l’ENCRE !');
  }

  function nextFluxRound() {
    if (!st) return;
    const inkIdx = Math.floor(Math.random() * 4);
    let wordIdx = Math.floor(Math.random() * 4);
    if (wordIdx === inkIdx && Math.random() < 0.85) wordIdx = (inkIdx + 1 + Math.floor(Math.random() * 3)) % 4;
    st.rule = st.cfg.modeType === 'trap' ? (Math.random() < 0.5 ? 'ink' : 'word') : 'ink';
    st.targetIdx = st.rule === 'ink' ? inkIdx : wordIdx;

    const col = FLUX_COLORS[inkIdx];
    fluxRulePill.textContent = st.rule === 'ink' ? "COULEUR DE L'ENCRE" : 'MOT ÉCRIT !';
    fluxRulePill.style.background = st.rule === 'ink' ? 'rgba(185,237,101,0.3)' : 'rgba(255,140,131,0.32)';
    fluxWordEl.textContent = FLUX_COLORS[wordIdx].name;
    fluxWordEl.style.color = C.isDark() ? col.dark : col.light;
    fluxStreakEl.textContent = st.streak >= 3 ? `🔥 Série ×${st.streak}` : '';

    if (!st.cfg.seconds) {
      st.turnMs = Math.max(1150, st.cfg.baseTime - st.score * 48);
      st.deadline = Date.now() + st.turnMs;
    }
    updateHud(
      st.score,
      st.cfg.seconds ? 'TEMPS' : 'VIES',
      st.cfg.seconds ? `0:${String(Math.max(0, Math.ceil((st.blitzEnd - Date.now()) / 1000))).padStart(2, '0')}` : dotsText(st.lives, st.cfg.lives)
    );
  }

  function fluxLoop() {
    if (phase !== 'running' || !st || activeGame !== 'flux') return;
    const now = Date.now();
    if (st.cfg.seconds) {
      const rem = Math.max(0, st.blitzEnd - now);
      fluxTimerFill.style.transform = `scaleX(${Math.min(1, rem / (st.cfg.seconds * 1000)).toFixed(3)})`;
      updateHud(st.score, 'TEMPS', `0:${String(Math.ceil(rem / 1000)).padStart(2, '0')}`);
      if (rem <= 0) {
        finishMini('Chrono terminé !', `${st.score} bonne(s) réponse(s)`, computeFluxTrophies());
        return;
      }
    } else {
      const rem = Math.max(0, st.deadline - now);
      fluxTimerFill.style.transform = `scaleX(${(rem / st.turnMs).toFixed(3)})`;
      if (rem <= 0) {
        handleFluxWrong('Temps dépassé !');
        return;
      }
    }
    rafId = requestAnimationFrame(fluxLoop);
  }

  function computeFluxTrophies() {
    const e = [];
    if (st.score >= 10) e.push('flux_10');
    if (st.maxStreak >= 10) e.push('flux_streak10');
    if (st.score >= 30) e.push('flux_30');
    if (activeMode === 'trap' && st.score >= 20) e.push('flux_trap20');
    return e;
  }

  function handleFluxWrong(msg) {
    st.lives--;
    st.streak = 0;
    C.audio.miss();
    C.vibrate([22, 30]);
    C.pulseClass(fluxStageCard, 'flux-bad', 280);
    if (st.lives <= 0) {
      finishMini(msg, `${st.score} pt(s) · série max ${st.maxStreak}`, computeFluxTrophies());
      return;
    }
    nextFluxRound();
  }

  function handleFluxTap(idx) {
    if (activeGame !== 'flux' || phase !== 'running' || !st) return;
    if (idx === st.targetIdx) {
      st.score++;
      st.streak++;
      st.maxStreak = Math.max(st.maxStreak, st.streak);
      if (st.cfg.seconds && st.streak % 5 === 0) {
        st.blitzEnd += 1000;
        C.showToast('⏱️ +1s BONUS !', 'lime');
      }
      C.audio.hit(st.streak, 1);
      C.vibrate(7);
      C.pulseClass(fluxStageCard, 'flux-pop', 220);
      if (st.streak % 10 === 0) C.confetti(0.5, 0.45, 16, FLUX_COLORS[idx].swatch);
      nextFluxRound();
    } else {
      handleFluxWrong('Mauvaise couleur !');
    }
  }

  // ═══════════════════════════════════════════════════
  // 5. ORBIT SNAP (NEW! Hypnotic radial one-tap timing game!)
  // ═══════════════════════════════════════════════════
  const ORB_CX = 220;
  const ORB_CY = 220;
  const ORB_R = 148;

  function normAngle(a) {
    const t = Math.PI * 2;
    return ((a % t) + t) % t;
  }

  function angleInArc(angle, start, span) {
    const d = normAngle(angle - start);
    return d <= span;
  }

  function spawnOrbitTargets() {
    const cfg = GAMES.orbit.modes[activeMode];
    const span = Math.max(0.36, 0.78 - st.score * 0.008);
    const minDist = 1.1;
    const start1 = normAngle(st.angle + st.dir * (minDist + Math.random() * 2.5));
    st.targets = [{ start: start1, span, gold: false }];
    if (cfg.double && Math.random() < 0.75) {
      const start2 = normAngle(start1 + Math.PI + (Math.random() - 0.5) * 0.8);
      st.targets.push({ start: start2, span: span * 0.72, gold: true });
    }
  }

  function startOrbit() {
    const cfg = GAMES.orbit.modes[activeMode];
    st = {
      score: 0, lives: cfg.lives, snaps: 0, combo: 0,
      angle: -Math.PI / 2, dir: 1, speed: cfg.speed,
      trail: [], targets: [], fever: 0, missAngle: null, flash: 0
    };
    spawnOrbitTargets();
    phase = 'running';
    lastFrame = performance.now();
    setStartBtn('REJOUER', true);
    setStatus('Tape quand l’orbe traverse l’arc lumineux !');
    C.audio.startMusic(cfg.speed > 2.2 ? 1.15 : 1);
    updateHud(0, 'VIES', dotsText(st.lives, cfg.lives));
    rafId = requestAnimationFrame(orbitLoop);
  }

  function tapOrbit() {
    if (activeGame !== 'orbit') return;
    if (phase === 'idle') { startActiveGame(); return; }
    if (phase === 'over') { if (performance.now() - overAt > 450) startActiveGame(); return; }
    if (phase !== 'running' || !st) return;

    const cfg = GAMES.orbit.modes[activeMode];
    const p = C.getPalette();
    const ox = ORB_CX + Math.cos(st.angle) * ORB_R;
    const oy = ORB_CY + Math.sin(st.angle) * ORB_R;

    const hitTarget = st.targets.find(t => angleInArc(st.angle, t.start - 0.08, t.span + 0.16));
    if (hitTarget) {
      st.snaps++;
      st.combo++;
      const isFever = st.combo >= 5;
      const pts = Math.round(((hitTarget.gold ? 35 : 15) + Math.min(20, st.combo * 2)) * (isFever ? 2 : 1) * cfg.scoreMul);
      st.score += pts;
      st.dir *= -1;
      st.speed = Math.min(4.6, cfg.speed + st.snaps * 0.045);

      const cColor = hitTarget.gold ? p.gold : (isFever ? p.purple : p.mint);
      orbitFX.burst(ox, oy, hitTarget.gold ? 24 : 16, cColor);
      orbitFX.ring(ox, oy, 56, cColor, 4);
      orbitFX.text(ox, oy - 22, hitTarget.gold ? `⭐ +${pts}` : `+${pts}`, cColor, 17);
      if (hitTarget.gold || st.combo % 5 === 0) {
        C.audio.perfect(st.combo);
        C.confetti(0.5, 0.45, 14, cColor);
      } else {
        C.audio.hit(st.combo, 1);
      }
      C.vibrate(10);
      spawnOrbitTargets();
      updateHud(st.score, isFever ? 'FEVER ×2' : 'VIES', isFever ? `🔥 ×${st.combo}` : dotsText(st.lives, cfg.lives));
    } else {
      st.lives--;
      st.combo = 0;
      st.flash = 260;
      st.missAngle = st.angle;
      orbitFX.burst(ox, oy, 14, '#ff5555');
      C.audio.miss();
      C.vibrate([24, 30, 24]);
      updateHud(st.score, 'VIES', dotsText(st.lives, cfg.lives));
      if (st.lives <= 0) {
        const earned = [];
        if (st.snaps >= 10) earned.push('orbit_10');
        if (st.snaps >= 25) earned.push('orbit_25');
        if (st.snaps >= 50) earned.push('orbit_50');
        finishMini('Orbite brisée', `${st.snaps} snap(s) · ${C.formatNumber(st.score)} pts`, earned);
        return;
      }
    }
  }

  function orbitLoop(now) {
    if (phase !== 'running' || !st || activeGame !== 'orbit') return;
    const dt = Math.min(40, Math.max(0, now - lastFrame));
    lastFrame = now;
    st.angle = normAngle(st.angle + st.dir * st.speed * dt / 1000);
    st.trail.push(st.angle);
    if (st.trail.length > 16) st.trail.shift();
    if (st.flash > 0) st.flash = Math.max(0, st.flash - dt);
    orbitFX.update(dt);
    drawOrbit();
    rafId = requestAnimationFrame(orbitLoop);
  }

  function drawOrbit() {
    if (!orbitCtx) return;
    const c = orbitCtx;
    const p = C.getPalette();
    c.fillStyle = p.bg;
    c.fillRect(0, 0, 440, 440);

    // Base ring
    c.strokeStyle = p.line;
    c.lineWidth = 24;
    c.beginPath();
    c.arc(ORB_CX, ORB_CY, ORB_R, 0, Math.PI * 2);
    c.stroke();

    c.strokeStyle = p.track;
    c.lineWidth = 18;
    c.beginPath();
    c.arc(ORB_CX, ORB_CY, ORB_R, 0, Math.PI * 2);
    c.stroke();

    if (st) {
      // Fever ring aura
      if (st.combo >= 5) {
        c.strokeStyle = p.gold;
        c.globalAlpha = 0.25;
        c.lineWidth = 34;
        c.beginPath(); c.arc(ORB_CX, ORB_CY, ORB_R, 0, Math.PI * 2); c.stroke();
        c.globalAlpha = 1;
      }

      // Target arcs
      for (const t of st.targets) {
        c.strokeStyle = t.gold ? p.gold : p.lime;
        c.lineWidth = 22;
        c.lineCap = 'round';
        c.beginPath();
        c.arc(ORB_CX, ORB_CY, ORB_R, t.start, t.start + t.span);
        c.stroke();
        c.lineCap = 'butt';
      }

      // Trail
      for (let i = 0; i < st.trail.length - 1; i++) {
        const a = st.trail[i];
        const ratio = (i + 1) / st.trail.length;
        c.globalAlpha = ratio * 0.4;
        c.fillStyle = st.combo >= 5 ? p.gold : p.mint;
        c.beginPath();
        c.arc(ORB_CX + Math.cos(a) * ORB_R, ORB_CY + Math.sin(a) * ORB_R, 11 * ratio, 0, Math.PI * 2);
        c.fill();
      }
      c.globalAlpha = 1;

      // Miss dot on game over
      if (phase === 'over' && st.missAngle !== null) {
        c.fillStyle = '#ff5555';
        c.beginPath();
        c.arc(ORB_CX + Math.cos(st.missAngle) * ORB_R, ORB_CY + Math.sin(st.missAngle) * ORB_R, 12, 0, Math.PI * 2);
        c.fill();
      }

      // Orb
      const ox = ORB_CX + Math.cos(st.angle) * ORB_R;
      const oy = ORB_CY + Math.sin(st.angle) * ORB_R;
      c.fillStyle = p.pink;
      c.beginPath(); c.arc(ox, oy, 13, 0, Math.PI * 2); c.fill();
      c.strokeStyle = p.surface; c.lineWidth = 3.5; c.stroke();

      // Center counter
      c.fillStyle = p.ink;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = '900 58px Manrope, system-ui, sans-serif';
      c.fillText(String(st.snaps), ORB_CX, ORB_CY - 4);
      c.fillStyle = p.muted;
      c.font = '700 10px "DM Mono", monospace';
      c.fillText(st.combo >= 5 ? `FEVER ×${st.combo}` : 'SNAPS', ORB_CX, ORB_CY + 34);

      orbitFX.draw(c);
      if (st.flash > 0) {
        c.fillStyle = `rgba(255,80,90,${(st.flash / 260) * 0.2})`;
        c.fillRect(0, 0, 440, 440);
      }
    } else {
      c.strokeStyle = p.mint;
      c.lineWidth = 22;
      c.lineCap = 'round';
      c.beginPath(); c.arc(ORB_CX, ORB_CY, ORB_R, -0.5, 0.45); c.stroke();
      c.lineCap = 'butt';
      c.fillStyle = p.ink;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = '900 28px Manrope, system-ui, sans-serif';
      c.fillText('ORBIT SNAP', ORB_CX, ORB_CY - 10);
      c.fillStyle = p.muted;
      c.font = '700 11px "DM Mono", monospace';
      c.fillText('UN TAP · PILE DEDANS', ORB_CX, ORB_CY + 20);
    }
  }

  // ── Event Wiring ──
  document.querySelectorAll('[data-open-game]').forEach(btn => {
    btn.addEventListener('click', () => renderModes(btn.dataset.openGame));
  });
  $('mode-back').addEventListener('click', () => { C.audio.click(); homeScreen.dataset.subview = 'games'; });
  $('mini-back').addEventListener('click', () => { C.audio.click(); showHome(true); });
  $('brand-home').addEventListener('click', e => {
    e.preventDefault();
    C.audio.click();
    showHome(true);
  });
  window.addEventListener('pixelrush-return-home', () => showHome(true));
  window.addEventListener('pixelrush-records-updated', refreshHomeCardRecords);

  startBtn.addEventListener('click', startActiveGame);

  // Dodge controls
  $('dodge-left').addEventListener('pointerdown', e => { e.preventDefault(); moveDodge(-1); });
  $('dodge-right').addEventListener('pointerdown', e => { e.preventDefault(); moveDodge(1); });
  dodgeCanvas.addEventListener('pointerdown', e => {
    if (phase !== 'running') return;
    pointerStart = e.clientX;
    try { dodgeCanvas.setPointerCapture(e.pointerId); } catch {}
  });
  dodgeCanvas.addEventListener('pointerup', e => {
    if (pointerStart === null) return;
    const dx = e.clientX - pointerStart;
    if (Math.abs(dx) > 22) moveDodge(dx < 0 ? -1 : 1);
    else {
      const r = dodgeCanvas.getBoundingClientRect();
      moveDodge(e.clientX < r.left + r.width / 2 ? -1 : 1);
    }
    pointerStart = null;
  });

  // Echo controls
  echoPads.forEach(p => p.addEventListener('click', () => handleEchoInput(Number(p.dataset.cell))));

  // Stack controls
  stackCanvas.addEventListener('pointerdown', e => { e.preventDefault(); dropStackBlock(); });

  // Flux controls
  fluxPads.forEach(p => p.addEventListener('pointerdown', e => { e.preventDefault(); handleFluxTap(Number(p.dataset.flux)); }));

  // Orbit controls
  orbitCanvas.addEventListener('pointerdown', e => { e.preventDefault(); tapOrbit(); });

  // Global keyboard support inside mini-games
  document.addEventListener('keydown', e => {
    if (!document.body.classList.contains('mini-active')) return;
    if (!$('settings-backdrop').hidden || !$('trophies-backdrop').hidden) return;
    if (activeGame === 'dodge') {
      if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'a') { e.preventDefault(); moveDodge(-1); }
      else if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'd') { e.preventDefault(); moveDodge(1); }
    } else if (activeGame === 'stack' && (e.code === 'Space' || e.code === 'Enter')) {
      e.preventDefault(); dropStackBlock();
    } else if (activeGame === 'orbit' && (e.code === 'Space' || e.code === 'Enter')) {
      e.preventDefault(); tapOrbit();
    } else if (activeGame === 'flux' && ['1', '2', '3', '4'].includes(e.key)) {
      e.preventDefault(); handleFluxTap(Number(e.key) - 1);
    }
  });

  window.addEventListener('pixelrush-theme-change', () => {
    if (activeGame === 'dodge') drawDodge();
    if (activeGame === 'stack') drawStack();
    if (activeGame === 'orbit') drawOrbit();
  });

  window.addEventListener('resize', () => {
    dodgeCtx = C.setupCanvas(dodgeCanvas, 480, 560);
    stackCtx = C.setupCanvas(stackCanvas, 390, 520);
    orbitCtx = C.setupCanvas(orbitCanvas, 440, 440);
    if (activeGame === 'dodge') drawDodge();
    if (activeGame === 'stack') drawStack();
    if (activeGame === 'orbit') drawOrbit();
  }, { passive: true });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && (phase === 'running' || phase === 'showing' || phase === 'input')) {
      if (activeGame === 'dodge' || activeGame === 'stack' || activeGame === 'orbit' || activeGame === 'flux') {
        finishMini('Pause', 'Partie interrompue en quittant l’onglet.');
      } else {
        stopSession();
        setStatus('Partie interrompue. Appuie sur JOUER.');
        setStartBtn('JOUER ↗', false);
      }
    }
  });

  refreshHomeCardRecords();
})();