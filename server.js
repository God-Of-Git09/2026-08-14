const express = require('express');
const http = require('http');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);

const io = new Server(server, {
  path: '/api/socket.io',
  cors: { origin: '*' }
});

app.use(express.static(__dirname));
app.get('/', (req, res) => res.sendFile(__dirname + '/index.html'));

// ─── 게임 상수 ───────────────────────────────────────────────────────────────
const VIEW_W = 900, FLOOR_Y = 430;
const PLAYER_W = 44, PLAYER_H = 80;
const MAX_HP_BASE = 170;
const GRAVITY = 0.85;
const JUMP_FORCE = -19;
const MOVE_SPEED = 6;

const ULT_GAUGE_MAX = 100;
const GAUGE_PER_HIT = 14;

const MAP_SELECT_TIME = 60 * 15;   // 15초
const CHAR_SELECT_TIME = 60 * 20;  // 20초

const PROJECTILE_HIT_RATIO = 0.68;

// 모든 클래스 공통 동작 길이 / 판정 시점 (프레임, 60fps 기준)
const ATK_DUR = { attack: 10, skill_e: 18, skill_r: 12, skill_f: 20, skill_t: 16, skill_x: 30 };
const TRIGGER = { attack: 5, skill_e: 9, skill_r: 6, skill_f: 10, skill_t: 8, skill_x: 16 };

// 클래스별 쿨타임 (프레임)
const CLASS_CD = {
  saber:     { e: 60 * 3.5, r: 60 * 3,   t: 60 * 7,  f: 60 * 8 },
  lancer:    { e: 60 * 4,   r: 60 * 3.2, t: 60 * 7.5, f: 60 * 8.7 },
  archer:    { atk: 32,     e: 60 * 4.3, r: 60 * 3.7, t: 60 * 7.2, f: 60 * 8.7 },
  berserker: { e: 60 * 4.7, r: 60 * 4.3, t: 60 * 8,  f: 60 * 9.3 },
  caster:    { e: 60 * 3.7, r: 60 * 2.8, t: 60 * 7.3, f: 60 * 9 },
  rider:     { e: 60 * 3.8, r: 60 * 3.3, t: 60 * 7,  f: 60 * 8.7 },
  assassin:  { e: 60 * 3,   r: 60 * 2.7, t: 60 * 6.7, f: 60 * 8 }
};

// ─── 맵 ─────────────────────────────────────────────────────────────────────
const MAPS = [
  { id: 'colosseum',      name: '콜로세움',    width: 1500, floorY: FLOOR_Y, platforms: [
    { x1: 620, x2: 880, y: 300 }
  ] },
  { id: 'frozen_canyon',  name: '빙하 협곡',   width: 1750, floorY: FLOOR_Y, platforms: [
    { x1: 280, x2: 460, y: 340 }, { x1: 720, x2: 940, y: 260 }, { x1: 1230, x2: 1420, y: 340 }
  ] },
  { id: 'volcanic_field', name: '화산 지대',   width: 1350, floorY: FLOOR_Y, platforms: [
    { x1: 480, x2: 630, y: 290 }, { x1: 750, x2: 900, y: 290 }
  ] },
  { id: 'ruined_temple',  name: '폐허 신전',   width: 1650, floorY: FLOOR_Y, platforms: [
    { x1: 230, x2: 400, y: 330 }, { x1: 620, x2: 820, y: 260 }, { x1: 1000, x2: 1170, y: 330 }, { x1: 1300, x2: 1450, y: 220 }
  ] },
  { id: 'twilight_bridge', name: '황혼의 다리', width: 1900, floorY: FLOOR_Y, platforms: [
    { x1: 840, x2: 1060, y: 320 }
  ] }
];

