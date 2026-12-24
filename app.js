(()=>{
'use strict';

const $ = id => document.getElementById(id);
const canvas = $('arena');
const ctx = canvas.getContext('2d', { alpha: false });

const scoreEl = $('score');
const levelEl = $('level');
const bestEl = $('best');
const livesEl = $('lives');
const hint = $('hint');
const feedback = $('feedback');
const playBtn = $('play');
const shareBtn = $('share');
const sharePanel = $('share-panel');
const toast = $('toast');
const arena = canvas.parentElement;
const modeRibbon = $('mode-ribbon');
const comboEl = $('combo');
const bestComboEl = $('best-combo');
const perfectEl = $('perfect-count');
const backHomeBtn = $('back-home');

const W = 640;
const H = 180;
const STORE = 'pixelrush-v3';
const comboColors = ['#ff8c83', '#9a7cff', '#ffb347', '#35c9bd', '#ed6aa8'];

const modes = {
  classic: { name: 'CLASSIQUE', lives: 3, speed: 1, width: 1 },
  rush:    { name: 'RUSH',     lives: 1, speed: 1.55, width: 0.82 },
  endless: { name: 'ENDURANCE', lives: 5, speed: 0.82, width: 1.12 }
};

let state = 'ready';
let mode = 'classic';
let score = 0;
let level = 1;
let lives = 3;
let best = 0;
let bestScores = { classic: 0, rush: 0, endless: 0 };
let pos = 12;
let dir = 1;
let last = 0;
let raf = 0;
let combo = 0;
let bestCombo = 0;
let perfects = 0;
let target = { x: 270, w: 100 };
let soundOn = true;
let theme = 'light';
let audio = null;

let musicTimer = null;
let musicStep = 0;
const melody = [523.25, 659.25, 783.99, 659.25, 587.33, 698.46, 880, 698.46];

function musicNote(freq, duration, volume, type = 'triangle') {
  if (!audio || !soundOn) return;
  const now = audio.currentTime;
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(volume, now + 0.018);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(audio.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

function startMusic() {
  if (!soundOn) return;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    audio = audio || new AC();
    if (audio.state === 'suspended') audio.resume();
    if (musicTimer) return;
    musicStep = 0;
    const playBeat = () => {
      if (!soundOn || !audio) return;
      const note = melody[musicStep % melody.length];
      musicNote(note, 0.22, 0.012, 'triangle');
      if (musicStep % 2 === 0) musicNote(note / 2, 0.34, 0.009, 'sine');
      if (musicStep % 4 === 0) musicNote(130.81, 0.28, 0.006, 'sine');
      musicStep++;
    };
    playBeat();
    musicTimer = setInterval(playBeat, 300);
  } catch (e) {}
}

function stopMusic() {
  if (musicTimer) clearInterval(musicTimer);
  musicTimer = null;
}
let dailyDone = false;
let toastTimer = 0;
let particles = [];
let floatingTexts = [];
let hitFlash = 0; // 0 = none, >0 = intensity for visual

const screenFx = document.createElement('canvas');
screenFx.className = 'screen-fx';
screenFx.setAttribute('aria-hidden', 'true');
document.body.appendChild(screenFx);
const screenCtx = screenFx.getContext('2d', { alpha: true, desynchronized: true });
let screenParticles = [];
function resizeScreenFx() {
  const dpr = Math.min(1.25, window.devicePixelRatio || 1);
  screenFx.width = Math.round(window.innerWidth * dpr);
  screenFx.height = Math.round(window.innerHeight * dpr);
  screenFx.style.width = window.innerWidth + 'px';
  screenFx.style.height = window.innerHeight + 'px';
  if (screenCtx) screenCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
resizeScreenFx();
window.addEventListener('resize', resizeScreenFx);

function clearScreenFx() {
  screenParticles = [];
  if (screenCtx) screenCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
}

function spawnScreenParticles(count, color) {
  const w = window.innerWidth, h = window.innerHeight;
  const cx = w * (0.25 + Math.random() * 0.5);
  const cy = h * (0.22 + Math.random() * 0.56);
  for (let i = 0; i < Math.min(count, 18); i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 1.2 + Math.random() * 5;
    screenParticles.push({
      x: cx, y: cy, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
      life: 1, size: 2 + Math.random() * 4,
      color: Math.random() > 0.35 ? color : ['#ff8c83','#9a7cff','#35c9bd','#ffcf70'][i % 4]
    });
  }
  if (screenParticles.length > 70) screenParticles.splice(0, screenParticles.length - 70);
}

function drawScreenFx(dt = 16) {
  if (!screenCtx) return;
  screenCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
  for (let i = screenParticles.length - 1; i >= 0; i--) {
    const p = screenParticles[i];
    p.x += p.vx * dt / 16.67;
    p.y += p.vy * dt / 16.67;
    p.vx *= 0.985; p.vy = p.vy * 0.985 + 0.025;
    p.life -= dt * 0.0009;
    if (p.life <= 0) { screenParticles.splice(i, 1); continue; }
    screenCtx.globalAlpha = p.life;
    screenCtx.fillStyle = p.color;
    screenCtx.beginPath();
    screenCtx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
    screenCtx.fill();
  }
  screenCtx.globalAlpha = 1;

}

let stats = { games: 0, total: 0, perfects: 0, badges: {} };
const localDate = new Date();
const today = [localDate.getFullYear(), String(localDate.getMonth()+1).padStart(2,'0'), String(localDate.getDate()).padStart(2,'0')].join('-');

// Load saved data
const safeInt = value => {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(0, Math.floor(number)) : 0;
};

try {
  const saved = JSON.parse(localStorage.getItem(STORE) || '{}');
  const rawScores = saved && saved.bestScores && typeof saved.bestScores === 'object' ? saved.bestScores : {};
  bestScores = {
    classic: safeInt(rawScores.classic),
    rush: safeInt(rawScores.rush),
    endless: safeInt(rawScores.endless)
  };
  if (!saved.bestScores) bestScores.classic = safeInt(saved.best);
  best = bestScores.classic;
  const rawStats = saved && saved.stats && typeof saved.stats === 'object' ? saved.stats : {};
  const rawBadges = rawStats.badges && typeof rawStats.badges === 'object' ? rawStats.badges : {};
  stats = {
    games: safeInt(rawStats.games),
    total: safeInt(rawStats.total),
    perfects: safeInt(rawStats.perfects),
    badges: {}
  };
  Object.keys(rawBadges).forEach(id => {
    if (/^[a-z0-9_-]+$/i.test(id)) stats.badges[id] = safeInt(rawBadges[id]);
  });
  dailyDone = saved.dailyDate === today && !!saved.dailyDone;
  soundOn = saved.soundOn !== false;
  theme = saved.theme === 'dark' ? 'dark' : 'light';
} catch (e) {
  bestScores = { classic: 0, rush: 0, endless: 0 };
  best = 0;
  stats = { games: 0, total: 0, perfects: 0, badges: {} };
}

function persist() {
  try {
    localStorage.setItem(STORE, JSON.stringify({
      best, bestScores, stats, dailyDate: today, dailyDone, soundOn, theme
    }));
  } catch (e) {}
}

function beep(freq = 520, duration = 0.07, type = 'sine', volume = 0.035) {
  if (!soundOn) return;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    audio = audio || new AC();
    if (audio.state === 'suspended') audio.resume();
    const o = audio.createOscillator();
    const g = audio.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(volume, audio.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + duration);
    o.connect(g);
    g.connect(audio.destination);
    o.start();
    o.stop(audio.currentTime + duration);
  } catch (e) {}
}

function vibrate(ms = 12) {
  try {
    if (navigator.vibrate) navigator.vibrate(ms);
  } catch (e) {}
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 2200);
}

function clearComboVisual() {
  document.body.classList.remove('combo-burst');
  document.body.removeAttribute('data-combo-tier');
  document.documentElement.style.removeProperty('--combo-color');
}

function comboColor() {
  return combo >= 5
    ? comboColors[(Math.floor(combo / 5) - 1) % comboColors.length]
    : '#b9ed65';
}

function comboMilestone() {
  const tier = Math.floor(combo / 5);
  document.body.dataset.comboTier = String(tier);
  document.documentElement.style.setProperty('--combo-color', comboColor());
  document.body.classList.remove('combo-burst');
  void document.body.offsetWidth;
  document.body.classList.add('combo-burst');
  setTimeout(() => document.body.classList.remove('combo-burst'), 850);
  showToast('COMBO ×' + combo + ' ! Continue la série !');
  beep(680 + tier * 90, 0.18, 'triangle', 0.06);
  vibrate([30, 40, 30]);
  spawnParticles(pos, 32, comboColor());
  spawnFloatingText(pos, 'COMBO ×' + combo + ' !', comboColor(), 20);
}

function saveBest() {
  best = Number(bestScores[mode]) || 0;
  if (score > best) {
    best = score;
    bestScores[mode] = score;
    bestEl.textContent = String(best);
    $('home-record').textContent = 'RECORD ' + modes[mode].name + ' : ' + best;
    persist();
    return true;
  }
  return false;
}

// Improved zone sizing – smoother difficulty curve
function zone() {
  const baseWidth = 100 - Math.pow(level - 1, 1.15) * 4.8;
  target.w = Math.max(20, baseWidth * modes[mode].width);
  target.x = 48 + Math.random() * (W - 96 - target.w);
}

// Système de particules renforcé : explosion, étincelles et traînées
function spawnParticles(x, count = 28, color = comboColor()) {
  const palette = [color, '#ff8c83', '#9a7cff', '#35c9bd', '#ffcf70', '#ffffff'];
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.7;
    const speed = 2.2 + Math.random() * 6.2;
    particles.push({
      x: x + (Math.random() - 0.5) * 12,
      y: 90 + (Math.random() - 0.5) * 16,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 1.8,
      life: 1,
      color: palette[Math.floor(Math.random() * palette.length)],
      size: 2 + Math.random() * 5,
      rotation: Math.random() * Math.PI,
      spin: (Math.random() - 0.5) * 0.22,
      shape: Math.random() > 0.55 ? 'square' : 'spark'
    });
  }
  if (particles.length > 90) particles.splice(0, particles.length - 90);
  spawnScreenParticles(Math.max(12, Math.round(count * 0.55)), color);
}

function spawnFloatingText(x, text, color = '#252b45', size = 17) {
  floatingTexts.push({ x, y: 76, text, color, size, life: 1 });
  if (floatingTexts.length > 12) floatingTexts.shift();
}

function updateParticles(dt) {
  const step = Math.min(2, dt / 16.67);
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx * step;
    p.y += p.vy * step;
    p.vx *= Math.pow(0.985, step);
    p.vy = p.vy * Math.pow(0.99, step) + 0.13 * step;
    p.rotation += p.spin * step;
    p.life -= dt * (p.shape === 'spark' ? 0.00125 : 0.00105);
    if (p.life <= 0) particles.splice(i, 1);
  }
  for (let i = floatingTexts.length - 1; i >= 0; i--) {
    const t = floatingTexts[i];
    t.y -= dt * 0.035;
    t.life -= dt * 0.00135;
    if (t.life <= 0) floatingTexts.splice(i, 1);
  }
}

