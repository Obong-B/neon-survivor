import {
  GameState, PlayerState, Enemy, Projectile,
  ExperienceGem, OrbitOrb, HealthPack, NutBag, UpgradeId,
} from './types';
import { getRandomUpgrades } from './upgrades';

let idCounter = 0;
const nextId = () => ++idCounter;

export function createInitialState(): GameState {
  const upgradeCounts = {} as Record<UpgradeId, number>;
  const ids: UpgradeId[] = [
    'atk_up', 'fire_rate', 'move_speed', 'pierce',
    'hp_up', 'magnet', 'multishot', 'orbit', 'aura', 'frost',
  ];
  ids.forEach(id => (upgradeCounts[id] = 0));
  return {
    phase: 'start', player: createPlayer(),
    enemies: [], projectiles: [], gems: [], orbs: [],
    healthPacks: [], nutBags: [],
    exp: 0, nextExp: 8, level: 1, time: 0, killCount: 0,
    spawnTimer: 0, fireTimer: 0, upgradeChoices: [], upgradeCounts,
  };
}

function createPlayer(): PlayerState {
  return {
    x: 0, y: 0, hp: 50, maxHp: 50,
    speed: 200, damage: 18, fireRate: 0.8, pierce: 0, multishot: 0,
    magnetRadius: 90, orbitCount: 0, invincibleTimer: 0,
    auraLevel: 0, frostShot: false, powerTimer: 0,
  };
}

export interface UpdateInput {
  keys: Set<string>;
  joystick: { dx: number; dy: number } | null;
  delta: number;
  canvasW: number;
  canvasH: number;
}

const ENEMY_CONFIGS = {
  slime:  { baseHp: 30,  speed: 55,  radius: 14, damage: 8,  color: '#44dd44', expValue: 6  },
  bat:    { baseHp: 22,  speed: 100, radius: 10, color: '#4488ff', damage: 7,  expValue: 8  },
  ghost:  { baseHp: 16,  speed: 140, radius: 9,  color: '#88aaff', damage: 10, expValue: 10 },
  goblin: { baseHp: 75,  speed: 70,  radius: 13, color: '#ff8800', damage: 12, expValue: 12 },
  tank:   { baseHp: 450, speed: 30,  radius: 24, color: '#558800', damage: 16, expValue: 25 },
  elite:  { baseHp: 260, speed: 45,  radius: 22, color: '#ff2244', damage: 18, expValue: 30 },
};

const MAX_ENEMIES = 30;

function spawnInterval(minutes: number) { return Math.max(0.22, 1.0 - minutes * 0.11); }
function hpScale(minutes: number) { return 1 + minutes * 0.28; }
function dmgScale(minutes: number) { return 1 + minutes * 0.35; }
function spdScale(minutes: number) { return 1 + minutes * 0.07; }