// ─── 캐릭터 (7클래스 x 2인, 총 14인) — 역사/신화/서사시 속 인물 ────────────────
const CHARACTERS = [
  { id: 'saber_musashi',    class: 'saber',     name: '미야모토 무사시', title: '이천일류의 검성', color: '#8fd8ff',
    mods: { dmg: 0.85, cd: 0.82, spd: 1.12, hp: 0.92 }, outfit: 'musashi',
    ultLine: '두 자루의 검, 하나의 마음.' },
  { id: 'saber_arthur',     class: 'saber',     name: '아서 펜드래곤', title: '브리튼의 왕, 성검의 주인', color: '#f2d675',
    mods: { dmg: 1.00, cd: 1.00, spd: 1.00, hp: 1.05 }, outfit: 'arthur',
    ultLine: '엑스칼리버, 나를 승리로 이끌어라!' },
  { id: 'lancer_guanyu',    class: 'lancer',    name: '관우',        title: '오호대장의 청룡언월', color: '#ff5533',
    mods: { dmg: 1.05, cd: 1.00, spd: 1.00, hp: 1.05 }, outfit: 'guanyu',
    ultLine: '천하에 나를 막을 자, 없다!' },
  { id: 'lancer_achilles',  class: 'lancer',    name: '아킬레우스',  title: '불사의 영웅', color: '#ff8855',
    mods: { dmg: 0.90, cd: 0.90, spd: 1.06, hp: 0.95 }, outfit: 'achilles',
    ultLine: '나의 창끝에 승리가 있다!' },
  { id: 'archer_artemis',   class: 'archer',    name: '아르테미스',  title: '사냥과 달의 여신', color: '#33cc88',
    mods: { dmg: 0.92, cd: 0.95, spd: 1.00, hp: 0.90 }, outfit: 'artemis',
    ultLine: '달빛이 과녁을 밝히리라.' },
  { id: 'archer_jumong',    class: 'archer',    name: '주몽',        title: '고구려의 시조', color: '#66ffaa',
    mods: { dmg: 0.80, cd: 0.78, spd: 1.08, hp: 0.85 }, outfit: 'jumong',
    ultLine: '백 발 백 중, 하늘이 내린 활!' },
  { id: 'berserker_hercules', class: 'berserker', name: '헤라클레스', title: '열두 과업의 반신', color: '#aa3333',
    mods: { dmg: 1.30, cd: 1.15, spd: 0.85, hp: 1.28 }, outfit: 'hercules',
    ultLine: '이것이 신의 힘이다!!' },
  { id: 'berserker_ragnar', class: 'berserker', name: '라그나르 로드브로크', title: '북해의 전설, 바이킹의 왕', color: '#cc6622',
    mods: { dmg: 1.18, cd: 1.05, spd: 0.95, hp: 1.10 }, outfit: 'ragnar',
    ultLine: '발할라가 나를 기다린다!' },
  { id: 'caster_merlin',    class: 'caster',    name: '멀린',        title: '아발론의 대마도사', color: '#aa55ff',
    mods: { dmg: 1.00, cd: 0.95, spd: 0.90, hp: 0.85 }, outfit: 'merlin',
    ultLine: '운명은 이미 정해졌노라.' },
  { id: 'caster_circe',     class: 'caster',    name: '키르케',      title: '아이아이에의 마녀', color: '#c86edc',
    mods: { dmg: 0.95, cd: 0.88, spd: 0.95, hp: 0.88 }, outfit: 'circe',
    ultLine: '너는 이제 짐승이 되리라.' },
  { id: 'rider_yisunsin',   class: 'rider',     name: '이순신',      title: '조선의 명장, 삼도수군통제사', color: '#ffaa22',
    mods: { dmg: 1.10, cd: 1.05, spd: 1.10, hp: 1.05 }, outfit: 'yisunsin',
    ultLine: '나의 죽음을 적에게 알리지 마라... 거북선, 돌격하라!' },
  { id: 'rider_khan',       class: 'rider',     name: '칭기즈칸',    title: '대몽골의 초원 정복자', color: '#7799ff',
    mods: { dmg: 1.05, cd: 0.95, spd: 1.20, hp: 1.00 }, outfit: 'khan',
    ultLine: '초원의 모든 것이 나의 것이다!' },
  { id: 'assassin_hanzo',   class: 'assassin',  name: '핫토리 한조', title: '전국시대의 그림자', color: '#8888aa',
    mods: { dmg: 0.85, cd: 0.72, spd: 1.20, hp: 0.80 }, outfit: 'hanzo',
    ultLine: '그림자 속에 죽음이 있다.' },
  { id: 'assassin_jingke',  class: 'assassin',  name: '형가',        title: '진왕을 노린 자객', color: '#993355',
    mods: { dmg: 0.95, cd: 0.80, spd: 1.05, hp: 0.85 }, outfit: 'jingke',
    ultLine: '지도가 다하면, 비수가 드러난다.' }
];

// ─── 게임 상태 ───────────────────────────────────────────────────────────────
let sockets = [null, null];
let gameState = createInitialState();

function createInitialState() {
  return {
    phase: 'waiting', // waiting, map_select, char_select, countdown, playing, game_over
    countdown: 3,
    winner: null,
    mapPick: { bans: [null, null], timer: MAP_SELECT_TIME },
    charSelect: { picks: [null, null], ready: [false, false], timer: CHAR_SELECT_TIME },
    mapId: null,
    map: null,
    players: [],
    projectiles: [],
    effects: [],
    hitStop: 0
  };
}

function resetForNewMatch() {
  gameState.phase = 'map_select';
  gameState.mapPick = { bans: [null, null], timer: MAP_SELECT_TIME };
  gameState.charSelect = { picks: [null, null], ready: [false, false], timer: CHAR_SELECT_TIME };
  gameState.mapId = null;
  gameState.map = null;
  gameState.players = [];
  gameState.projectiles = [];
  gameState.effects = [];
  gameState.hitStop = 0;
  gameState.winner = null;
}

function createPlayer(index, charId, x) {
  const cdef = CHARACTERS.find(c => c.id === charId) || CHARACTERS[0];
  const maxHp = Math.round(MAX_HP_BASE * cdef.mods.hp);
  return {
    index, charId, class: cdef.class, color: cdef.color,
    dmgMult: cdef.mods.dmg, cdMult: cdef.mods.cd, speed: MOVE_SPEED * cdef.mods.spd,
    x, y: FLOOR_Y, vy: 0,
    facing: index === 0 ? 1 : -1,
    isGrounded: true,
    maxHp, hp: maxHp,
    action: 'idle', actionTimer: 0,
    cooldowns: { atk: 0, e: 0, r: 0, f: 0, t: 0 },
    invincible: 0, trapped: 0,
    ultGauge: 0,
    input: { left: false, right: false, jump: false, down: false, attack: false, skill_e: false, skill_r: false, skill_f: false, skill_t: false, skill_x: false }
  };
}

// ─── Socket 처리 ─────────────────────────────────────────────────────────────
io.on('connection', (socket) => {
  let myIndex = -1;
  if (!sockets[0]) myIndex = 0;
  else if (!sockets[1]) myIndex = 1;

  if (myIndex === -1) {
    socket.emit('full');
    socket.disconnect();
    return;
  }

  sockets[myIndex] = socket;
  socket.emit('welcome', { index: myIndex, characters: CHARACTERS, maps: MAPS });

  if (sockets[0] && sockets[1] && gameState.phase === 'waiting') {
    resetForNewMatch();
  }

  socket.on('input', (inpData) => {
    const p = gameState.players[myIndex];
    if (p && inpData && typeof inpData === 'object') p.input = { ...p.input, ...inpData };
  });

  socket.on('banMap', (data) => {
    if (gameState.phase !== 'map_select') return;
    const mapId = data && data.mapId;
    if (!MAPS.find(m => m.id === mapId)) return;
    if (gameState.mapPick.bans[myIndex]) return;
    gameState.mapPick.bans[myIndex] = mapId;
    tryResolveMapSelect(false);
  });

  socket.on('pickCharacter', (data) => {
    if (gameState.phase !== 'char_select') return;
    const charId = data && data.charId;
    if (!CHARACTERS.find(c => c.id === charId)) return;
    gameState.charSelect.picks[myIndex] = charId;
    gameState.charSelect.ready[myIndex] = false;
  });

  socket.on('toggleReady', () => {
    if (gameState.phase !== 'char_select') return;
    if (!gameState.charSelect.picks[myIndex]) return;
    gameState.charSelect.ready[myIndex] = !gameState.charSelect.ready[myIndex];
    tryResolveCharSelect(false);
  });

  socket.on('disconnect', () => {
    sockets[myIndex] = null;
    gameState = createInitialState();
  });
});