function draw() {
  ctx.clearRect(0, 0, W, H);

  // Background
  ctx.fillStyle = '#fff9ef';
  ctx.fillRect(0, 0, W, H);

  // Grid lines
  ctx.strokeStyle = '#e7dfd2';
  ctx.lineWidth = 1;
  for (let x = 0; x <= W; x += 40) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
    ctx.stroke();
  }

  const accent = comboColor();

  // Target zone
  // Trois zones lisibles : touché (vert), presque (bleu), parfait (violet).
  ctx.globalAlpha = 0.18;
  ctx.fillStyle = '#b9ed65';
  ctx.fillRect(target.x, 35, target.w, 110);
  const centerX = target.x + target.w / 2;
  const perfectHalf = target.w * 0.18;
  const nearHalf = target.w * 0.32;
  ctx.fillStyle = '#8eb8ff';
  ctx.fillRect(centerX - nearHalf, 35, nearHalf - perfectHalf, 110);
  ctx.fillRect(centerX + perfectHalf, 35, nearHalf - perfectHalf, 110);
  ctx.globalAlpha = 0.48;
  ctx.fillStyle = '#b7a0f4';
  ctx.fillRect(centerX - perfectHalf, 35, perfectHalf * 2, 110);
  ctx.globalAlpha = 1;
  ctx.strokeStyle = '#8a6bd6';
  ctx.lineWidth = 2;
  ctx.setLineDash([4, 4]);
  [centerX - nearHalf, centerX - perfectHalf, centerX + perfectHalf, centerX + nearHalf].forEach(x => {
    ctx.beginPath(); ctx.moveTo(x, 35); ctx.lineTo(x, 145); ctx.stroke();
  });
  ctx.setLineDash([]);
  ctx.fillStyle = accent;
  ctx.fillRect(target.x, 35, 2, 110);
  ctx.fillRect(target.x + target.w - 2, 35, 2, 110);

  // Center line
  ctx.fillStyle = '#e9e2d7';
  ctx.fillRect(0, 87, W, 6);

  // Cursor bar
  ctx.fillStyle = accent;
  ctx.shadowBlur = 0;
  ctx.fillRect(pos - 3, 58, 6, 64);

  // Cursor head
  ctx.beginPath();
  ctx.arc(pos, 90, 7, 0, Math.PI * 2);
  ctx.fillStyle = '#ff8c83';
  ctx.fill();

  // STOP label
  ctx.fillStyle = '#777b91';
  ctx.font = '10px monospace';
  ctx.fillText('STOP', target.x + target.w / 2 - 13, 25);

  // Particules lumineuses avec traînées et formes variées
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (const p of particles) {
    const alpha = Math.max(0, p.life);
    const radius = Math.max(0.5, p.size * alpha);
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = p.color;
    ctx.fillStyle = p.color;

    ctx.lineWidth = Math.max(1, radius * 0.65);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x - p.vx * 2.5, p.y - p.vy * 2.5);
    ctx.stroke();
    if (p.shape === 'square') {
      ctx.fillRect(p.x - radius, p.y - radius, radius * 2, radius * 2);
    } else {
      ctx.beginPath();
      ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
  ctx.globalAlpha = 1;

  // Points flottants et messages de précision
  for (const t of floatingTexts) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, t.life);
    ctx.fillStyle = t.color;
    ctx.font = '900 ' + t.size + 'px Manrope, system-ui, sans-serif';
    ctx.textAlign = 'center';

    ctx.fillText(t.text, t.x, t.y);
    ctx.restore();
  }

  // Hit flash overlay
  if (hitFlash > 0) {
    ctx.fillStyle = `rgba(255, 80, 80, ${hitFlash * 0.25})`;
    ctx.fillRect(0, 0, W, H);
  }
}