export function updateGame(state: GameState, input: UpdateInput): GameState {
  if (state.phase !== 'playing') return state;
  const { delta } = input;
  const s = deepCloneState(state);

  s.time += delta;
  const minutes = s.time / 60;

  // --- Player movement ---
  let dx = 0, dy = 0;
  if (input.keys.has('ArrowLeft') || input.keys.has('a') || input.keys.has('A')) dx -= 1;
  if (input.keys.has('ArrowRight') || input.keys.has('d') || input.keys.has('D')) dx += 1;
  if (input.keys.has('ArrowUp') || input.keys.has('w') || input.keys.has('W')) dy -= 1;
  if (input.keys.has('ArrowDown') || input.keys.has('s') || input.keys.has('S')) dy += 1;
  if (input.joystick) { dx += input.joystick.dx; dy += input.joystick.dy; }
  const len = Math.sqrt(dx * dx + dy * dy);
  if (len > 0) { dx /= len; dy /= len; }
  const spd = s.player.powerTimer > 0 ? s.player.speed * 1.4 : s.player.speed;
  s.player.x += dx * spd * delta;
  s.player.y += dy * spd * delta;
  s.player.invincibleTimer = Math.max(0, s.player.invincibleTimer - delta);
  s.player.powerTimer = Math.max(0, s.player.powerTimer - delta);

  // --- Spawn enemies ---
  s.spawnTimer -= delta;
  if (s.spawnTimer <= 0) {
    s.spawnTimer = spawnInterval(minutes);
    type EType = 'slime' | 'bat' | 'ghost' | 'goblin' | 'tank' | 'elite';
    const types: EType[] = ['slime'];
    if (minutes >= 1) types.push('bat');
    if (minutes >= 2) types.push('ghost', 'goblin');
    if (minutes >= 3) types.push('tank', 'elite');
    if (s.enemies.length >= MAX_ENEMIES) { s.spawnTimer = spawnInterval(minutes); return s; }
    const count = Math.min(1 + Math.floor(minutes * 1.2), 6);
    for (let i = 0; i < count; i++) {
      const type = types[Math.floor(Math.random() * types.length)];
      const cfg = ENEMY_CONFIGS[type];
      const angle = Math.random() * Math.PI * 2;
      const screenDiag = Math.sqrt(input.canvasW ** 2 + input.canvasH ** 2) / 2;
      const dist = screenDiag * 0.6 + Math.random() * 80;
      s.enemies.push({
        id: nextId(),
        x: s.player.x + Math.cos(angle) * dist,
        y: s.player.y + Math.sin(angle) * dist,
        hp: cfg.baseHp * hpScale(minutes), maxHp: cfg.baseHp * hpScale(minutes),
        speed: cfg.speed * spdScale(minutes), damage: cfg.damage * dmgScale(minutes), radius: cfg.radius,
        type, color: cfg.color, hitTimer: 0, expValue: cfg.expValue, slowTimer: 0,
      });
    }
  }

  // --- Move enemies ---
  for (const e of s.enemies) {
    const ex = s.player.x - e.x, ey = s.player.y - e.y;
    const d = Math.sqrt(ex * ex + ey * ey);
    if (d > 0) {
      const mv = e.slowTimer > 0 ? e.speed * 0.72 : e.speed;
      e.x += (ex / d) * mv * delta; e.y += (ey / d) * mv * delta;
    }
    e.hitTimer = Math.max(0, e.hitTimer - delta);
    e.slowTimer = Math.max(0, e.slowTimer - delta);
  }

  // --- Auto fire ---
  s.fireTimer -= delta;
  if (s.fireTimer <= 0 && s.enemies.length > 0) {
    s.fireTimer = 1 / s.player.fireRate;
    const sorted = [...s.enemies].sort((a, b) =>
      Math.hypot(a.x - s.player.x, a.y - s.player.y) - Math.hypot(b.x - s.player.x, b.y - s.player.y)
    );
    const shots = 1 + s.player.multishot;
    const dmg = s.player.powerTimer > 0 ? s.player.damage * 2 : s.player.damage;
    for (let i = 0; i < shots && i < sorted.length; i++) {
      const tgt = sorted[i];
      const tx = tgt.x - s.player.x, ty = tgt.y - s.player.y;
      const td = Math.sqrt(tx * tx + ty * ty);
      s.projectiles.push({
        id: nextId(), x: s.player.x, y: s.player.y,
        vx: (tx / td) * 440, vy: (ty / td) * 440,
        damage: dmg, pierce: s.player.pierce, radius: 8,
        hitEnemies: new Set(), life: 3,
      });
    }
  }

  // --- Move projectiles ---
  s.projectiles = s.projectiles.filter(p => {
    p.x += p.vx * delta; p.y += p.vy * delta; p.life -= delta; return p.life > 0;
  });

  // --- Orbit orbs ---
  s.orbs = s.orbs.map(o => ({ ...o, angle: o.angle + 2.5 * delta, hitTimer: Math.max(0, o.hitTimer - delta) }));
  while (s.orbs.length < s.player.orbitCount)
    s.orbs.push({ angle: (s.orbs.length / Math.max(s.player.orbitCount, 1)) * Math.PI * 2, radius: 80, damage: s.player.damage * 0.8, hitTimer: 0 });
  while (s.orbs.length > s.player.orbitCount) s.orbs.pop();

  // --- Aura ---
  if (s.player.auraLevel > 0) {
    const auraR = 80 + (s.player.auraLevel - 1) * 40;
    const auraDmg = s.player.damage * 0.25 * s.player.auraLevel;
    for (const e of s.enemies) {
      if (Math.hypot(e.x - s.player.x, e.y - s.player.y) < auraR + e.radius) {
        e.hp -= auraDmg * delta; e.hitTimer = 0.08;
      }
    }
  }

  // --- Projectile vs enemy collision ---
  const deadIds = new Set<number>();
  for (const p of s.projectiles) {
    for (const e of s.enemies) {
      if (p.hitEnemies.has(e.id)) continue;
      if (Math.hypot(p.x - e.x, p.y - e.y) < p.radius + e.radius) {
        e.hp -= p.damage; e.hitTimer = 0.15;
        if (s.player.frostShot) e.slowTimer = 1.2;
        p.hitEnemies.add(e.id);
        if (e.hp <= 0) deadIds.add(e.id);
        if (p.hitEnemies.size > p.pierce) p.life = -1;
      }
    }
  }

  // --- Orb vs enemy ---
  for (const orb of s.orbs) {
    if (orb.hitTimer > 0) continue;
    const ox = s.player.x + Math.cos(orb.angle) * orb.radius;
    const oy = s.player.y + Math.sin(orb.angle) * orb.radius;
    for (const e of s.enemies) {
      if (Math.hypot(ox - e.x, oy - e.y) < 18 + e.radius) {
        e.hp -= orb.damage; e.hitTimer = 0.15; orb.hitTimer = 0.5;
        if (e.hp <= 0) deadIds.add(e.id); break;
      }
    }
  }

  // --- Drop items from dead enemies ---
  for (const e of s.enemies) {
    if (!deadIds.has(e.id)) continue;
    s.gems.push({ id: nextId(), x: e.x, y: e.y, value: e.expValue, radius: 7, vx: (Math.random()-0.5)*60, vy: (Math.random()-0.5)*60 });
    s.killCount++;
    const r = Math.random();
    if (r < 0.10) { // 10% 확률 하트팩
      s.healthPacks.push({ id: nextId(), x: e.x + (Math.random()-0.5)*30, y: e.y + (Math.random()-0.5)*30, radius: 11, life: 12 });
    } else if (r < 0.12) { // 2% 확률 넛백
      s.nutBags.push({ id: nextId(), x: e.x + (Math.random()-0.5)*30, y: e.y + (Math.random()-0.5)*30, radius: 13, life: 10 });
    }
  }
  s.enemies = s.enemies.filter(e => !deadIds.has(e.id));

  // --- Move gems ---
  for (const g of s.gems) { g.x += g.vx * delta; g.y += g.vy * delta; g.vx *= 0.9; g.vy *= 0.9; }

  // --- Magnet ---
  for (const g of s.gems) {
    const gx = s.player.x - g.x, gy = s.player.y - g.y;
    const gd = Math.sqrt(gx*gx + gy*gy);
    if (gd < s.player.magnetRadius) { g.x += (gx/gd)*350*delta; g.y += (gy/gd)*350*delta; }
  }

  // --- Collect gems ---
  const dGems = new Set<number>();
  for (const g of s.gems) { if (Math.hypot(g.x-s.player.x, g.y-s.player.y) < 20) { s.exp += g.value; dGems.add(g.id); } }
  s.gems = s.gems.filter(g => !dGems.has(g.id));

  // --- Collect health packs ---
  s.healthPacks = s.healthPacks.filter(h => {
    h.life -= delta;
    if (h.life <= 0) return false;
    if (Math.hypot(h.x-s.player.x, h.y-s.player.y) < h.radius + 16) {
      s.player.hp = Math.min(s.player.hp + 30, s.player.maxHp); return false;
    }
    return true;
  });

  // --- Collect nut bags ---
  s.nutBags = s.nutBags.filter(n => {
    n.life -= delta;
    if (n.life <= 0) return false;
    if (Math.hypot(n.x-s.player.x, n.y-s.player.y) < n.radius + 16) {
      s.player.powerTimer = 6; return false; // 6초 파워업
    }
    return true;
  });

  // --- Level up ---
  if (s.exp >= s.nextExp) {
    s.exp -= s.nextExp; s.level++; s.nextExp = s.level * 6 + 10;
    const choices = getRandomUpgrades(s.upgradeCounts);
    if (choices.length === 0) { return s; } // 모든 강화 만렙 → 그냥 레벨만 오름
    s.phase = 'levelup'; s.upgradeChoices = choices; return s;
  }

  // --- Enemy vs Player ---
  if (s.player.invincibleTimer <= 0) {
    for (const e of s.enemies) {
      if (Math.hypot(e.x-s.player.x, e.y-s.player.y) < e.radius + 16) {
        s.player.hp -= e.damage * 0.4; s.player.invincibleTimer = 0.5; break;
      }
    }
  }

  if (s.player.hp <= 0) { s.player.hp = 0; s.phase = 'gameover'; }
  if (s.time >= 600) { s.phase = 'victory'; }
  return s;
}