function tryResolveMapSelect(force) {
  if (force) {
    for (let i = 0; i < 2; i++) {
      if (!gameState.mapPick.bans[i]) gameState.mapPick.bans[i] = MAPS[Math.floor(Math.random() * MAPS.length)].id;
    }
  }
  const bans = gameState.mapPick.bans;
  if (bans[0] && bans[1]) {
    let available = MAPS.filter(m => !bans.includes(m.id));
    if (available.length === 0) available = MAPS;
    const chosen = available[Math.floor(Math.random() * available.length)];
    gameState.mapId = chosen.id;
    gameState.map = chosen;
    gameState.phase = 'char_select';
  }
}

function tryResolveCharSelect(force) {
  const cs = gameState.charSelect;
  if (force) {
    for (let i = 0; i < 2; i++) {
      if (!cs.picks[i]) cs.picks[i] = CHARACTERS[Math.floor(Math.random() * CHARACTERS.length)].id;
      cs.ready[i] = true;
    }
  }
  if (cs.picks[0] && cs.picks[1] && cs.ready[0] && cs.ready[1]) {
    const mw = gameState.map.width;
    gameState.players = [
      createPlayer(0, cs.picks[0], Math.round(mw * 0.15)),
      createPlayer(1, cs.picks[1], Math.round(mw * 0.85))
    ];
    gameState.phase = 'countdown';
    gameState.countdown = 3;
    startCountdown();
  }
}

function startCountdown() {
  gameState.countdown = 3;
  const timer = setInterval(() => {
    if (gameState.phase !== 'countdown') { clearInterval(timer); return; }
    gameState.countdown--;
    if (gameState.countdown <= 0) {
      clearInterval(timer);
      gameState.phase = 'playing';
    }
  }, 1000);
}

// ─── 게임 루프 (60 FPS) ──────────────────────────────────────────────────────
setInterval(() => {
  if (gameState.phase === 'map_select') {
    gameState.mapPick.timer--;
    if (gameState.mapPick.timer <= 0) tryResolveMapSelect(true);
  } else if (gameState.phase === 'char_select') {
    gameState.charSelect.timer--;
    if (gameState.charSelect.timer <= 0) tryResolveCharSelect(true);
  } else if (gameState.phase === 'playing') {
    if (gameState.hitStop > 0) {
      gameState.hitStop--;
    } else {
      updatePhysics();
      updateSkillsAndCombat();
      updateProjectiles();
    }
    updateEffects();
    checkGameOver();
  }
  io.emit('gameState', gameState);
}, 1000 / 60);

// ─── 지형 판정 ──────────────────────────────────────────────────────────────
function mapWidth() { return gameState.map ? gameState.map.width : VIEW_W; }
function clampX(x) { const mw = mapWidth(); return Math.max(26, Math.min(mw - 26, x)); }

function getGroundY(x, prevY) {
  const map = gameState.map;
  if (!map) return FLOOR_Y;
  let best = map.floorY;
  for (const pl of map.platforms) {
    if (x >= pl.x1 && x <= pl.x2 && prevY <= pl.y + 1 && pl.y < best) best = pl.y;
  }
  return best;
}

// ─── 물리 및 이동 연산 ──────────────────────────────────────────────────────
function updatePhysics() {
  const mw = mapWidth();
  for (const p of gameState.players) {
    if (p.action === 'dead') continue;

    for (const k in p.cooldowns) if (p.cooldowns[k] > 0) p.cooldowns[k]--;
    if (p.invincible > 0) p.invincible--;
    if (p.trapped > 0) p.trapped--;

    if (p.actionTimer > 0) {
      p.actionTimer--;
      if (p.actionTimer === 0 && p.action !== 'dead') p.action = 'idle';
    }

    const isLocked = (['attack', 'skill_e', 'skill_r', 'skill_f', 'skill_t', 'skill_x', 'hurt', 'stunned'].includes(p.action) && p.actionTimer > 0) || p.trapped > 0;

    if (!isLocked) {
      let vx = 0;
      if (p.input.left) { vx = -p.speed; p.facing = -1; }
      if (p.input.right) { vx = p.speed; p.facing = 1; }
      p.x = Math.max(26, Math.min(mw - 26, p.x + vx));

      if (p.input.jump && p.isGrounded) { p.vy = JUMP_FORCE; p.isGrounded = false; }

      if (!p.isGrounded) p.action = p.vy < 0 ? 'jump' : 'fall';
      else p.action = vx !== 0 ? 'run' : 'idle';
    }

    const prevY = p.y;
    p.vy += GRAVITY;
    p.y += p.vy;
    const groundY = getGroundY(p.x, prevY);
    if (p.y >= groundY) { p.y = groundY; p.vy = 0; p.isGrounded = true; }
    else p.isGrounded = false;
  }
}