function updateLives() {
  livesEl.replaceChildren();
  for (let i = 0; i < modes[mode].lives; i++) {
    const dot = document.createElement('i');
    if (i >= lives) dot.className = 'off';
    livesEl.appendChild(dot);
  }
  livesEl.setAttribute('aria-label', lives + ' vies restantes');
}

function chooseMode(next) {
  if (!modes[next] || state === 'running') return;
  mode = next;
  document.querySelectorAll('.mode-option').forEach(b =>
    b.classList.toggle('selected', b.dataset.mode === mode)
  );
  modeRibbon.firstChild.textContent = 'MODE ' + modes[mode].name + ' ';
  lives = modes[mode].lives;
  best = Number(bestScores[mode]) || 0;
  bestEl.textContent = String(best);
  $('home-record').textContent = 'RECORD ' + modes[mode].name + ' : ' + best;
  updateLives();
  draw();
}

function reset() {
  cancelAnimationFrame(raf);
  clearComboVisual();
  particles = [];
  floatingTexts = [];
  clearScreenFx();
  hitFlash = 0;
  state = 'ready';
  score = 0;
  level = 1;
  lives = modes[mode].lives;
  pos = 12;
  dir = 1;
  combo = 0;
  bestCombo = 0;
  perfects = 0;
  scoreEl.textContent = '0';
  levelEl.textContent = '1';
  comboEl.textContent = 'COMBO ×1';
  bestComboEl.textContent = '0';
  perfectEl.textContent = '0';
  updateLives();
  zone();
  draw();
  sharePanel.hidden = true;
  hint.textContent = 'APPUIE POUR COMMENCER';
  feedback.textContent = 'Prêt à relever le défi ?';
  playBtn.hidden = false;
  playBtn.innerHTML = 'JOUER <span>↗</span>';
}