export function applyUpgrade(state: GameState, id: UpgradeId): GameState {
  const s = deepCloneState(state);
  s.upgradeCounts[id] = (s.upgradeCounts[id] ?? 0) + 1;
  switch (id) {
    case 'atk_up':     s.player.damage *= 1.12; break;
    case 'fire_rate':  s.player.fireRate *= 1.1; break;
    case 'move_speed': s.player.speed *= 1.12; break;
    case 'pierce':     s.player.pierce++; break;
    case 'hp_up':      s.player.maxHp += 25; s.player.hp = Math.min(s.player.hp + 25, s.player.maxHp); break;
    case 'magnet':     s.player.magnetRadius += 60; break;
    case 'multishot':  s.player.multishot++; break;
    case 'orbit':      s.player.orbitCount++; break;
    case 'aura':       s.player.auraLevel++; break;
    case 'frost':      s.player.frostShot = true; break;
  }
  s.phase = 'playing'; s.upgradeChoices = [];
  return s;
}

function deepCloneState(s: GameState): GameState {
  return {
    ...s,
    player: { ...s.player },
    enemies: s.enemies.map(e => ({ ...e })),
    projectiles: s.projectiles.map(p => ({ ...p, hitEnemies: new Set(p.hitEnemies) })),
    gems: s.gems.map(g => ({ ...g })),
    orbs: s.orbs.map(o => ({ ...o })),
    healthPacks: s.healthPacks.map(h => ({ ...h })),
    nutBags: s.nutBags.map(n => ({ ...n })),
    upgradeChoices: [...s.upgradeChoices],
    upgradeCounts: { ...s.upgradeCounts },
  };
}