// ─── 스킬 및 전투 연산 ──────────────────────────────────────────────────────
function updateSkillsAndCombat() {
  for (const p of gameState.players) {
    if (p.action === 'dead' || p.action === 'stunned') continue;
    const enemy = gameState.players.find(e => e.index !== p.index);
    const locked = (['attack', 'skill_e', 'skill_r', 'skill_f', 'skill_t', 'skill_x', 'hurt'].includes(p.action) && p.actionTimer > 0) || p.trapped > 0;

    if (!locked) {
      const cd = CLASS_CD[p.class];
      if (p.input.attack && (p.cooldowns.atk || 0) === 0) {
        p.action = 'attack'; p.actionTimer = ATK_DUR.attack;
        if (cd.atk) p.cooldowns.atk = Math.round(cd.atk * p.cdMult);
      } else if (p.input.skill_e && p.cooldowns.e === 0) {
        p.action = 'skill_e'; p.actionTimer = ATK_DUR.skill_e; p.cooldowns.e = Math.round(cd.e * p.cdMult);
      } else if (p.input.skill_r && p.cooldowns.r === 0) {
        p.action = 'skill_r'; p.actionTimer = ATK_DUR.skill_r; p.cooldowns.r = Math.round(cd.r * p.cdMult);
      } else if (p.input.skill_f && p.cooldowns.f === 0) {
        p.action = 'skill_f'; p.actionTimer = ATK_DUR.skill_f; p.cooldowns.f = Math.round(cd.f * p.cdMult);
      } else if (p.input.skill_t && p.cooldowns.t === 0) {
        p.action = 'skill_t'; p.actionTimer = ATK_DUR.skill_t; p.cooldowns.t = Math.round(cd.t * p.cdMult);
      } else if (p.input.skill_x && p.ultGauge >= ULT_GAUGE_MAX) {
        const dur = ULT_DUR[p.charId] || 70;
        p.action = 'skill_x'; p.actionTimer = dur; p.ultTotal = dur; p.ultGauge = 0;
      }
    }

    if (p.action === 'skill_x') {
      resolveUltimateTick(p, enemy);
    } else if (p.actionTimer === TRIGGER[p.action]) {
      resolveActionEffect(p, enemy);
    }
  }
}

function D(p, base) { return Math.round(base * p.dmgMult); }
function meleeHit(p, enemy, range, heightRange) {
  if (heightRange === undefined) heightRange = 60;
  return !!enemy && Math.abs(p.x - enemy.x) < range && Math.abs(p.y - enemy.y) < heightRange;
}
function facingEnemy(p, enemy) {
  return !!enemy && ((p.facing === 1 && enemy.x > p.x) || (p.facing === -1 && enemy.x < p.x));
}
function applyStun(target, frames) {
  if (target.hp > 0) { target.action = 'stunned'; target.actionTimer = frames; target.trapped = frames; }
}
function makeProjectile(type, p, opts) {
  return Object.assign({ type, x: p.x + p.facing * 30, y: p.y - 40, index: p.index, facing: p.facing }, opts);
}
function spawnRain(caster, enemy, count, spread, dmgEach, type) {
  if (!enemy) return;
  for (let i = 0; i < count; i++) {
    const offset = count === 1 ? 0 : (-spread / 2 + spread * i / (count - 1));
    gameState.projectiles.push({
      type, x: enemy.x + offset, y: enemy.y - 240,
      vx: (type === 'arrow' || type === 'meteor') ? (Math.random() - 0.5) * 1.5 : 0,
      vy: type === 'meteor' ? 9 : 8,
      index: caster.index, facing: caster.facing, damage: dmgEach,
      spawnDelay: 14 + i * 5, launchEffect: true
    });
  }
}

function resolveActionEffect(p, enemy) {
  switch (p.class) {
    case 'saber': resolveSaber(p, enemy); break;
    case 'lancer': resolveLancer(p, enemy); break;
    case 'archer': resolveArcher(p, enemy); break;
    case 'berserker': resolveBerserker(p, enemy); break;
    case 'caster': resolveCaster(p, enemy); break;
    case 'rider': resolveRider(p, enemy); break;
    case 'assassin': resolveAssassin(p, enemy); break;
  }
}

// ─── 궁극기(필살기) 전용 시스템 ───────────────────────────────────────────────
// 클래스 공통이 아니라 "캐릭터 개인" 단위로 완전히 다른 연출/판정을 갖는다.
// ULT_DUR = 캐릭터별 궁극기 총 지속 프레임(락 시간, 60fps 기준). 시전 시간을
// 늘려 묵직한 한 방으로 느껴지도록 구성했다. resolveUltimateTick은 skill_x
// 액션이 유지되는 동안 "매 프레임" 호출되어, 특정 프레임 구간에서 이동/판정/
// 이펙트를 순차적으로 발생시킨다 (한 번에 툭 터지는 게 아니라 진행감 있게).
const ULT_DUR = {
  saber_musashi:      72,
  saber_arthur:       110,
  lancer_guanyu:       82,
  lancer_achilles:     86,
  archer_artemis:      88,
  archer_jumong:       76,
  berserker_hercules:  94,
  berserker_ragnar:    90,
  caster_merlin:      118,
  caster_circe:        96,
  rider_yisunsin:     150,
  rider_khan:         100,
  assassin_hanzo:      80,
  assassin_jingke:     92
};