function start() {
  if (state === 'running' || !$('pixel-understood').checked) return;
  clearComboVisual();
  particles = [];
  clearScreenFx();
  hitFlash = 0;
  score = 0;
  level = 1;
  lives = modes[mode].lives;
  pos = 12;
  dir = 1;
  combo = 0;
  bestCombo = 0;
  perfects = 0;
  scoreEl.textContent = '0';
  levelEl.textContent = '1';
  comboEl.textContent = 'COMBO ×1';
  bestComboEl.textContent = '0';
  perfectEl.textContent = '0';
  updateLives();
  zone();
  sharePanel.hidden = true;
  state = 'running';
  hint.textContent = 'TAPE AU BON MOMENT';
  feedback.textContent = 'Concentre-toi…';
  playBtn.hidden = true;
  last = performance.now();
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(loop);
  beep(440, 0.08);
  vibrate(8);
}

function loop(now) {
  if (state !== 'running') return;
  const dt = Math.min(40, Math.max(0, now - last));
  last = now;

  // Speed increases more smoothly
  const speed = (145 + level * 19.5) * modes[mode].speed;
  pos += dir * speed * dt / 1000;

  if (pos > W - 12) {
    pos = W - 12;
    dir = -1;
  } else if (pos < 12) {
    pos = 12;
    dir = 1;
  }

  updateParticles(dt);
  drawScreenFx(dt);
  if (hitFlash > 0) hitFlash = Math.max(0, hitFlash - dt * 0.004);

  draw();
  raf = requestAnimationFrame(loop);
}

function finish() {
  state = 'over';
  clearScreenFx();
  cancelAnimationFrame(raf);
  hint.textContent = 'PARTIE TERMINÉE';

  const newRecord = saveBest();
  feedback.textContent = 'Score : ' + score + ' · ' + (newRecord ? 'NOUVEAU RECORD !' : 'Bien tenté !');
  $('result-title').textContent = newRecord ? 'NOUVEAU RECORD !' : 'Tu peux faire mieux ?';
  $('result-detail').textContent = score + ' points · niveau ' + level + ' · ' + perfects + ' précision(s) parfaite(s).';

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
  if (stats.games + 1 >= 50) earned.push('habitue');
  if (stats.total + score >= 50000) earned.push('collectionneur');
  earned.forEach(id => { stats.badges[id] = (Number(stats.badges[id]) || 0) + 1; });
  renderTrophies();

  const badgeNames = Object.fromEntries(trophyDefinitions.map(b => [b.id, b.icon + ' ' + b.name]));
  $('achievement').textContent = earned.length
    ? 'BADGES : ' + earned.map(id => badgeNames[id]).join(' · ')
    : 'Continue : tes premiers badges sont à portée !';

  stats.games++;
  stats.total += score;
  stats.perfects += perfects;

  const wasDone = dailyDone;
  if (score >= 500) dailyDone = true;
  if (!wasDone && dailyDone) showToast('Objectif du jour validé ! 🏆');

  persist();
  sharePanel.hidden = false;
  playBtn.hidden = false;
  playBtn.innerHTML = 'REJOUER <span>↻</span>';
}

