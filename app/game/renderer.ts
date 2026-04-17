import { GameState } from './types';
import { SpriteName } from './sprites';

export type SpriteMap = Record<SpriteName, HTMLImageElement>;

// ── 풀밭 배경 오브젝트 ─────────────────────────────────────────────────────
interface Decor { x: number; y: number; type: 'tree' | 'bush' | 'rock' | 'flower'; size: number; colorIdx: number }
let decorList: Decor[] = [];
let bgTick = 0;

const WORLD_SIZE = 4000;

function ensureBg() {
  if (decorList.length) return;
  const rng = mulberry32(42);
  for (let i = 0; i < 220; i++) {
    const types: Decor['type'][] = ['tree', 'bush', 'rock', 'flower', 'flower', 'bush'];
    decorList.push({
      x: (rng() - 0.5) * WORLD_SIZE,
      y: (rng() - 0.5) * WORLD_SIZE,
      type: types[Math.floor(rng() * types.length)],
      size: 0.7 + rng() * 0.8,
      colorIdx: Math.floor(rng() * 4),
    });
  }
}
export function resetBg() { decorList = []; }

function mulberry32(seed: number) {
  return function() {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

function drawTree(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  // trunk
  ctx.fillStyle = '#8B5E3C';
  ctx.fillRect(x - 4 * s, y, 8 * s, 14 * s);
  // canopy layers
  const greens = ['#4caf50', '#388e3c', '#66bb6a', '#2e7d32'];
  ctx.fillStyle = greens[0];
  ctx.beginPath(); ctx.arc(x, y - 10 * s, 18 * s, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = greens[1];
  ctx.beginPath(); ctx.arc(x - 8 * s, y - 4 * s, 13 * s, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = greens[2];
  ctx.beginPath(); ctx.arc(x + 7 * s, y - 5 * s, 12 * s, 0, Math.PI * 2); ctx.fill();
  // highlight
  ctx.globalAlpha = 0.25;
  ctx.fillStyle = '#b9f6ca';
  ctx.beginPath(); ctx.arc(x - 4 * s, y - 14 * s, 8 * s, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 1;
}

function drawBush(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, ci: number) {
  const cols = ['#66bb6a', '#a5d6a7', '#43a047', '#81c784'];
  ctx.fillStyle = cols[ci % cols.length];
  ctx.beginPath(); ctx.arc(x, y, 14 * s, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(x - 10 * s, y + 4 * s, 10 * s, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(x + 10 * s, y + 3 * s, 11 * s, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 0.2; ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(x - 3 * s, y - 6 * s, 5 * s, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 1;
}

function drawRock(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  ctx.fillStyle = '#9e9e9e';
  ctx.beginPath();
  ctx.ellipse(x, y + 2 * s, 16 * s, 10 * s, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#bdbdbd';
  ctx.beginPath();
  ctx.ellipse(x - 2 * s, y - 2 * s, 14 * s, 9 * s, -0.2, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 0.3; ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.ellipse(x - 5 * s, y - 5 * s, 5 * s, 3 * s, -0.5, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 1;
}

function drawFlower(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, ci: number, t: number) {
  const cols = ['#f06292', '#ffb74d', '#ce93d8', '#fff176'];
  // stem
  ctx.strokeStyle = '#4caf50'; ctx.lineWidth = 2 * s;
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + 12 * s); ctx.stroke();
  // petals
  const pc = cols[ci % cols.length];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + t * 0.5;
    ctx.fillStyle = pc;
    ctx.beginPath();
    ctx.ellipse(x + Math.cos(a) * 5 * s, y + Math.sin(a) * 5 * s, 4 * s, 2.5 * s, a, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#fff9c4';
  ctx.beginPath(); ctx.arc(x, y, 3.5 * s, 0, Math.PI * 2); ctx.fill();
}

function drawGrassTile(ctx: CanvasRenderingContext2D, camX: number, camY: number, cw: number, ch: number) {
  // grass gradient base
  const g = ctx.createLinearGradient(0, 0, 0, ch);
  g.addColorStop(0, '#388e3c');
  g.addColorStop(0.5, '#43a047');
  g.addColorStop(1, '#2e7d32');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, cw, ch);

  // tiling grass texture dots
  ctx.globalAlpha = 0.07;
  ctx.fillStyle = '#1b5e20';
  const ts = 40;
  const ox = ((cw / 2 - camX) % ts + ts) % ts;
  const oy = ((ch / 2 - camY) % ts + ts) % ts;
  for (let x = ox - ts; x < cw + ts; x += ts) {
    for (let y = oy - ts; y < ch + ts; y += ts) {
      ctx.beginPath(); ctx.arc(x, y, 6, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

// ── 파티클 ─────────────────────────────────────────────────────────────────
export interface Particle {
  x: number; y: number; vx: number; vy: number;
  life: number; maxLife: number; color: string; r: number; shape: 'circle' | 'star' | 'heart';
}
const particles: Particle[] = [];

export function spawnParticles(x: number, y: number, color: string, count = 8) {
  const shapes: Particle['shape'][] = ['circle', 'star', 'heart'];
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + Math.random() * 0.8;
    const speed = Math.random() * 100 + 40;
    const ml = 0.5 + Math.random() * 0.4;
    particles.push({
      x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
      life: ml, maxLife: ml, color,
      r: Math.random() * 5 + 3,
      shape: shapes[Math.floor(Math.random() * shapes.length)],
    });
  }
}

function drawHeart(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 10, size / 10);
  ctx.beginPath();
  ctx.moveTo(0, -2);
  ctx.bezierCurveTo(-5, -7, -10, -3, -10, 2);
  ctx.bezierCurveTo(-10, 7, 0, 12, 0, 12);
  ctx.bezierCurveTo(0, 12, 10, 7, 10, 2);
  ctx.bezierCurveTo(10, -3, 5, -7, 0, -2);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawStar4(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 - Math.PI / 4;
    const ai = a + Math.PI / 4;
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    ctx.lineTo(Math.cos(ai) * r * 0.4, Math.sin(ai) * r * 0.4);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function updateAndDrawParticles(ctx: CanvasRenderingContext2D, delta: number) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx * delta; p.y += p.vy * delta;
    p.vx *= 0.85; p.vy *= 0.85;
    p.life -= delta;
    if (p.life <= 0) { particles.splice(i, 1); continue; }
    const t = p.life / p.maxLife;
    ctx.globalAlpha = t * 0.95;
    ctx.fillStyle = p.color;
    ctx.shadowBlur = 4; ctx.shadowColor = p.color;
    if (p.shape === 'heart') drawHeart(ctx, p.x, p.y, p.r * t * 1.4);
    else if (p.shape === 'star') drawStar4(ctx, p.x, p.y, p.r * t);
    else {
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r * t, 0, Math.PI * 2); ctx.fill();
    }
    ctx.shadowBlur = 0;
  }
  ctx.globalAlpha = 1;
}

// ── 화면 흔들림 ────────────────────────────────────────────────────────────
let shakeTime = 0;
export function triggerShake(d = 0.15) { shakeTime = d; }
function shakeOffset(delta: number): [number, number] {
  if (shakeTime <= 0) return [0, 0];
  shakeTime -= delta;
  const i = shakeTime * 8;
  return [(Math.random() - 0.5) * i, (Math.random() - 0.5) * i];
}

// ── 스프라이트 그리기 ──────────────────────────────────────────────────────
function drawSprite(
  ctx: CanvasRenderingContext2D, sprites: SpriteMap | null,
  name: SpriteName, x: number, y: number, size: number,
  glowColor = '', flash = false, colorFilter = '',
) {
  if (!sprites || !sprites[name]?.complete || !sprites[name].naturalWidth) return;
  ctx.save();
  if (flash) ctx.filter = 'brightness(5) saturate(0)';
  else if (colorFilter) ctx.filter = colorFilter;
  if (glowColor) { ctx.shadowBlur = 16; ctx.shadowColor = glowColor; }
  ctx.drawImage(sprites[name], x - size / 2, y - size / 2, size, size);
  if (glowColor) { ctx.shadowBlur = 8; ctx.drawImage(sprites[name], x - size / 2, y - size / 2, size, size); }
  ctx.restore();
}

// ── 메인 렌더 ──────────────────────────────────────────────────────────────
export function renderFrame(
  ctx: CanvasRenderingContext2D, state: GameState,
  sprites: SpriteMap | null, delta: number,
  cw: number, ch: number,
) {
  bgTick += delta;
  const [sx, sy] = shakeOffset(delta);

  // 풀밭 배경
  ensureBg();
  const camX = state.player.x, camY = state.player.y;
  drawGrassTile(ctx, camX, camY, cw, ch);

  // 월드 좌표계
  ctx.save();
  ctx.translate(cw / 2 - camX + sx, ch / 2 - camY + sy);

  // 장식 오브젝트 (트리/부쉬/바위/꽃)
  for (const d of decorList) {
    const sx2 = cw / 2 + d.x - camX;
    const sy2 = ch / 2 + d.y - camY;
    if (sx2 < -80 || sx2 > cw + 80 || sy2 < -80 || sy2 > ch + 80) continue;
    ctx.save();
    if (d.type === 'tree') drawTree(ctx, d.x, d.y - 14 * d.size, d.size);
    else if (d.type === 'bush') drawBush(ctx, d.x, d.y, d.size, d.colorIdx);
    else if (d.type === 'rock') drawRock(ctx, d.x, d.y, d.size);
    else drawFlower(ctx, d.x, d.y, d.size, d.colorIdx, bgTick);
    ctx.restore();
  }

  // ── 오라 (플레이어 아래, 보석 위) ────────────────────────────────────
  if (state.player.auraLevel > 0) {
    const p = state.player;
    const auraR = 80 + (p.auraLevel - 1) * 40;
    const pulse = 0.7 + Math.sin(bgTick * 3) * 0.3;
    ctx.save();
    const ag = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, auraR);
    ag.addColorStop(0, `rgba(255,80,255,${0.18 * pulse})`);
    ag.addColorStop(0.6, `rgba(200,50,200,${0.12 * pulse})`);
    ag.addColorStop(1, 'rgba(150,0,150,0)');
    ctx.fillStyle = ag;
    ctx.beginPath(); ctx.arc(p.x, p.y, auraR, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = `rgba(255,100,255,${0.35 * pulse})`;
    ctx.lineWidth = 2; ctx.shadowBlur = 10; ctx.shadowColor = '#ff44ff';
    ctx.beginPath(); ctx.arc(p.x, p.y, auraR, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }

  // ── 하트팩 ────────────────────────────────────────────────────────────
  for (const h of state.healthPacks) {
    const pulse = 0.9 + Math.sin(bgTick * 4 + h.id) * 0.1;
    ctx.save();
    ctx.shadowBlur = 16; ctx.shadowColor = '#ff4488';
    ctx.fillStyle = '#ff4488';
    ctx.globalAlpha = Math.min(h.life, 1) * pulse;
    drawHeart(ctx, h.x, h.y - 2, 18 * pulse);
    // 흰 하이라이트
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.beginPath(); ctx.ellipse(h.x - 4, h.y - 8, 3, 2, -0.5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // ── 넛백 ──────────────────────────────────────────────────────────────
  for (const n of state.nutBags) {
    const pulse = 0.85 + Math.sin(bgTick * 5 + n.id) * 0.15;
    ctx.save();
    ctx.globalAlpha = Math.min(n.life, 1);
    ctx.shadowBlur = 20; ctx.shadowColor = '#ffcc00';
    // 자루 몸통
    ctx.fillStyle = '#e8a800';
    ctx.beginPath(); ctx.ellipse(n.x, n.y + 2, 11 * pulse, 9 * pulse, 0, 0, Math.PI * 2); ctx.fill();
    // 묶음
    ctx.fillStyle = '#c47a00';
    ctx.fillRect(n.x - 4 * pulse, n.y - 8 * pulse, 8 * pulse, 5 * pulse);
    // 하이라이트
    ctx.fillStyle = 'rgba(255,255,200,0.4)';
    ctx.beginPath(); ctx.ellipse(n.x - 3, n.y, 4, 3, -0.5, 0, Math.PI * 2); ctx.fill();
    // 별 반짝임
    ctx.fillStyle = '#ffee55'; ctx.font = `${12 * pulse}px Arial`;
    ctx.textAlign = 'center'; ctx.shadowBlur = 8;
    ctx.fillText('★', n.x + 10 * pulse, n.y - 10 * pulse);
    ctx.restore();
  }

  // ── 보석 ──────────────────────────────────────────────────────────────
  for (const g of state.gems) {
    const pulse = 0.85 + Math.sin(bgTick * 3 + g.id) * 0.15;
    const s = g.radius * 3.8 * pulse;
    if (sprites?.gem?.naturalWidth) {
      ctx.save(); ctx.shadowBlur = 12; ctx.shadowColor = '#00ffaa';
      ctx.drawImage(sprites.gem, g.x - s / 2, g.y - s / 2, s, s);
      ctx.restore();
    } else {
      ctx.beginPath(); ctx.arc(g.x, g.y, g.radius, 0, Math.PI * 2);
      ctx.fillStyle = '#00ffaa'; ctx.fill();
    }
  }

  // ── 적 (filter 변경 최소화: normal → bat → ghost 순으로 배칭) ──────────
  const groups: Array<{ filter: string; enemies: typeof state.enemies }> = [
    { filter: '',                                           enemies: state.enemies.filter(e => e.type !== 'bat' && e.type !== 'ghost') },
    { filter: 'hue-rotate(200deg) saturate(2) brightness(0.9)', enemies: state.enemies.filter(e => e.type === 'bat') },
    { filter: 'invert(1) brightness(1.2) saturate(0.6)',        enemies: state.enemies.filter(e => e.type === 'ghost') },
  ];

  // 그림자 + 슬로우 링은 filter 없이 먼저 일괄 처리
  for (const e of state.enemies) {
    ctx.save(); ctx.globalAlpha = 0.2;
    ctx.beginPath(); ctx.ellipse(e.x, e.y + e.radius + 2, e.radius * 1.2, e.radius * 0.4, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#000'; ctx.fill(); ctx.restore();
    if (e.slowTimer > 0) {
      ctx.save(); ctx.globalAlpha = 0.5 * Math.min(e.slowTimer, 1);
      ctx.strokeStyle = '#88ddff'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(e.x, e.y, e.radius + 4, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
  }

  // 스프라이트 배칭 (filter 변경은 그룹당 1회)
  for (const group of groups) {
    if (group.enemies.length === 0) continue;
    ctx.save();
    if (group.filter) ctx.filter = group.filter;
    for (const e of group.enemies) {
      const sprName = e.type as SpriteName;
      const sz = e.radius * 2.6;
      const bounce = Math.sin(bgTick * 4 + e.id * 1.3) * 2;
      if (!sprites || !sprites[sprName]?.naturalWidth) continue;
      if (e.hitTimer > 0) ctx.filter = 'brightness(5) saturate(0)';
      else if (group.filter) ctx.filter = group.filter;
      else ctx.filter = 'none';
      if (e.hitTimer <= 0 && e.color) { ctx.shadowBlur = 6; ctx.shadowColor = e.color + '88'; }
      ctx.drawImage(sprites[sprName], e.x - sz/2, e.y + bounce - sz/2, sz, sz);
      ctx.shadowBlur = 0;
    }
    ctx.restore();
  }

  // HP 바 일괄 (filter 없이)
  for (const e of state.enemies) {
    const bw = e.radius * 2.8;
    const bx = e.x - bw / 2, by = e.y - e.radius - 12;
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    roundRect(ctx, bx - 1, by - 1, bw + 2, 7, 3); ctx.fill();
    ctx.fillStyle = e.hp / e.maxHp > 0.5 ? '#ff88bb' : e.hp / e.maxHp > 0.25 ? '#ffaa44' : '#ff4444';
    roundRect(ctx, bx, by, bw * Math.max(e.hp / e.maxHp, 0), 5, 2.5); ctx.fill();
  }

  // ── 투사체 ────────────────────────────────────────────────────────────
  for (const p of state.projectiles) {
    ctx.save();
    const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.radius * 1.5);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.3, '#ffffaa');
    grad.addColorStop(1, '#ffaa00');
    ctx.shadowBlur = 14; ctx.shadowColor = '#ffdd44';
    ctx.beginPath(); ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
    ctx.fillStyle = grad; ctx.fill();
    ctx.globalAlpha = 0.4;
    ctx.beginPath(); ctx.arc(p.x - p.vx * 0.02, p.y - p.vy * 0.02, p.radius * 0.7, 0, Math.PI * 2);
    ctx.fillStyle = '#ffff88'; ctx.fill();
    ctx.restore();
  }

  // ── 궤도 오브 ─────────────────────────────────────────────────────────
  for (const orb of state.orbs) {
    const ox = state.player.x + Math.cos(orb.angle) * orb.radius;
    const oy = state.player.y + Math.sin(orb.angle) * orb.radius;
    drawSprite(ctx, sprites, 'orb', ox, oy, 24, '#aaeeff');
    ctx.save(); ctx.globalAlpha = 0.12;
    ctx.beginPath(); ctx.arc(state.player.x, state.player.y, orb.radius, 0, Math.PI * 2);
    ctx.strokeStyle = '#aaeeff'; ctx.lineWidth = 1; ctx.stroke();
    ctx.restore();
  }

  // ── 플레이어 ──────────────────────────────────────────────────────────
  const p = state.player;
  const blink = p.invincibleTimer > 0 && Math.floor(p.invincibleTimer * 10) % 2 === 0;
  if (!blink) {
    ctx.save(); ctx.globalAlpha = 0.2;
    ctx.beginPath(); ctx.ellipse(p.x, p.y + 16, 10, 3.5, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#000'; ctx.fill();
    ctx.restore();
    drawSprite(ctx, sprites, 'player', p.x, p.y, 44, '#cc88ff', false);
  }

  ctx.restore();

  // 파티클 (월드 → 스크린 좌표)
  ctx.save();
  ctx.translate(cw / 2 - camX + sx, ch / 2 - camY + sy);
  updateAndDrawParticles(ctx, delta);
  ctx.restore();
}

// ── roundRect 헬퍼 ─────────────────────────────────────────────────────────
export function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  if (w < 0) w = 0;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y); ctx.arcTo(x + w, y, x + w, y + r, r);
  ctx.lineTo(x + w, y + h - r); ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
  ctx.lineTo(x + r, y + h); ctx.arcTo(x, y + h, x, y + h - r, r);
  ctx.lineTo(x, y + r); ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
}

// ── 조이스틱 ───────────────────────────────────────────────────────────────
export function renderJoystick(
  ctx: CanvasRenderingContext2D,
  base: { x: number; y: number } | null,
  stick: { x: number; y: number } | null,
) {
  if (!base || !stick) return;
  ctx.save(); ctx.globalAlpha = 0.28;
  ctx.beginPath(); ctx.arc(base.x, base.y, 60, 0, Math.PI * 2);
  ctx.strokeStyle = '#66bb6a'; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.beginPath(); ctx.arc(stick.x, stick.y, 28, 0, Math.PI * 2);
  ctx.fillStyle = '#a5d6a7'; ctx.fill();
  ctx.globalAlpha = 1; ctx.restore();
}