function resolveUltimateTick(p, enemy) {
  const total = p.ultTotal || ULT_DUR[p.charId] || 70;
  const frame = total - p.actionTimer;
  const f = p.facing;

  switch (p.charId) {

    // 미야모토 무사시 — 이도류 십자참 (양방향으로 두 번 베어 지나가며 X자를 그린다)
    case 'saber_musashi':
      if (frame === 0) gameState.effects.push({ type: 'ult_charge', x: p.x, y: p.y - 40, life: 18, maxLife: 18, color: p.color });
      if (frame === 18) {
        p.x = clampX(p.x + f * 150);
        if (meleeHit(p, enemy, 130, 70)) applyDamage(p, enemy, D(p, 20));
        gameState.effects.push({ type: 'cross_slash', x: p.x, y: p.y - 40, life: 18, maxLife: 18, color: p.color, extra: 1 });
      }
      if (frame === 44) {
        p.facing = -p.facing;
        p.x = clampX(p.x + p.facing * 150);
        if (meleeHit(p, enemy, 130, 70)) applyDamage(p, enemy, D(p, 20));
        gameState.effects.push({ type: 'cross_slash', x: p.x, y: p.y - 40, life: 18, maxLife: 18, color: p.color, extra: -1 });
      }
      if (frame === total - 4 && enemy) p.facing = enemy.x >= p.x ? 1 : -1;
      break;

    // 아서 펜드래곤 — 엑스칼리버 강림 (오래 힘을 모은 뒤 도약해 단 한 번의 결정타)
    case 'saber_arthur':
      if (frame === 0) gameState.effects.push({ type: 'excalibur_charge', x: p.x, y: p.y - 50, life: 62, maxLife: 62, color: p.color });
      if (frame === 62) {
        p.x = clampX(p.x + f * 130);
        gameState.effects.push({ type: 'excalibur_descend', x: p.x, y: p.y - 110, life: 12, maxLife: 12, color: p.color });
      }
      if (frame === 66) {
        if (meleeHit(p, enemy, 150, 90)) { applyDamage(p, enemy, D(p, 48)); applyStun(enemy, 70); }
        gameState.effects.push({ type: 'excalibur_strike', x: p.x + p.facing * 50, y: p.y, life: 26, maxLife: 26, color: p.color });
      }
      break;

    // 관우 — 청룡언월 파랑삼첩 (제자리에서 초승달 형상의 기파를 세 번 날린다)
    case 'lancer_guanyu':
      if (frame === 0) gameState.effects.push({ type: 'dragon_aura', x: p.x, y: p.y - 40, life: 60, maxLife: 60, color: p.color });
      if (frame === 24 || frame === 40 || frame === 56) {
        gameState.projectiles.push(makeProjectile('dragon_crescent', p, { vx: f * 10, vy: 0, damage: D(p, 14) }));
        gameState.effects.push({ type: 'sword_launch', x: p.x + f * 30, y: p.y - 40, life: 16, maxLife: 16, extra: f, color: p.color });
      }
      break;

    // 아킬레우스 — 성난 질풍의 창 (연속 찌르기 4연타 후 마지막 관통 돌진)
    case 'lancer_achilles':
      if ([18, 28, 38, 48].includes(frame)) {
        if (meleeHit(p, enemy, 100, 60)) applyDamage(p, enemy, D(p, 9));
        gameState.effects.push({ type: 'hit', x: enemy ? enemy.x : p.x + f * 80, y: p.y - 40, life: 8, maxLife: 8 });
      }
      if (frame === 64) {
        p.x = clampX(p.x + f * 160);
        if (meleeHit(p, enemy, 150, 70)) { applyDamage(p, enemy, D(p, 22)); applyStun(enemy, 40); }
        gameState.effects.push({ type: 'ultimate', x: p.x, y: p.y - 40, life: 20, maxLife: 20, color: p.color });
      }
      break;

    // 아르테미스 — 달빛의 사냥 (넓은 범위에 달빛 화살비를 예고 후 퍼붓는다)
    case 'archer_artemis':
      if (frame === 0 && enemy) gameState.effects.push({ type: 'moon_telegraph', x: enemy.x, y: enemy.y - 40, life: 80, maxLife: 80, color: p.color });
      if (frame === 20) spawnRain(p, enemy, 9, 260, D(p, 9), 'moon_arrow');
      break;

    // 주몽 — 백발백중 관통의 화살 (길게 조준한 뒤 거대한 화살 한 발을 꿰뚫는다)
    case 'archer_jumong':
      if (frame === 0) gameState.effects.push({ type: 'bow_charge', x: p.x, y: p.y - 40, life: 50, maxLife: 50, color: p.color });
      if (frame === 50) {
        gameState.projectiles.push(makeProjectile('giant_arrow', p, { vx: f * 22, vy: 0, damage: D(p, 42) }));
        gameState.effects.push({ type: 'sword_launch', x: p.x + f * 30, y: p.y - 40, life: 20, maxLife: 20, extra: f, color: p.color });
      }
      break;

    // 헤라클레스 — 네메아의 사자, 대지 강타 (붙잡아 던진 뒤 착지 지점을 내려찍는다)
    case 'berserker_hercules':
      if (frame === 0) gameState.effects.push({ type: 'ult_charge', x: p.x, y: p.y - 40, life: 30, maxLife: 30, color: p.color });
      if (frame === 30 && enemy && meleeHit(p, enemy, 110, 80)) {
        p._grabbed = true;
        enemy.x = clampX(p.x + f * 40);
        enemy.trapped = 40;
        applyDamage(p, enemy, D(p, 10));
        gameState.effects.push({ type: 'counter', x: enemy.x, y: enemy.y - 40, life: 20, maxLife: 20, color: p.color });
      }
      if (frame === 70 && p._grabbed && enemy) {
        enemy.x = clampX(p.x + f * 260);
        applyDamage(p, enemy, D(p, 34));
        applyStun(enemy, 50);
        gameState.effects.push({ type: 'ultimate', x: enemy.x, y: enemy.y - 40, life: 24, maxLife: 24, color: p.color });
        p._grabbed = false;
      }
      break;

    // 라그나르 로드브로크 — 발할라의 폭풍 도끼 (제자리에서 회전하며 여러 번 베어낸다)
    case 'berserker_ragnar':
      if (frame === 0) gameState.effects.push({ type: 'storm_ring', x: p.x, y: p.y - 30, life: 80, maxLife: 80, color: p.color });
      if ([15, 25, 35, 45, 55, 65, 75].includes(frame)) {
        if (meleeHit(p, enemy, 120, 90)) applyDamage(p, enemy, D(p, 8));
        gameState.effects.push({ type: 'whirl', x: p.x, y: p.y - 30, life: 14, maxLife: 14, color: p.color });
      }
      break;

    // 멀린 — 예정된 운명, 심판의 빛 (적의 현재 위치에 표식을 남기고 한참 뒤 그 자리를 심판한다)
    case 'caster_merlin':
      if (frame === 0 && enemy) { p._ultMarkX = enemy.x; gameState.effects.push({ type: 'rune_mark', x: enemy.x, y: enemy.y - 10, life: 100, maxLife: 100, color: p.color }); }
      if (frame === 100) {
        const mx = p._ultMarkX !== undefined ? p._ultMarkX : (enemy ? enemy.x : p.x);
        [-40, 0, 40].forEach(o => gameState.effects.push({ type: 'judgment_beam', x: mx + o, y: p.y - 40, life: 24, maxLife: 24, color: p.color }));
        if (enemy && Math.abs(enemy.x - mx) < 90) { applyDamage(p, enemy, D(p, 44)); applyStun(enemy, 60); }
      }
      break;

    // 키르케 — 짐승으로 (저주의 물약을 던져 명중 시 변신+속박)
    case 'caster_circe':
      if (frame === 0) gameState.effects.push({ type: 'ult_charge', x: p.x, y: p.y - 40, life: 22, maxLife: 22, color: p.color });
      if (frame === 22) {
        gameState.projectiles.push(makeProjectile('curse_potion', p, { vx: f * 7, vy: -2, damage: D(p, 14), curse: true }));
      }
      break;

    // 이순신 — 거북선 돌격 (긴 소환 이후 천천히, 그러나 확실하게 밀어붙인다)
    case 'rider_yisunsin':
      if (frame === 0) { p.invincible = 18; gameState.effects.push({ type: 'turtle_summon', x: p.x, y: p.y, life: 38, maxLife: 38, color: p.color }); }
      if (frame === 38) {
        p._turtleEndX = clampX(p.x + f * 320);
        gameState.effects.push({ type: 'turtle_charge', x: p.x, y: p.y, endX: p._turtleEndX, life: total - 38 - 6, maxLife: total - 38 - 6, color: p.color, extra: f });
      }
      if (frame > 38 && frame < total - 6) {
        p.x = clampX(p.x + f * 3.1);
        if (enemy && meleeHit(p, enemy, 95, 85)) {
          enemy.x = clampX(enemy.x + f * 3.1);
          if (frame % 13 === 0) applyDamage(p, enemy, D(p, 6));
        }
        if (frame % 18 === 0) gameState.effects.push({ type: 'turtle_cannon', x: p.x + f * 32, y: p.y - 42, life: 14, maxLife: 14, color: p.color, extra: f });
      }
      if (frame === total - 6) gameState.effects.push({ type: 'ultimate', x: p.x, y: p.y - 40, life: 24, maxLife: 24, color: p.color });
      break;

    // 칭기즈칸 — 기마 돌격 (빠르게 한 번 짓밟고, 방향을 틀어 다시 한 번 짓밟는다)
    case 'rider_khan':
      if (frame === 0) gameState.effects.push({ type: 'ult_charge', x: p.x, y: p.y - 30, life: 15, maxLife: 15, color: p.color });
      if (frame === 15) {
        p.x = clampX(p.x + f * 220);
        if (meleeHit(p, enemy, 160, 70)) { applyDamage(p, enemy, D(p, 16)); applyStun(enemy, 20); }
        gameState.effects.push({ type: 'khan_charge', x: p.x, y: p.y, life: 20, maxLife: 20, color: p.color, extra: f });
      }
      if (frame === 45) p.facing = -p.facing;
      if (frame === 70) {
        p.x = clampX(p.x + p.facing * 220);
        if (meleeHit(p, enemy, 160, 70)) applyDamage(p, enemy, D(p, 20));
        gameState.effects.push({ type: 'khan_charge', x: p.x, y: p.y, life: 20, maxLife: 20, color: p.color, extra: p.facing });
      }
      if (frame === total - 4 && enemy) p.facing = enemy.x >= p.x ? 1 : -1;
      break;

    // 핫토리 한조 — 그림자 분신 난도질 (좌우로 순간이동하며 세 번 베어낸다)
    case 'assassin_hanzo':
      if (frame === 0) p.invincible = 16;
      if (frame === 34 && enemy) {
        p.x = clampX(enemy.x - enemy.facing * 40); p.facing = enemy.x >= p.x ? 1 : -1;
        if (meleeHit(p, enemy, 80, 60)) applyDamage(p, enemy, D(p, 14));
        gameState.effects.push({ type: 'shadow_clone', x: p.x, y: p.y - 40, life: 14, maxLife: 14, color: p.color });
      }
      if (frame === 50 && enemy) {
        p.x = clampX(enemy.x + enemy.facing * 40); p.facing = enemy.x >= p.x ? 1 : -1;
        if (meleeHit(p, enemy, 80, 60)) applyDamage(p, enemy, D(p, 14));
        gameState.effects.push({ type: 'shadow_clone', x: p.x, y: p.y - 40, life: 14, maxLife: 14, color: p.color });
      }
      if (frame === 66 && enemy) {
        p.x = clampX(enemy.x - p.facing * 34);
        if (meleeHit(p, enemy, 78, 60)) { applyDamage(p, enemy, D(p, 18)); applyStun(enemy, 30); }
        gameState.effects.push({ type: 'ultimate', x: enemy.x, y: p.y - 40, life: 20, maxLife: 20, color: p.color });
      }
      break;

    // 형가 — 필살의 일격 (지도 속에 숨긴 비수, 오래 숨죽인 뒤 단 한 번의 암살)
    case 'assassin_jingke':
      if (frame === 0) { p.invincible = 16; gameState.effects.push({ type: 'jingke_scroll', x: p.x, y: p.y - 30, life: 60, maxLife: 60, color: p.color }); }
      if (frame === 62 && enemy) {
        if (Math.abs(p.x - enemy.x) < 340) p.x = clampX(enemy.x - enemy.facing * 30);
        if (meleeHit(p, enemy, 82, 70)) {
          const bonus = enemy.hp <= enemy.maxHp * 0.35 ? 20 : 0;
          applyDamage(p, enemy, D(p, 30) + bonus);
          gameState.effects.push({ type: 'assassinate', x: enemy.x, y: enemy.y - 40, life: 20, maxLife: 20, color: p.color });
        }
      }
      break;
  }
}