function tap() {
  if (state !== 'running') return;

  // Retour haptique léger à chaque pression pendant la partie.
  vibrate(12);

  const center = target.x + target.w / 2;
  const dist = Math.abs(pos - center);
  const half = target.w / 2;

  if (pos >= target.x && pos <= target.x + target.w) {
    // Hit!
    const perfect = dist <= target.w * 0.18;
    const nearPerfect = dist <= target.w * 0.32;

    combo++;
    bestCombo = Math.max(bestCombo, combo);
    if (combo % 5 === 0) comboMilestone();

    // Better scoring based on precision
    const multiplier = 1 + Math.floor(combo / 3) * 0.5;
    let base = Math.max(12, Math.round(110 - (dist / half) * 55));

    if (perfect) {
      base += 60;
      perfects++;
      spawnParticles(pos, 28);
      spawnFloatingText(pos, 'PARFAIT +' + Math.round(base * multiplier), '#668d35', 16);
    } else if (nearPerfect) {
      base += 25;
      spawnParticles(pos, 16, '#8eb8ff');
      spawnFloatingText(pos, 'PRESQUE !', '#5876bd', 14);
    } else {
      spawnParticles(pos, 10, '#b9ed65');
      spawnFloatingText(pos, 'TOUCHÉ', '#668d35', 13);
    }

    const points = Math.round(base * multiplier);
    if (!perfect && !nearPerfect) spawnFloatingText(pos, '+' + points, '#668d35', 15);
    score += points;
    level++;

    scoreEl.textContent = String(score);
    levelEl.textContent = String(level);
    comboEl.textContent = 'COMBO ×' + combo;
    bestComboEl.textContent = String(bestCombo);
    perfectEl.textContent = String(perfects);

    if (perfect) {
      feedback.textContent = '💎 PARFAIT ! +' + points + ' PTS';
      beep(880, 0.13, 'triangle', 0.055);
    } else if (nearPerfect) {
      feedback.textContent = '✨ PRESQUE ! +' + points + ' PTS';
      beep(720, 0.09, 'sine', 0.04);
    } else if (combo >= 3) {
      feedback.textContent = '🔥 COMBO ×' + multiplier + ' · +' + points + ' PTS';
      beep(560, 0.07, 'sine', 0.035);
    } else {
      feedback.textContent = 'BIEN JOUÉ ! +' + points + ' PTS';
      beep(520, 0.07, 'sine', 0.03);
    }

    if (score >= 500 && !dailyDone) {
      $('daily-mission').classList.add('mission-done');
    }

    zone();
  } else {
    // Miss
    lives--;
    combo = 0;
    clearComboVisual();
    comboEl.textContent = 'COMBO ×1';
    updateLives();

    hitFlash = 1;
    spawnParticles(pos, 14, '#ff5555');
    spawnFloatingText(pos, 'RATÉ !', '#d94a4a', 18);
    arena.classList.remove('hit-flash');
    arena.classList.remove('arena-shake');
    void arena.offsetWidth;
    arena.classList.add('arena-shake');
    setTimeout(() => arena.classList.remove('arena-shake'), 260);
    void arena.offsetWidth;
    arena.classList.add('hit-flash');

    feedback.textContent = 'RATÉ ! Encore ' + lives + ' vie(s).';
    beep(150, 0.16, 'sawtooth', 0.045);
    if (lives <= 0) {
      finish();
      return;
    }
    zone();
  }

  drawScreenFx(16);
  draw();
}

