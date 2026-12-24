(()=>{
'use strict';

const $ = id => document.getElementById(id);
const required = ['mini-screen','mini-title','mini-desc','mini-score','mini-middle-label','mini-middle','mini-best','mini-status','mini-start','mini-back','dodge-view','dodge-canvas','echo-view','echo-grid','home-game-select','home-mode-select','home-mode-list','home-mode-title','mode-back','mini-understood','mini-mode-name','mini-mode-description'];
if (required.some(id => !$(id))) return;

const STORE_KEY = 'pixelrush-arcade-v1';
const MAIN_STORE_KEY = 'pixelrush-v3';
const COLORS = ['#b9ed65','#8eb8ff','#b7a0f4','#ff8c83','#ffd06e','#69d9c8','#f39bc7','#a8a0ff','#8bd2ef'];
const NOTES = [392,440,523,587,659,784,880,988,1047];
const dodgeCanvas = $('dodge-canvas');
const dodgeCtx = dodgeCanvas.getContext('2d', {alpha:false});
const echoPads = Array.from($('echo-grid').querySelectorAll('[data-cell]'));
const miniScreen = $('mini-screen');
const startButton = $('mini-start');

const GAMES = {
  dodge: {
    title:'NEON DODGE',
    eyebrow:'ARCADE · AGILITÉ',
    description:'Change de voie, évite les blocs et récupère les éclats. Chaque seconde rend le circuit plus dangereux.',
    modes:{
      classic:{label:'CLASSIQUE',desc:'3 vies · difficulté progressive',brief:'Évite les obstacles rouges et récupère les éclats dorés. Tu as trois vies.',lives:3,speed:1,spawn:980,multi:.18,scoreRate:1.5},
      rush:{label:'RUSH',desc:'1 vie · vagues rapides',brief:'Une seule vie, des vagues rapprochées et une vitesse élevée. Chaque éclat compte.',lives:1,speed:1.42,spawn:700,multi:.48,scoreRate:2.1},
      endurance:{label:'ENDURANCE',desc:'5 vies · départ plus calme',brief:'Commence doucement avec cinq vies. La vitesse augmente au fil du parcours.',lives:5,speed:.82,spawn:1120,multi:.12,scoreRate:1.25}
    }
  },
  echo:{
    title:'ECHO GRID',
    eyebrow:'ARCADE · MÉMOIRE',
    description:'Observe les cases qui s’illuminent, puis reproduis la séquence sans te tromper.',
    modes:{
      classic:{label:'CLASSIQUE',desc:'3 erreurs autorisées · séquence qui grandit',brief:'Observe les cases qui s’allument puis reproduis exactement le même ordre. Trois erreurs sont autorisées.',lives:3,length:3,reverse:false,seconds:0,penalty:0,bonus:0},
      sprint:{label:'SPRINT',desc:'45 secondes · chaque manche gagnée donne du temps',brief:'Enchaîne les séquences pendant 45 secondes. Une erreur retire 5 secondes ; une manche réussie en ajoute 4.',lives:99,length:3,reverse:false,seconds:45,penalty:5,bonus:4},
      reverse:{label:'MIROIR',desc:'1 erreur · reproduis chaque séquence à l’envers',brief:'Observe la séquence dans son ordre normal, puis reproduis-la en commençant par la dernière case. Une seule erreur est autorisée.',lives:1,length:4,reverse:true,seconds:0,penalty:0,bonus:0}
    }
  }
};

let store = loadStore();
let gameId = 'dodge';
let selectedGameId = 'pixel';
let modeId = 'classic';
let state = null;
let phase = 'idle';
let phaseBeforePause = 'idle';
let sessionId = 0;
let rafId = 0;
let lastFrame = 0;
let timeoutIds = new Set();
let echoInterval = 0;
let audioContext = null;
let pointerStart = null;
let lastLauncher = null;
let viewTimer = 0;

function loadStore(){
  try{
    const raw = JSON.parse(localStorage.getItem(STORE_KEY) || '{}');
    const records = raw && raw.records && typeof raw.records === 'object' ? raw.records : {};
    const clean = {};
    Object.keys(records).forEach(key=>{
      const value = Number(records[key]);
      if(Number.isFinite(value) && value >= 0) clean[key] = Math.floor(value);
    });
    return {version:1,records:clean};
  }catch(error){ return {version:1,records:{}}; }
}

function persistStore(){
  try{ localStorage.setItem(STORE_KEY,JSON.stringify(store)); }catch(error){}
}

function readSoundPreference(){
  try{
    const saved = JSON.parse(localStorage.getItem(MAIN_STORE_KEY) || '{}');
    return !saved || saved.soundOn !== false;
  }catch(error){ return true; }
}

function playTone(freq,duration=.07){
  if(!readSoundPreference()) return;
  try{
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if(!AudioCtor) return;
    audioContext = audioContext || new AudioCtor();
    if(audioContext.state === 'suspended') audioContext.resume();
    const osc = audioContext.createOscillator();
    const gain = audioContext.createGain();
    const now = audioContext.currentTime;
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq,now);
    gain.gain.setValueAtTime(.0001,now);
    gain.gain.exponentialRampToValueAtTime(.035,now+.012);
    gain.gain.exponentialRampToValueAtTime(.0001,now+duration);
    osc.connect(gain); gain.connect(audioContext.destination);
    osc.start(now); osc.stop(now+duration+.02);
  }catch(error){}
}

function vibrate(pattern=10){
  try{ if(navigator.vibrate) navigator.vibrate(pattern); }catch(error){}
}

function recordKey(){ return gameId+':'+modeId; }
function bestScore(){ return Number(store.records[recordKey()]) || 0; }

function saveRecord(value){
  const score = Math.max(0,Math.floor(Number(value) || 0));
  const previous = bestScore();
  if(score > previous){
    store.records[recordKey()] = score;
    persistStore();
    $('mini-best').textContent = String(score);
    return true;
  }
  return false;
}

function clearTimeouts(){
  timeoutIds.forEach(id=>clearTimeout(id));
  timeoutIds.clear();
}

function clearScheduled(){
  clearTimeouts();
  if(echoInterval){ clearInterval(echoInterval); echoInterval = 0; }
}

function schedule(callback,delay){
  const token = sessionId;
  const id = setTimeout(()=>{
    timeoutIds.delete(id);
    if(token === sessionId && phase !== 'over' && phase !== 'idle' && phase !== 'paused') callback();
  },Math.max(0,delay));
  timeoutIds.add(id);
  return id;
}

function stopSession(){
  sessionId++;
  clearScheduled();
  if(rafId) cancelAnimationFrame(rafId);
  rafId = 0;
  pointerStart = null;
  phase = 'idle';
  phaseBeforePause = 'idle';
  state = null;
  clearPadFeedback();
}

function setStatus(message){
  $('mini-status').textContent = message;
}

function setStartButton(label,hidden){
  startButton.textContent = label;
  startButton.hidden = !!hidden;
}

function updateHud(score,middleLabel,middle){
  $('mini-score').textContent = String(Math.max(0,Math.floor(score || 0)));
  $('mini-middle-label').textContent = middleLabel;
  $('mini-middle').textContent = String(middle);
  $('mini-best').textContent = String(bestScore());
}

const PIXEL_GAME = {
  title:'PIXEL RUSH',
  description:'Un jeu de timing où chaque milliseconde compte.',
  modes:{
    classic:{label:'CLASSIQUE',desc:'3 vies · rythme équilibré',brief:'Arrête le curseur dans la zone colorée. Trois vies pour trouver le bon timing.'},
    rush:{label:'RUSH',desc:'1 vie · vitesse extrême',brief:'Le curseur accélère fortement et la zone est plus étroite. Une seule erreur peut tout arrêter.'},
    endless:{label:'ENDURANCE',desc:'5 vies · progression longue',brief:'La partie commence plus doucement, avec cinq vies. Tiens le plus longtemps possible.'}
  }
};
const gameCatalog = {pixel:PIXEL_GAME,dodge:GAMES.dodge,echo:GAMES.echo};

function switchHomeView(from,to,direction){
  if(viewTimer) window.clearTimeout(viewTimer);
  const outgoing=$(from),incoming=$(to);
  if(!outgoing||!incoming||outgoing===incoming)return;
  outgoing.hidden=false;
  outgoing.classList.remove('view-enter-left','view-enter-right','view-leave-left','view-leave-right');
  incoming.hidden=true;
  incoming.classList.remove('view-enter-left','view-enter-right','view-leave-left','view-leave-right');
  outgoing.classList.add(direction==='forward'?'view-leave-left':'view-leave-right');
  viewTimer=window.setTimeout(()=>{
    outgoing.hidden=true;
    outgoing.classList.remove('view-leave-left','view-leave-right');
    incoming.hidden=false;
    incoming.classList.remove('view-enter-left','view-enter-right');
    void incoming.offsetWidth;
    incoming.classList.add(direction==='forward'?'view-enter-right':'view-enter-left');
    viewTimer=window.setTimeout(()=>{
      incoming.classList.remove('view-enter-left','view-enter-right');
      viewTimer=0;
    },360);
  },260);
}
function renderHomeModes(nextGame){
  if(viewTimer) window.clearTimeout(viewTimer);
  selectedGameId=nextGame;
  const config=gameCatalog[nextGame];
  if(!config)return;
  $('home-mode-title').textContent=config.title;
  $('home-mode-desc').textContent=config.description||config.eyebrow;
  const list=$('home-mode-list');
  list.replaceChildren();
  Object.entries(config.modes).forEach(([id,mode])=>{
    const button=document.createElement('button');
    button.type='button';
    button.className='home-mode-option';
    const copy=document.createElement('span');
    copy.className='home-mode-copy';
    const strong=document.createElement('strong');
    strong.textContent=mode.label;
    const small=document.createElement('small');
    small.textContent=mode.desc;
    copy.append(strong,small);
    const arrow=document.createElement('span');
    arrow.className='home-mode-arrow';
    arrow.textContent='↗';
    button.append(copy,arrow);
    button.addEventListener('click',()=>openSelectedGame(nextGame,id));
    list.appendChild(button);
  });
  switchHomeView('home-game-select','home-mode-select','forward');
}
function showHomeGames(){
  switchHomeView('home-mode-select','home-game-select','back');
  $('home').setAttribute('aria-hidden','false');
  $('main-game-screen').setAttribute('aria-hidden','true');
  miniScreen.hidden=true;
  miniScreen.setAttribute('aria-hidden','true');
  document.body.classList.remove('game-active','mini-active');
  window.scrollTo({top:0,behavior:'auto'});
}
function openSelectedGame(nextGame,nextMode){
  if(!gameCatalog[nextGame]||!gameCatalog[nextGame].modes[nextMode])return;
  stopSession();
  modeId=nextMode;
  $('home').setAttribute('aria-hidden','true');
  $('main-game-screen').setAttribute('aria-hidden','true');
  if(nextGame==='pixel'){
    document.body.classList.remove('mini-active');
    miniScreen.hidden=true;
    document.body.classList.add('game-active');
    $('main-game-screen').setAttribute('aria-hidden','false');
    window.dispatchEvent(new CustomEvent('pixelrush-mode-selected',{detail:{mode:nextMode}}));
  }else{
    gameId=nextGame;
    document.body.classList.remove('game-active');
    document.body.classList.add('mini-active');
    miniScreen.hidden=false;
    miniScreen.setAttribute('aria-hidden','false');
    updateGameChrome();
    $('mini-back').focus();
  }
  window.scrollTo({top:0,behavior:'auto'});
}

function chooseGame(nextGame){
  if(!gameCatalog[nextGame])return;
  stopSession();
  renderHomeModes(nextGame);
}

function updateGameChrome(){
  const config = GAMES[gameId];
  $('mini-title').textContent = config.title;
  $('mini-eyebrow').textContent = config.eyebrow;
  $('mini-desc').textContent = config.description;
  $('dodge-view').hidden = gameId !== 'dodge';
  $('echo-view').hidden = gameId !== 'echo';
  $('mini-mode-name').textContent='MODE '+config.modes[modeId].label;
  $('mini-mode-description').textContent=config.modes[modeId].brief;
  $('mini-understood').checked=false;
  $('mini-briefing').classList.remove('is-confirmed');
  startButton.disabled=true;
  startButton.textContent='COMPRIS ! POUR JOUER';
  updateHud(0,gameId==='dodge'?'VIES':'MANCHE',gameId==='dodge'?'● ● ●':'0');
  $('mini-best').textContent = String(bestScore());
  setStatus(gameId==='dodge'?'Prêt ? Après confirmation, esquive les obstacles.':'Prêt ? Après confirmation, observe la séquence.');
  setStartButton('JOUER ↗',false);
  echoPads.forEach(pad=>{pad.disabled=true;pad.classList.remove('active');});
  drawDodge();
}

function leaveMiniGames(){
  stopSession();
  showHomeGames();
  if(lastLauncher && lastLauncher.isConnected) lastLauncher.focus();
}

window.addEventListener('pixelrush-return-home',showHomeGames);

function startGame(){
  if(phase==='paused'){ resumeGame(); return; }
  stopSession();
  sessionId++;
  const config = GAMES[gameId].modes[modeId];
  state = gameId==='dodge' ? makeDodgeState(config) : makeEchoState(config);
  if(gameId==='dodge') startDodge();
  else startEcho();
}

function makeDodgeState(config){
  return {
    score:0,elapsed:0,lives:config.lives,playerLane:1,objects:[],
    spawnClock:0,invulnerable:0,gems:0,combo:0,flash:0,hits:0
  };
}

function startDodge(){
  phase = 'running';
  lastFrame = performance.now();
  setStartButton('RECOMMENCER',true);
  setStatus('Esquive les blocs rouges et récupère les éclats dorés.');
  updateDodgeHud();
  drawDodge();
  rafId = requestAnimationFrame(dodgeLoop);
  playTone(523,.1);
}

function updateDodgeHud(){
  if(!state) return;
  const total = GAMES.dodge.modes[modeId].lives;
  const dots = Array.from({length:total},(_,i)=>i<state.lives?'●':'○').join(' ');
  updateHud(state.score,'VIES',dots);
}

function moveDodge(direction){
  if(gameId!=='dodge' || phase!=='running' || !state) return;
  const next = Math.max(0,Math.min(2,state.playerLane+direction));
  if(next!==state.playerLane){
    state.playerLane = next;
    playTone(direction<0?440:587,.045);
    vibrate(7);
    drawDodge();
  }
}

function spawnWave(){
  const config = GAMES.dodge.modes[modeId];
  const lanes = [0,1,2];
  for(let i=lanes.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[lanes[i],lanes[j]]=[lanes[j],lanes[i]];}
  const count = Math.random()<config.multi ? 2 : 1;
  const blocked = lanes.slice(0,count);
  blocked.forEach(lane=>state.objects.push({lane,y:-34,type:'hazard',size:24}));
  if(Math.random()<.38){
    const safeLanes = [0,1,2].filter(lane=>!blocked.includes(lane));
    if(safeLanes.length){
      const lane = safeLanes[Math.floor(Math.random()*safeLanes.length)];
      state.objects.push({lane,y:-56,type:'gem',size:17});
    }
  }
}

function dodgeLoop(now){
  if(phase!=='running' || !state) return;
  const dt = Math.min(40,Math.max(0,now-lastFrame));
  lastFrame = now;
  const config = GAMES.dodge.modes[modeId];
  state.elapsed += dt/1000;
  state.score = Math.floor(state.elapsed*config.scoreRate + state.gems*12);
  state.invulnerable = Math.max(0,state.invulnerable-dt);
  state.flash = Math.max(0,state.flash-dt);
  const difficulty = 1 + Math.min(1.45,state.elapsed/48);
  const speed = 195*config.speed*difficulty;
  const interval = Math.max(390,config.spawn-state.elapsed*4.2);
  state.spawnClock += dt;
  if(state.spawnClock>=interval){
    state.spawnClock %= interval;
    spawnWave();
  }

  const playerY = 468;
  for(let i=state.objects.length-1;i>=0;i--){
    const object = state.objects[i];
    object.y += speed*dt/1000;
    if(object.y > playerY-22 && object.y < playerY+22 && object.lane===state.playerLane){
      if(object.type==='gem'){
        state.gems++;
        state.score = Math.floor(state.elapsed*config.scoreRate + state.gems*12);
        playTone(880,.09);
        vibrate(9);
      }else if(state.invulnerable<=0){
        state.lives--;
        state.hits++;
        state.invulnerable = 850;
        state.flash = 250;
        state.combo = 0;
        playTone(165,.16);
        vibrate([25,35,25]);
        if(state.lives<=0){
          state.objects.splice(i,1);
          finishMiniGame('Circuit terminé', 'Score : '+state.score+' · '+Math.floor(state.elapsed)+' secondes · '+state.gems+' éclat(s) récupéré(s).');
          return;
        }
      }
      state.objects.splice(i,1);
      continue;
    }
    if(object.y > 590) state.objects.splice(i,1);
  }
  state.score = Math.floor(state.elapsed*config.scoreRate + state.gems*12);
  updateDodgeHud();
  drawDodge();
  rafId = requestAnimationFrame(dodgeLoop);
}

function roundedRect(ctx,x,y,w,h,r){
  const radius = Math.min(r,w/2,h/2);
  ctx.beginPath();
  ctx.moveTo(x+radius,y);
  ctx.arcTo(x+w,y,x+w,y+h,radius);
  ctx.arcTo(x+w,y+h,x,y+h,radius);
  ctx.arcTo(x,y+h,x,y,radius);
  ctx.arcTo(x,y,x+w,y,radius);
  ctx.closePath();
}

function drawDodge(){
  if(!dodgeCtx) return;
  const c = dodgeCtx;
  const dark = document.body.dataset.theme==='dark';
  const bg = dark?'#171d2b':'#fff9ef';
  c.clearRect(0,0,480,560);
  c.fillStyle=bg;c.fillRect(0,0,480,560);
  c.fillStyle=dark?'#202a3d':'#f6f0e5';
  c.fillRect(22,0,436,560);
  for(let i=1;i<3;i++){
    c.strokeStyle=dark?'#3b465c':'#dfd6c8';
    c.lineWidth=2;c.setLineDash([9,12]);
    c.beginPath();c.moveTo(22+i*145,0);c.lineTo(22+i*145,560);c.stroke();
  }
  c.setLineDash([]);
  const elapsed = state?state.elapsed:0;
  const offset = (elapsed*42)%54;
  c.strokeStyle=dark?'#303a50':'#e9dfd0';
  c.lineWidth=1;
  for(let y=-54+offset;y<560;y+=54){
    c.beginPath();c.moveTo(24,y);c.lineTo(456,y);c.stroke();
  }
  if(state){
    state.objects.forEach(object=>{
      const x = 22+object.lane*145+72.5;
      if(object.type==='hazard'){
        c.save();c.translate(x,object.y);c.rotate(Math.PI/4);
        roundedRect(c,-12,-12,24,24,5);
        c.fillStyle='#ff8c83';c.fill();
        c.strokeStyle='#c95461';c.lineWidth=2;c.stroke();
        c.restore();
      }else{
        c.save();c.translate(x,object.y);c.rotate(Math.PI/4);
        c.fillStyle='#ffd06e';c.fillRect(-8,-8,16,16);
        c.strokeStyle='#bb8734';c.lineWidth=2;c.strokeRect(-8,-8,16,16);
        c.restore();
      }
    });
    const px=22+state.playerLane*145+72.5;
    c.save();
    if(state.invulnerable>0 && Math.floor(state.invulnerable/90)%2===0) c.globalAlpha=.35;
    roundedRect(c,px-22,444,44,48,13);
    c.fillStyle='#b7a0f4';c.fill();
    c.strokeStyle='#7862c2';c.lineWidth=3;c.stroke();
    c.fillStyle='#fff';c.beginPath();c.arc(px,461,5,0,Math.PI*2);c.fill();
    c.restore();
    if(state.flash>0){
      c.fillStyle='rgba(255,80,90,'+(state.flash/250*.18)+')';
      c.fillRect(0,0,480,560);
    }
  }else{
    c.fillStyle=dark?'#eff2fa':'#252b45';
    c.textAlign='center';c.font='900 25px Manrope,system-ui,sans-serif';
    c.fillText('NEON DODGE',240,245);
    c.fillStyle=dark?'#a2abc0':'#777b91';
    c.font='700 12px "DM Mono",monospace';
    c.fillText('GAUCHE · DROITE · SURVIE',240,274);
  }
  c.fillStyle=dark?'#a2abc0':'#93909a';
  c.font='700 10px "DM Mono",monospace';
  c.textAlign='center';
  c.fillText('VOIE 1',94,535);c.fillText('VOIE 2',239,535);c.fillText('VOIE 3',384,535);
}

function makeEchoState(config){
  return {
    score:0,round:1,lives:config.lives,sequence:[],
    inputIndex:0,deadline:config.seconds?Date.now()+config.seconds*1000:0,
    remainingMs:config.seconds*1000,config,totalMistakes:0,cleanRounds:0,roundHadMistake:false
  };
}

function startEcho(){
  phase='showing';
  state.sequence = [];
  for(let i=0;i<state.config.length;i++) state.sequence.push(Math.floor(Math.random()*9));
  setStartButton('RECOMMENCER',true);
  echoPads.forEach(pad=>{pad.disabled=true;pad.classList.remove('active');});
  updateEchoHud();
  setStatus('Observe la séquence…');
  if(state.config.seconds) startEchoClock();
  playEchoSequence();
}

function startEchoClock(){
  if(echoInterval) clearInterval(echoInterval);
  echoInterval = setInterval(()=>{
    if(!state || !state.deadline || phase==='over') return;
    const remaining = Math.max(0,state.deadline-Date.now());
    state.remainingMs = remaining;
    const seconds = Math.ceil(remaining/1000);
    $('mini-middle-label').textContent='TEMPS';
    $('mini-middle').textContent='0:'+String(seconds).padStart(2,'0');
    if(remaining<=0) finishMiniGame('Temps écoulé','Tu as validé '+(state.round-1)+' manche(s).');
  },200);
}

function updateEchoHud(){
  if(!state) return;
  if(state.config.seconds){
    const seconds=Math.max(0,Math.ceil((state.deadline-Date.now())/1000));
    updateHud(state.score,'TEMPS','0:'+String(seconds).padStart(2,'0'));
  }else{
    updateHud(state.score,'VIES',Array.from({length:state.lives},(_,i)=>i<state.lives?'●':'○').join(' '));
  }
}

function clearPadFeedback(){echoPads.forEach(pad=>pad.classList.remove('active','correct','wrong'));}

function flashPad(cell){
  const pad=echoPads[cell];
  if(!pad) return;
  pad.classList.remove('correct','wrong');
  pad.classList.add('active');
  playTone(NOTES[cell],.2);
  schedule(()=>pad.classList.remove('active'),260);
}

function playEchoSequence(){
  if(!state || phase==='over') return;
  clearTimeouts();
  phase='showing';
  state.inputIndex=0;
  echoPads.forEach(pad=>{pad.disabled=true;pad.classList.remove('active','correct','wrong');});
  const order=state.sequence;
  setStatus(state.config.reverse?'Observe la séquence normalement… puis inverse-la.':'Observe bien la séquence.');
  const gap=560;
  order.forEach((cell,index)=>schedule(()=>flashPad(cell),420+index*gap));
  schedule(()=>{
    phase='input';
    echoPads.forEach(pad=>pad.disabled=false);
    setStatus(state.config.reverse?'À toi : commence par la dernière case.':'À toi : reproduis la séquence.');
    updateEchoHud();
  },420+order.length*gap);
}

function handleEchoInput(cell){
  if(gameId!=='echo' || phase!=='input' || !state) return;
  const expectedOrder=state.config.reverse?[...state.sequence].reverse():state.sequence;
  if(cell!==expectedOrder[state.inputIndex]){
    const wrongPad=echoPads[cell];
    if(wrongPad){wrongPad.classList.remove('correct');wrongPad.classList.add('wrong');schedule(()=>wrongPad.classList.remove('wrong'),360);}
    state.totalMistakes++;
    state.roundHadMistake=true;
    playTone(150,.14);
    vibrate([20,25,20]);
    echoPads.forEach(pad=>pad.disabled=true);
    state.lives--;
    if(state.config.seconds){
      state.deadline-=state.config.penalty*1000;
      state.remainingMs=Math.max(0,state.deadline-Date.now());
    }
    updateEchoHud();
    if(state.lives<=0 || (state.config.seconds && state.remainingMs<=0)){
      finishMiniGame('Séquence interrompue','Tu as atteint la manche '+state.round+'.');
      return;
    }
    setStatus(state.config.seconds?'Erreur : '+state.config.penalty+' secondes perdues.':'Oups ! Une vie en moins. Regarde encore.');
    schedule(playEchoSequence,700);
    return;
  }
  const correctPad=echoPads[cell];
  if(correctPad){correctPad.classList.remove('wrong');correctPad.classList.add('correct');schedule(()=>correctPad.classList.remove('correct'),260);}
  playTone(NOTES[cell],.06);
  state.inputIndex++;
  setStatus('VALIDÉ ✓ · '+state.inputIndex+'/'+expectedOrder.length);
  if(state.inputIndex>=expectedOrder.length){
    state.score+=state.sequence.length*10+state.round*5;
    if(!state.roundHadMistake) state.cleanRounds++;
    state.roundHadMistake=false;
    state.round++;
    state.sequence.push(Math.floor(Math.random()*9));
    echoPads.forEach(pad=>pad.disabled=true);
    if(state.config.seconds){
      state.deadline+=state.config.bonus*1000;
      state.remainingMs=state.deadline-Date.now();
    }
    saveRecord(state.score);
    updateEchoHud();
    setStatus('Bien joué ! Manche validée. Prépare-toi…');
    schedule(playEchoSequence,650);
  }
}

function finishMiniGame(title,detail){
  if(phase==='over') return;
  phase='over';
  if(rafId) cancelAnimationFrame(rafId);
  rafId=0;
  clearScheduled();
  const score=state?state.score:0;
  const record=saveRecord(score);
  const rounds=state&&gameId==='echo'?state.round-1:0;
  const earned=[];
  if(gameId==='dodge' && state){
    if(score>=100) earned.push('dodge_first');
    if(state.gems>=10) earned.push('dodge_collector');
    if(state.elapsed>=45) earned.push('dodge_survivor');
    if(state.hits===0 && state.elapsed>=30) earned.push('dodge_untouched');
    if(score>=2500) earned.push('dodge_ace');
    if(state.elapsed>=180 && state.gems>=30) earned.push('dodge_mythic');
  }
  if(gameId==='echo' && state){
    if(rounds>=3) earned.push('echo_first');
    if(rounds>=8) earned.push('echo_streak');
    if(rounds>=10 && state.totalMistakes===0) earned.push('echo_flawless');
    if(modeId==='reverse' && rounds>=8) earned.push('echo_mirror');
    if(rounds>=15) earned.push('echo_master');
    if(modeId==='reverse' && rounds>=20 && state.totalMistakes===0) earned.push('echo_mythic');
  }
  const awarded=earned.length && typeof window.PixelRushAwardTrophies==='function' ? window.PixelRushAwardTrophies(earned) : [];
  const arcadeNames={
    dodge_first:'Premier slalom',dodge_collector:'Ramasseur d’éclats',dodge_survivor:'Zone de turbulence',
    dodge_untouched:'Sans égratignure',dodge_ace:'As du circuit',dodge_mythic:'Fantôme néon',
    echo_first:'Écho d’ouverture',echo_streak:'Mémoire active',echo_flawless:'Sans hésitation',
    echo_mirror:'Miroir brisé',echo_master:'Mémoire d’acier',echo_mythic:'Écho absolu'
  };
  const trophyNotice=awarded.length?' · 🏆 '+awarded.map(id=>arcadeNames[id]).join(', '):'';
  $('mini-status').textContent=title+' — '+detail+(record?' Nouveau record !':'')+trophyNotice;
  if(gameId==='dodge') drawDodge();
  echoPads.forEach(pad=>{pad.disabled=true;pad.classList.remove('active','correct','wrong');});
  setStartButton('REJOUER',false);
  updateHud(score,gameId==='dodge'?'VIES':'MANCHE',gameId==='dodge'?(state?state.lives:0):(state?state.round-1:0));
}

function pauseGame(){
  if(phase!=='running' && phase!=='showing' && phase!=='input') return;
  phaseBeforePause=phase;
  if(gameId==='dodge'){
    if(rafId) cancelAnimationFrame(rafId);
    rafId=0;
  }else{
    if(state && state.config.seconds){
      state.remainingMs=Math.max(0,state.deadline-Date.now());
    }
    clearScheduled();
  }
  if(echoInterval){clearInterval(echoInterval);echoInterval=0;}
  if(gameId==='echo') echoPads.forEach(pad=>{pad.disabled=true;pad.classList.remove('active','correct','wrong');});
  phase='paused';
  setStatus('Partie en pause. Appuie sur REPRENDRE.');
  setStartButton('REPRENDRE',false);
}

function resumeGame(){
  if(phase!=='paused' || !state) return;
  if(gameId==='dodge'){
    phase='running';
    lastFrame=performance.now();
    setStartButton('RECOMMENCER',true);
    setStatus('La partie reprend.');
    rafId=requestAnimationFrame(dodgeLoop);
  }else{
    if(state.config.seconds){
      state.deadline=Date.now()+state.remainingMs;
      startEchoClock();
    }
    setStartButton('RECOMMENCER',true);
    playEchoSequence();
  }
}

document.querySelectorAll('[data-open-game]').forEach(button=>button.addEventListener('click',()=>chooseGame(button.dataset.openGame)));
$('mode-back').addEventListener('click',showHomeGames);
$('mini-back').addEventListener('click',leaveMiniGames);
$('mini-understood').addEventListener('change',()=>{
  const understood=$('mini-understood').checked;
  startButton.disabled=!understood;
  $('mini-briefing').classList.toggle('is-confirmed',understood);
  startButton.textContent=understood?'JOUER ↗':'COMPRIS ! POUR JOUER';
});
startButton.addEventListener('click',()=>{if(!$('mini-understood').checked)return;startGame();});
$('dodge-left').addEventListener('pointerdown',event=>{event.preventDefault();moveDodge(-1);});
$('dodge-right').addEventListener('pointerdown',event=>{event.preventDefault();moveDodge(1);});
echoPads.forEach(pad=>{
  pad.addEventListener('click',()=>handleEchoInput(Number(pad.dataset.cell)));
});
dodgeCanvas.addEventListener('pointerdown',event=>{
  if(phase!=='running') return;
  pointerStart={x:event.clientX,y:event.clientY};
  try{dodgeCanvas.setPointerCapture(event.pointerId);}catch(error){}
});
dodgeCanvas.addEventListener('pointerup',event=>{
  if(!pointerStart) return;
  const dx=event.clientX-pointerStart.x;
  if(Math.abs(dx)>24) moveDodge(dx<0?-1:1);
  pointerStart=null;
});
dodgeCanvas.addEventListener('pointercancel',()=>{pointerStart=null;});
document.addEventListener('keydown',event=>{
  if(!document.body.classList.contains('mini-active')) return;
  if(gameId!=='dodge') return;
  const settings = $('settings-backdrop');
  const trophies = $('trophies-backdrop');
  if((settings && !settings.hidden) || (trophies && !trophies.hidden)) return;
  if(event.key==='ArrowLeft' || event.key.toLowerCase()==='a'){
    event.preventDefault();moveDodge(-1);
  }else if(event.key==='ArrowRight' || event.key.toLowerCase()==='d'){
    event.preventDefault();moveDodge(1);
  }
});
window.addEventListener('pixelrush-theme-change',drawDodge);
document.addEventListener('visibilitychange',()=>{
  if(document.hidden) pauseGame();
  else if(phase==='paused') setStatus('Partie en pause. Appuie sur REPRENDRE.');
});

updateGameChrome();
})();