function resolveSaber(p, enemy) {
  switch (p.action) {
    case 'attack':
      if (meleeHit(p, enemy, 75)) applyDamage(p, enemy, D(p, 9));
      break;
    case 'skill_e':
      p.x = clampX(p.x + p.facing * 90);
      gameState.effects.push({ type: 'dash', x: p.x, y: p.y - 30, life: 14, maxLife: 14, color: p.color });
      if (meleeHit(p, enemy, 85)) applyDamage(p, enemy, D(p, 11));
      break;
    case 'skill_r':
      gameState.projectiles.push(makeProjectile('sword_wave', p, { vx: p.facing * 11, vy: 0, damage: D(p, 10) }));
      break;
    case 'skill_t':
      if (meleeHit(p, enemy, 82)) applyDamage(p, enemy, D(p, 17));
      gameState.effects.push({ type: 'counter', x: p.x + p.facing * 40, y: p.y - 45, life: 16, maxLife: 16, color: p.color });
      break;
    case 'skill_f':
      if (meleeHit(p, enemy, 105, 70)) applyDamage(p, enemy, D(p, 21));
      gameState.effects.push({ type: 'whirl', x: p.x, y: p.y - 40, life: 20, maxLife: 20, color: p.color });
      break;
  }
}

function resolveLancer(p, enemy) {
  switch (p.action) {
    case 'attack':
      if (meleeHit(p, enemy, 88)) applyDamage(p, enemy, D(p, 8));
      break;
    case 'skill_e':
      gameState.projectiles.push(makeProjectile('spear', p, { vx: p.facing * 15, vy: 0, damage: D(p, 9) }));
      p.x = clampX(p.x + p.facing * 80);
      break;
    case 'skill_r':
      gameState.projectiles.push(makeProjectile('spear', p, { vx: p.facing * 12, vy: 0, damage: D(p, 10) }));
      break;
    case 'skill_t': {
      const angles = [-0.22, 0, 0.22];
      angles.forEach(a => gameState.projectiles.push({ type: 'shard', x: p.x + p.facing * 30, y: p.y - 40, vx: p.facing * 11 * Math.cos(a), vy: 11 * Math.sin(a), index: p.index, damage: D(p, 6) }));
      break;
    }
    case 'skill_f':
      spawnRain(p, enemy, 5, 140, D(p, 5), 'spear');
      break;
  }
}