// Generate a nice shareable score card
function generateScoreCard() {
  const card = document.createElement('canvas');
  card.width = 720;
  card.height = 900;
  const c = card.getContext('2d');

  // Background
  const grad = c.createLinearGradient(0, 0, 720, 900);
  grad.addColorStop(0, '#fff8ed');
  grad.addColorStop(0.5, '#f5f0ff');
  grad.addColorStop(1, '#fff0e8');
  c.fillStyle = grad;
  c.fillRect(0, 0, 720, 900);

  // Soft circles
  c.fillStyle = 'rgba(185, 237, 101, 0.15)';
  c.beginPath();
  c.arc(120, 160, 180, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = 'rgba(255, 140, 131, 0.12)';
  c.beginPath();
  c.arc(600, 720, 220, 0, Math.PI * 2);
  c.fill();

  // Brand
  c.fillStyle = '#252b45';
  c.font = '900 28px Manrope, system-ui, sans-serif';
  c.textAlign = 'center';
  c.fillText('PIXEL RUSH', 360, 90);

  // Mode
  c.fillStyle = '#668d35';
  c.font = '700 16px "DM Mono", monospace';
  c.fillText('MODE ' + modes[mode].name, 360, 130);

  // Big score
  c.fillStyle = '#252b45';
  c.font = '900 96px Manrope, system-ui, sans-serif';
  c.fillText(String(score), 360, 280);

  c.fillStyle = '#777b91';
  c.font = '600 22px Manrope, system-ui, sans-serif';
  c.fillText('POINTS', 360, 320);

  // Stats boxes
  const boxY = 380;
  c.fillStyle = '#fffefa';
  c.strokeStyle = '#eadfce';
  c.lineWidth = 2;
  roundRect(c, 80, boxY, 160, 110, 16);
  roundRect(c, 280, boxY, 160, 110, 16);
  roundRect(c, 480, boxY, 160, 110, 16);

  c.fillStyle = '#777b91';
  c.font = '700 13px "DM Mono", monospace';
  c.fillText('NIVEAU', 160, boxY + 35);
  c.fillText('COMBO', 360, boxY + 35);
  c.fillText('PARFAITS', 560, boxY + 35);

  c.fillStyle = '#252b45';
  c.font = '900 36px Manrope, system-ui, sans-serif';
  c.fillText(String(level), 160, boxY + 80);
  c.fillText(String(bestCombo), 360, boxY + 80);
  c.fillText(String(perfects), 560, boxY + 80);

  // Challenge text
  c.fillStyle = '#252b45';
  c.font = '800 26px Manrope, system-ui, sans-serif';
  c.fillText('Tu peux faire mieux ?', 360, 560);

  c.fillStyle = '#777b91';
  c.font = '500 18px Manrope, system-ui, sans-serif';
  c.fillText('Un doigt. Des réflexes. Un record.', 360, 600);

  // CTA
  c.fillStyle = '#b9ed65';
  roundRect(c, 180, 680, 360, 70, 18, true);
  c.fillStyle = '#28331c';
  c.font = '900 22px Manrope, system-ui, sans-serif';
  c.fillText('JOUE MAINTENANT', 360, 725);

  // URL
  c.fillStyle = '#a09baa';
  c.font = '500 16px "DM Mono", monospace';
  c.fillText('ncepp.github.io', 360, 820);

  return card;
}

function roundRect(ctx, x, y, w, h, r, fill = false) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
  if (fill) ctx.fill();
  else ctx.stroke();
}

// Event listeners
backHomeBtn.addEventListener('click', () => {
  reset();
  $('pixel-understood').checked=false;
  playBtn.disabled=true;
  $('pixel-briefing').classList.remove('is-confirmed');
  document.body.removeAttribute('data-combo-tier');
  document.documentElement.style.removeProperty('--combo-color');
  window.dispatchEvent(new CustomEvent('pixelrush-return-home'));
});

const pixelModeBriefs = {
  classic:'Arrête le curseur dans la zone colorée. Trois vies pour trouver le bon timing.',
  rush:'Le curseur accélère fortement et la zone est plus étroite. Une seule erreur peut tout arrêter.',
  endless:'La partie commence plus doucement, avec cinq vies. Tiens le plus longtemps possible.'
};
window.addEventListener('pixelrush-mode-selected', event => {
  const next=event.detail && event.detail.mode;
  if(!modes[next])return;
  chooseMode(next);
  reset();
  $('pixel-briefing-title').textContent='MODE '+modes[next].name;
  $('pixel-briefing-description').textContent=pixelModeBriefs[next];
  $('pixel-understood').checked=false;
  $('pixel-briefing').classList.remove('is-confirmed');
  playBtn.disabled=true;
  $('home').setAttribute('aria-hidden','true');
  $('main-game-screen').setAttribute('aria-hidden','false');
});
$('pixel-understood').addEventListener('change',()=>{
  const understood=$('pixel-understood').checked;
  playBtn.disabled=!understood;
  $('pixel-briefing').classList.toggle('is-confirmed',understood);
  if(understood) playBtn.innerHTML='JOUER <span>↗</span>';
});

const trophyDefinitions = [{"id":"centenaire","icon":"🔥","name":"Échauffement","desc":"500 points en une partie.","rarity":"Commun"},{"id":"serie5","icon":"🎯","name":"En rythme","desc":"Combo de 8.","rarity":"Commun"},{"id":"lynx","icon":"💎","name":"Œil de lynx","desc":"10 parfaits en une partie.","rarity":"Peu commun"},{"id":"machine","icon":"⚡","name":"Machine de guerre","desc":"2 500 points en une partie.","rarity":"Rare"},{"id":"habitue","icon":"🎮","name":"Habitué","desc":"Termine 50 parties.","rarity":"Peu commun"},{"id":"precision","icon":"🔮","name":"Précision","desc":"1 500 points et 8 parfaits.","rarity":"Rare"},{"id":"serie10","icon":"🔥","name":"Sans faute","desc":"Combo de 15.","rarity":"Épique"},{"id":"laser","icon":"👁️","name":"Vision laser","desc":"25 parfaits en une partie.","rarity":"Épique"},{"id":"collectionneur","icon":"🏅","name":"Collectionneur","desc":"50 000 points cumulés.","rarity":"Épique"},{"id":"combo20","icon":"☄️","name":"Déchaîné","desc":"Combo de 20.","rarity":"Légendaire"},{"id":"maitre","icon":"💠","name":"Maître du timing","desc":"3 000 points et 20 parfaits.","rarity":"Légendaire"},{"id":"legende","icon":"👑","name":"Légende","desc":"7 500 points en une partie.","rarity":"Légendaire"},{"id":"mythique","icon":"🌌","name":"Mythique","desc":"10 000 points et combo de 25.","rarity":"Mythique"}];
const miniTrophyDefinitions = [
  {id:'dodge_first',game:'NEON DODGE',icon:'🛸',name:'Premier slalom',desc:'100 points en une partie.',rarity:'Commun'},
  {id:'dodge_collector',game:'NEON DODGE',icon:'💎',name:'Ramasseur d’éclats',desc:'Récupère 10 éclats en une partie.',rarity:'Peu commun'},
  {id:'dodge_survivor',game:'NEON DODGE',icon:'⏱️',name:'Zone de turbulence',desc:'Survis 45 secondes.',rarity:'Rare'},
  {id:'dodge_untouched',game:'NEON DODGE',icon:'🛡️',name:'Sans égratignure',desc:'Survis 30 secondes sans collision.',rarity:'Épique'},
  {id:'dodge_ace',game:'NEON DODGE',icon:'🏁',name:'As du circuit',desc:'Atteins 2 500 points.',rarity:'Légendaire'},
  {id:'dodge_mythic',game:'NEON DODGE',icon:'🌌',name:'Fantôme néon',desc:'Survis 180 secondes et récupère 30 éclats.',rarity:'Mythique'},
  {id:'echo_first',game:'ECHO GRID',icon:'🧠',name:'Écho d’ouverture',desc:'Valide 3 manches en une partie.',rarity:'Commun'},
  {id:'echo_streak',game:'ECHO GRID',icon:'🔁',name:'Mémoire active',desc:'Valide 8 manches en une partie.',rarity:'Peu commun'},
  {id:'echo_flawless',game:'ECHO GRID',icon:'✨',name:'Sans hésitation',desc:'Valide 10 manches sans aucune erreur.',rarity:'Rare'},
  {id:'echo_mirror',game:'ECHO GRID',icon:'🪞',name:'Miroir brisé',desc:'Valide 8 manches en mode Miroir.',rarity:'Épique'},
  {id:'echo_master',game:'ECHO GRID',icon:'📚',name:'Mémoire d’acier',desc:'Valide 15 manches en une partie.',rarity:'Légendaire'},
  {id:'echo_mythic',game:'ECHO GRID',icon:'🌠',name:'Écho absolu',desc:'Valide 20 manches en Miroir sans erreur.',rarity:'Mythique'}
];
const allTrophyDefinitions = [
  ...trophyDefinitions.map(badge=>({...badge,game:'PIXEL RUSH'})),
  ...miniTrophyDefinitions
];
window.PixelRushAwardTrophies = ids => {
  const valid = new Set(allTrophyDefinitions.map(badge=>badge.id));
  const awarded = [...new Set((Array.isArray(ids)?ids:[]).filter(id=>valid.has(id)))];
  awarded.forEach(id=>{stats.badges[id]=(Number(stats.badges[id])||0)+1;});
  if(awarded.length){persist();renderTrophies();}
  return awarded;
};

function renderTrophies() {
  const list = $('trophy-list');
  if (!list) return;
  list.replaceChildren();
  const rarityOrder = ['Commun','Peu commun','Rare','Épique','Légendaire','Mythique'];
  let total = 0;
  let unlockedTypes = 0;
  rarityOrder.forEach(rarity => {
    const group = allTrophyDefinitions.filter(badge => badge.rarity === rarity);
    if (!group.length) return;
    const heading = document.createElement('h3');
    heading.className = 'trophy-rarity-heading';
    heading.dataset.rarity = rarity;
    heading.textContent = rarity;
    list.appendChild(heading);
    group.forEach(badge => {
      const count = Number(stats.badges[badge.id]) || 0;
      total += count;
      if (count > 0) unlockedTypes++;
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
      desc.textContent = badge.game + ' · ' + badge.desc;
      details.append(name, desc);
      const number = document.createElement('span');
      number.className = 'trophy-count';
      number.textContent = '×' + count;
      item.append(icon, details, number);
      list.appendChild(item);
    });
  });
  $('trophies-summary').textContent = total + ' badge' + (total > 1 ? 's' : '') + ' obtenu' + (total > 1 ? 's' : '') + ' · ' + unlockedTypes + '/' + allTrophyDefinitions.length + ' types débloqués';
}
const trophiesBackdrop = $('trophies-backdrop');
$('open-trophies').addEventListener('click', () => {
  renderTrophies();
  trophiesBackdrop.hidden = false;
  $('close-trophies').focus();
});
$('close-trophies').addEventListener('click', () => {
  trophiesBackdrop.hidden = true;
  $('open-trophies').focus();
});
trophiesBackdrop.addEventListener('click', event => {
  if (event.target === trophiesBackdrop) trophiesBackdrop.hidden = true;
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !trophiesBackdrop.hidden) {
    trophiesBackdrop.hidden = true;
    $('open-trophies').focus();
  }
});
renderTrophies();