function resolveArcher(p, enemy) {
  switch (p.action) {
    case 'attack':
      gameState.projectiles.push(makeProjectile('arrow', p, { vx: p.facing * 14, vy: 0, damage: D(p, 7) }));
      break;
    case 'skill_e':
      p.invincible = 30;
      p.x = clampX(p.x - p.facing * 70);
      gameState.effects.push({ type: 'dash', x: p.x, y: p.y - 30, life: 14, maxLife: 14, color: p.color });
      break;
    case 'skill_r':
      gameState.projectiles.push(makeProjectile('charged_arrow', p, { vx: p.facing * 17, vy: 0, damage: D(p, 18) }));
      gameState.effects.push({ type: 'sword_launch', x: p.x + p.facing * 30, y: p.y - 40, life: 22, maxLife: 22, extra: p.facing, color: p.color });
      break;
    case 'skill_t':
      if (meleeHit(p, enemy, 150, 70)) {
        gameState.effects.push({ type: 'barrier', x: enemy.x, y: enemy.y - 40, life: 80, maxLife: 80, color: p.color });
        applyDamage(p, enemy, D(p, 10));
        if (enemy.hp > 0) applyStun(enemy, 70);
      }
      break;
    case 'skill_f':
      spawnRain(p, enemy, 5, 140, D(p, 5), 'arrow');
      break;
  }
}

function resolveBerserker(p, enemy) {
  switch (p.action) {
    case 'attack':
      if (meleeHit(p, enemy, 72)) applyDamage(p, enemy, D(p, 11));
      break;
    case 'skill_e':
      p.x = clampX(p.x + p.facing * 110);
      gameState.effects.push({ type: 'dash', x: p.x, y: p.y - 30, life: 16, maxLife: 16, color: p.color });
      if (meleeHit(p, enemy, 95)) { applyDamage(p, enemy, D(p, 14)); applyStun(enemy, 40); }
      break;
    case 'skill_r':
      gameState.projectiles.push(makeProjectile('boulder', p, { vx: p.facing * 9, vy: 0, damage: D(p, 14) }));
      break;
    case 'skill_t':
      if (meleeHit(p, enemy, 115, 75)) { applyDamage(p, enemy, D(p, 18)); applyStun(enemy, 40); }
      gameState.effects.push({ type: 'whirl', x: p.x, y: p.y - 10, life: 22, maxLife: 22, color: p.color });
      break;
    case 'skill_f':
      if (meleeHit(p, enemy, 92)) applyDamage(p, enemy, D(p, 24));
      break;
  }
}

function resolveCaster(p, enemy) {
  switch (p.action) {
    case 'attack':
      gameState.projectiles.push(makeProjectile('bolt', p, { vx: p.facing * 13, vy: 0, damage: D(p, 7) }));
      break;
    case 'skill_e':
      p.invincible = 18;
      p.x = clampX(p.x + p.facing * 130);
      gameState.effects.push({ type: 'transform_out', x: p.x, y: p.y - 40, life: 20, maxLife: 20, color: p.color });
      break;
    case 'skill_r':
      gameState.projectiles.push(makeProjectile('orb', p, { vx: p.facing * 9, vy: 0, damage: D(p, 12), homing: true }));
      break;
    case 'skill_t':
      if (meleeHit(p, enemy, 160, 90)) {
        gameState.effects.push({ type: 'barrier', x: enemy.x, y: enemy.y - 40, life: 90, maxLife: 90, color: p.color });
        applyDamage(p, enemy, D(p, 11));
        if (enemy.hp > 0) applyStun(enemy, 80);
      }
      break;
    case 'skill_f':
      spawnRain(p, enemy, 5, 160, D(p, 5), 'meteor');
      break;
  }
}

function resolveRider(p, enemy) {
  switch (p.action) {
    case 'attack':
      if (meleeHit(p, enemy, 78)) applyDamage(p, enemy, D(p, 8));
      break;
    case 'skill_e':
      p.x = clampX(p.x + p.facing * 140);
      gameState.effects.push({ type: 'dash', x: p.x, y: p.y - 30, life: 16, maxLife: 16, color: p.color });
      if (meleeHit(p, enemy, 100)) applyDamage(p, enemy, D(p, 13));
      break;
    case 'skill_r':
      gameState.projectiles.push(makeProjectile('javelin', p, { vx: p.facing * 15, vy: 0, damage: D(p, 11) }));
      break;
    case 'skill_t':
      p.x = clampX(p.x + p.facing * 70);
      if (meleeHit(p, enemy, 95)) applyDamage(p, enemy, D(p, 17));
      break;
    case 'skill_f':
      if (meleeHit(p, enemy, 110)) applyDamage(p, enemy, D(p, 23));
      gameState.effects.push({ type: 'dash', x: p.x, y: p.y - 30, life: 18, maxLife: 18, color: p.color });
      break;
  }
}

function resolveAssassin(p, enemy) {
  switch (p.action) {
    case 'attack':
      if (meleeHit(p, enemy, 60)) applyDamage(p, enemy, D(p, 6));
      break;
    case 'skill_e':
      if (enemy && Math.abs(p.x - enemy.x) < 220) {
        p.x = clampX(enemy.x - enemy.facing * 40);
        p.facing = enemy.x >= p.x ? 1 : -1;
      } else {
        p.x = clampX(p.x + p.facing * 90);
      }
      gameState.effects.push({ type: 'dash', x: p.x, y: p.y - 30, life: 14, maxLife: 14, color: p.color });
      if (meleeHit(p, enemy, 72)) applyDamage(p, enemy, D(p, 10));
      break;
    case 'skill_r':
      gameState.projectiles.push(makeProjectile('dagger', p, { vx: p.facing * 16, vy: 0, damage: D(p, 6) }));
      break;
    case 'skill_t': {
      const angles = [-0.3, -0.15, 0, 0.15, 0.3];
      angles.forEach(a => gameState.projectiles.push({ type: 'dagger', x: p.x + p.facing * 30, y: p.y - 40, vx: p.facing * 11 * Math.cos(a), vy: 11 * Math.sin(a), index: p.index, damage: D(p, 4) }));
      break;
    }
    case 'skill_f':
      if (meleeHit(p, enemy, 82)) applyDamage(p, enemy, D(p, 20));
      break;
  }
}

// ─── 투사체 연산 ────────────────────────────────────────────────────────────
function updateProjectiles() {
  const mw = mapWidth();
  const floorY = gameState.map ? gameState.map.floorY : FLOOR_Y;

  for (let i = gameState.projectiles.length - 1; i >= 0; i--) {
    const proj = gameState.projectiles[i];

    if (proj.spawnDelay > 0) {
      proj.spawnDelay--;
      if (proj.spawnDelay === 0 && proj.launchEffect) {
        gameState.effects.push({ type: 'sword_launch', x: proj.x, y: proj.y, life: 22, maxLife: 22, extra: proj.facing || 1 });
      }
      continue;
    }

    if (proj.homing) {
      const enemy = gameState.players.find(pl => pl.index !== proj.index);
      if (enemy) {
        const dy = (enemy.y - 40) - proj.y;
        proj.vy += Math.max(-0.35, Math.min(0.35, dy * 0.01));
      }
    }

    proj.x += proj.vx;
    proj.y += proj.vy;

    const enemy = gameState.players.find(p => p.index !== proj.index);
    const attacker = gameState.players.find(p => p.index === proj.index);
    let hit = false;

    if (enemy && enemy.action !== 'dead') {
      const hitX = Math.abs(proj.x - enemy.x) < PLAYER_W * PROJECTILE_HIT_RATIO;
      const hitY = proj.y >= enemy.y - PLAYER_H && proj.y <= enemy.y;
      if (hitX && hitY && enemy.invincible <= 0) {
        applyDamage(attacker, enemy, proj.damage);
        hit = true;
        if (proj.curse && enemy.hp > 0) {
          applyStun(enemy, 90);
          gameState.effects.push({ type: 'polymorph', x: enemy.x, y: enemy.y - 40, life: 70, maxLife: 70, color: attacker ? attacker.color : '#c86edc' });
        }
      }
    }

    if (proj.y >= floorY || proj.x < 0 || proj.x > mw || hit) {
      gameState.effects.push({ type: 'hit', x: proj.x, y: Math.min(proj.y, floorY - 10), life: 10, maxLife: 10 });
      gameState.projectiles.splice(i, 1);
    }
  }
}

// ─── 데미지 적용 (타격감: 넉백 + 히트스탑 + 이펙트 + 경직) ───────────────────
function applyDamage(attacker, target, amount) {
  if (!attacker || target.invincible > 0 || target.action === 'dead') return;

  target.hp = Math.max(0, target.hp - amount);

  const dir = target.x >= attacker.x ? 1 : -1;
  target.x = clampX(target.x + dir * 14);

  gameState.effects.push({ type: 'impact', x: target.x, y: target.y - 45, life: 16, maxLife: 16 });
  gameState.hitStop = 5;

  if (attacker.index !== target.index) {
    attacker.ultGauge = Math.min(ULT_GAUGE_MAX, attacker.ultGauge + GAUGE_PER_HIT);
  }

  if (target.hp <= 0) {
    target.action = 'dead';
  } else if (target.action !== 'stunned') {
    target.action = 'hurt';
    target.actionTimer = 16;
  }
}

// ─── 이펙트 관리 ────────────────────────────────────────────────────────────
function updateEffects() {
  for (let i = gameState.effects.length - 1; i >= 0; i--) {
    const fx = gameState.effects[i];
    fx.life--;
    if (fx.life <= 0) gameState.effects.splice(i, 1);
  }
}

// ─── 게임 종료 확인 ─────────────────────────────────────────────────────────
function checkGameOver() {
  if (gameState.players.length < 2) return;
  const p0Dead = gameState.players[0].hp <= 0;
  const p1Dead = gameState.players[1].hp <= 0;

  if (p0Dead || p1Dead) {
    gameState.phase = 'game_over';
    gameState.winner = p0Dead && p1Dead ? null : p0Dead ? 1 : 0;

    setTimeout(() => {
      if (gameState.phase === 'game_over') {
        if (sockets[0] && sockets[1]) resetForNewMatch();
        else gameState = createInitialState();
      }
    }, 5000);
  }
}

// ─── 서버 실행 ──────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Server listening on port ${PORT}`);
});