const settingsBackdrop = $('settings-backdrop');
const settingsSound = $('settings-sound');
const themeSlider = $('theme-slider');
const themeLight = $('theme-light');
const themeDark = $('theme-dark');

function applyTheme() {
  document.body.dataset.theme = theme;
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) metaTheme.content = theme === 'dark' ? '#111522' : '#fff8ed';
  if (themeSlider) {
    themeSlider.value = theme === 'dark' ? '100' : '0';
    themeSlider.setAttribute('aria-valuetext', theme === 'dark' ? 'Mode sombre' : 'Mode clair');
    $('theme-options').dataset.themePosition = theme;
  }
  themeLight.setAttribute('aria-pressed', String(theme === 'light'));
  themeDark.setAttribute('aria-pressed', String(theme === 'dark'));
}

function updateSoundControl() {
  settingsSound.textContent = soundOn ? 'ON' : 'OFF';
  settingsSound.setAttribute('aria-checked', String(soundOn));
}

function closeSettings() {
  settingsBackdrop.hidden = true;
  $('open-settings').focus();
}

$('open-settings').addEventListener('click', () => {
  settingsBackdrop.hidden = false;
  $('close-settings').focus();
});
$('close-settings').addEventListener('click', closeSettings);
settingsBackdrop.addEventListener('click', event => {
  if (event.target === settingsBackdrop) closeSettings();
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !settingsBackdrop.hidden) closeSettings();
});

function setTheme(next) {
  theme = next;
  applyTheme();
  window.dispatchEvent(new Event('pixelrush-theme-change'));
  persist();
}
themeLight.addEventListener('click', () => setTheme('light'));
themeDark.addEventListener('click', () => setTheme('dark'));
themeSlider.addEventListener('pointerdown', event => {
  const bounds = themeSlider.getBoundingClientRect();
  const ratio = bounds.width ? (event.clientX - bounds.left) / bounds.width : 0;
  setTheme(ratio < 0.5 ? 'light' : 'dark');
});
themeSlider.addEventListener('input', () => {
  const position = Number(themeSlider.value);
  if (position <= 40) setTheme('light');
  else if (position >= 60) setTheme('dark');
  else themeSlider.setAttribute('aria-valuetext', theme === 'dark' ? 'Au milieu · mode sombre conservé' : 'Au milieu · mode clair conservé');
});
settingsSound.addEventListener('click', () => {
  soundOn = !soundOn;
  if (soundOn) startMusic(); else stopMusic();
  updateSoundControl();
  persist();
  if (soundOn) beep(660, 0.08);
});

applyTheme();
updateSoundControl();

best = Number(bestScores[mode]) || 0;
$('home-record').textContent = 'RECORD ' + modes[mode].name + ' : ' + best;
bestEl.textContent = String(best);

if (dailyDone) {
  $('daily-mission').classList.add('mission-done');
  $('daily-mission').querySelector('strong').textContent = 'Objectif validé ! Reviens demain.';
}

playBtn.addEventListener('click', () => { if(playBtn.disabled) return; startMusic(); start(); });
arena.addEventListener('pointerdown', event => {
  if (event.isPrimary === false || event.button !== 0) return;
  event.preventDefault();
  tap();
});

shareBtn.addEventListener('click', async () => {
  const message = 'J’ai fait ' + score + ' points sur PIXEL RUSH ⚡ Mode ' + modes[mode].name + '. Tu peux faire mieux ? ' + location.href;

  // Try to share image first
  try {
    const card = generateScoreCard();
    const blob = await new Promise(resolve => card.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('La carte de score ne peut pas être générée.');
    const file = new File([blob], 'pixel-rush-score.png', { type: 'image/png' });

    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({
        title: 'PIXEL RUSH',
        text: message,
        files: [file]
      });
      return;
    }
  } catch (e) {
    // fallback below
  }

  // Classic share
  if (navigator.share) {
    try {
      await navigator.share({ title: 'PIXEL RUSH', text: message });
    } catch (error) {
      if (error.name !== 'AbortError') showToast('Partage indisponible pour le moment.');
    }
  } else if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(message);
      showToast('Défi copié ! Envoie-le à tes amis.');
    } catch (error) {
      showToast('Impossible de copier le partage.');
    }
  } else {
    showToast(message);
  }
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) stopMusic();
  else if (soundOn && document.body.classList.contains('game-active')) startMusic();
  if (document.hidden && state === 'running') {
    state = 'paused';
    cancelAnimationFrame(raf);
    feedback.textContent = 'Partie en pause';
    hint.textContent = 'RETOURNE DANS LE JEU POUR REPRENDRE';
  } else if (!document.hidden && state === 'paused') {
    state = 'running';
    hint.textContent = 'TAPE AU BON MOMENT';
    last = performance.now();
    raf = requestAnimationFrame(loop);
  }
});

window.addEventListener('pagehide', () => { cancelAnimationFrame(raf); stopMusic(); });

chooseMode('classic');
reset();
})();