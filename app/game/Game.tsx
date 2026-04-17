'use client';

import { useEffect, useRef } from 'react';
import { createInitialState, updateGame, applyUpgrade } from './engine';
import { GameState, UpgradeOption, UpgradeId } from './types';
import { loadSprites } from './sprites';
import type { SpriteMap } from './renderer';
import { renderFrame, renderJoystick, roundRect, spawnParticles, triggerShake, resetBg } from './renderer';
import { SFX, startBgMusic, stopBgMusic } from './sounds';

const CARD_W = 155, CARD_H = 200;

function gameoverLayout(cw: number, ch: number) {
  const bw = 340, bh = 300;
  const bx = (cw - bw) / 2, by = (ch - bh) / 2;
  return { bx, by, bw, bh, btnX: (cw - 230) / 2, btnY: by + 238, btnW: 230, btnH: 60 };
}

export default function Game() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d')!;
    let state: GameState = createInitialState();
    let sprites: SpriteMap | null = null;
    const keys = new Set<string>();
    let joystick: { baseX: number; baseY: number; stickX: number; stickY: number; dx: number; dy: number; touchId: number } | null = null;
    let lastTs = 0, raf = 0, prevHp = state.player.hp, prevKills = 0, tick = 0, prevLevel = 1, prevPhase = state.phase, prevProjCount = 0, prevGemCount = 0, prevHealthPackCount = 0, prevNutBagCount = 0;

    loadSprites().then(s => { sprites = s; });

    function resize() { canvas.width = window.innerWidth; canvas.height = window.innerHeight; resetBg(); }
    resize();
    window.addEventListener('resize', resize);

    function onKeyDown(e: KeyboardEvent) {
      keys.add(e.key);
      if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '].includes(e.key)) e.preventDefault();
    }
    function onKeyUp(e: KeyboardEvent) { keys.delete(e.key); }
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    function hit(px: number, py: number, x: number, y: number, w: number, h: number) {
      return px >= x && px <= x + w && py >= y && py <= y + h;
    }
    function getCardRects(cw: number, ch: number, choices: UpgradeOption[]) {
      const n = choices.length, gap = 12, pad = 16;
      const rawW = n * CARD_W + (n - 1) * gap;
      const scale = rawW > cw - pad * 2 ? (cw - pad * 2) / rawW : 1;
      const cw2 = Math.round(CARD_W * scale), ch2 = Math.round(CARD_H * scale), g2 = Math.round(gap * scale);
      const total = n * cw2 + (n - 1) * g2;
      const startX = (cw - total) / 2, y = ch / 2 - ch2 / 2 + 40;
      return choices.map((u, i) => ({ x: startX + i * (cw2 + g2), y, w: cw2, h: ch2, id: u.id as UpgradeId, scale }));
    }

    function handlePoint(px: number, py: number) {
      const cw = canvas.width, ch = canvas.height;

      if (state.phase === 'start') {
        if (hit(px, py, (cw - 240) / 2, ch * 0.62, 240, 70)) { startGame(); return; }
        return;
      }

      if (state.phase === 'gameover') {
        const L = gameoverLayout(cw, ch);
        if (hit(px, py, L.btnX, L.btnY, L.btnW, L.btnH)) { startGame(); return; }
        return;
      }
      if (state.phase === 'victory') {
        const cw2 = canvas.width, ch2 = canvas.height;
        if (hit(px, py, (cw2 - 240) / 2, ch2 / 2 + 80, 240, 66)) { state = createInitialState(); return; }
        return;
      }

      if (state.phase === 'levelup') {
        for (const r of getCardRects(cw, ch, state.upgradeChoices)) {
          if (hit(px, py, r.x, r.y, r.w, r.h)) { state = applyUpgrade(state, r.id); return; }
        }
      }
    }

    function startGame() { state = createInitialState(); state.phase = 'playing'; prevHp = 50; prevKills = 0; prevLevel = 1; prevPhase = 'playing'; stopBgMusic(); startBgMusic(); }

    function onPointerDown(e: PointerEvent) {
      if (e.pointerType === 'touch') return; // touch는 onTouchStart에서 처리
      const rect = canvas.getBoundingClientRect();
      const sx = canvas.width / rect.width, sy = canvas.height / rect.height;
      handlePoint((e.clientX - rect.left) * sx, (e.clientY - rect.top) * sy);
    }
    function onTouchStart(e: TouchEvent) {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const sx = canvas.width / rect.width, sy = canvas.height / rect.height;
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        const px = (t.clientX - rect.left) * sx, py = (t.clientY - rect.top) * sy;
        const before = state.phase;
        handlePoint(px, py);
        if (state.phase !== before) continue;
        if (state.phase === 'playing' && !joystick)
          joystick = { touchId: t.identifier, baseX: t.clientX, baseY: t.clientY, stickX: t.clientX, stickY: t.clientY, dx: 0, dy: 0 };
      }
    }
    function onTouchMove(e: TouchEvent) {
      e.preventDefault();
      if (!joystick) return;
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        if (t.identifier !== joystick.touchId) continue;
        const dx: number = t.clientX - joystick.baseX, dy: number = t.clientY - joystick.baseY;
        const dist = Math.sqrt(dx*dx + dy*dy);
        const nx: number = dist > 0 ? dx/dist : 0, ny: number = dist > 0 ? dy/dist : 0;
        joystick = { ...joystick, stickX: joystick.baseX + nx*Math.min(dist,60), stickY: joystick.baseY + ny*Math.min(dist,60), dx: nx, dy: ny };
      }
    }
    function onTouchEnd(e: TouchEvent) {
      if (!joystick) return;
      for (let i = 0; i < e.changedTouches.length; i++)
        if (e.changedTouches[i].identifier === joystick!.touchId) { joystick = null; break; }
    }
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('touchstart', onTouchStart, { passive: false });
    canvas.addEventListener('touchmove', onTouchMove, { passive: false });
    canvas.addEventListener('touchend', onTouchEnd, { passive: false });

    // ── Loop ──────────────────────────────────────────────────────────────
    function loop(ts: number) {
      const delta = Math.min((ts - (lastTs || ts)) / 1000, 0.05);
      lastTs = ts; tick += delta;
      const cw = canvas.width, ch = canvas.height;

      if (state.phase === 'playing') {
        const prev = state;
        state = updateGame(state, { keys, joystick: joystick ? { dx: joystick.dx, dy: joystick.dy } : null, delta, canvasW: cw, canvasH: ch });
        if (state.killCount > prevKills) {
          const camX = state.player.x, camY = state.player.y;
          for (const e of prev.enemies)
            if (!state.enemies.find(ne => ne.id === e.id)) {
              spawnParticles(e.x + cw/2 - camX, e.y + ch/2 - camY, e.color, 10);
              SFX.enemyDie();
            }
          prevKills = state.killCount;
        }
        if (state.player.hp < prevHp - 1) { triggerShake(0.15); SFX.playerHit(); }
        if (state.level > prevLevel) { prevLevel = state.level; }
        // 발사 사운드 (투사체 새로 추가됐을 때)
        if (state.projectiles.length > prevProjCount) SFX.shoot();
        prevProjCount = state.projectiles.length;
        // 보석 수집
        if (state.gems.length < prevGemCount) SFX.gemCollect();
        prevGemCount = state.gems.length;
        // 하트팩 수집
        if (state.healthPacks.length < prevHealthPackCount) SFX.hit();
        prevHealthPackCount = state.healthPacks.length;
        // 넛백 수집
        if (state.nutBags.length < prevNutBagCount) SFX.nutBag();
        prevNutBagCount = state.nutBags.length;
        prevHp = state.player.hp;
      }
      // 페이즈 변경 감지
      if (state.phase !== prevPhase) {
        if (state.phase === 'levelup') SFX.levelUp();
        if (state.phase === 'gameover') { stopBgMusic(); SFX.gameOver(); }
        if (state.phase === 'victory') { stopBgMusic(); SFX.victory(); }
        prevPhase = state.phase;
      }

      render(delta, tick, cw, ch);
      raf = requestAnimationFrame(loop);
    }

    // ── Render ────────────────────────────────────────────────────────────
    function render(delta: number, t: number, cw: number, ch: number) {
      if (state.phase === 'start') { drawStart(t, cw, ch); return; }
      renderFrame(ctx, state, sprites, delta, cw, ch);
      drawHUD(t, cw, ch);
      if (state.phase === 'levelup') drawLevelUp(t, cw, ch);
      if (state.phase === 'gameover') drawGameOver(t, cw, ch);
      if (state.phase === 'victory') drawVictory(t, cw, ch);
      if (joystick && state.phase === 'playing')
        renderJoystick(ctx, { x: joystick.baseX, y: joystick.baseY }, { x: joystick.stickX, y: joystick.stickY });
    }

    // ── 텍스트 헬퍼 ──────────────────────────────────────────────────────
    function cuteText(text: string, x: number, y: number, color: string, size: number, align: CanvasTextAlign = 'center', shadow = true) {
      ctx.font = `900 ${size}px 'Arial Rounded MT Bold', 'Arial Black', Arial`;
      ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
      if (shadow) { ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillText(text, x+2, y+3); }
      ctx.shadowBlur = shadow ? 16 : 0; ctx.shadowColor = color;
      ctx.fillStyle = color; ctx.fillText(text, x, y); ctx.shadowBlur = 0;
    }

    // 버튼 — pulse 없는 정적 버전 (hit test 좌표 틀어짐 방지)
    function btn(x: number, y: number, w: number, h: number, label: string, color: string) {
      ctx.save();
      roundRect(ctx, x+2, y+4, w, h, h/2); ctx.fillStyle = 'rgba(0,0,0,0.2)'; ctx.fill();
      roundRect(ctx, x, y, w, h, h/2);
      const bg = ctx.createLinearGradient(x, y, x, y+h);
      bg.addColorStop(0, color + 'ee'); bg.addColorStop(1, color + '88');
      ctx.fillStyle = bg; ctx.fill();
      roundRect(ctx, x+4, y+3, w-8, h*0.45, h*0.22);
      ctx.fillStyle = 'rgba(255,255,255,0.28)'; ctx.fill();
      ctx.fillStyle = 'white'; ctx.font = `bold ${Math.round(h*0.38)}px Arial`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.shadowBlur = 4; ctx.shadowColor = 'rgba(0,0,0,0.35)';
      ctx.fillText(label, x+w/2, y+h/2+1); ctx.shadowBlur = 0; ctx.restore();
    }

    // ── 시작화면 ──────────────────────────────────────────────────────────
    function drawStart(t: number, cw: number, ch: number) {
      // 하늘
      const sky = ctx.createLinearGradient(0, 0, 0, ch * 0.55);
      sky.addColorStop(0, '#87ceeb'); sky.addColorStop(1, '#b3e5fc');
      ctx.fillStyle = sky; ctx.fillRect(0, 0, cw, ch * 0.55);
      // 풀밭
      const grass = ctx.createLinearGradient(0, ch * 0.5, 0, ch);
      grass.addColorStop(0, '#66bb6a'); grass.addColorStop(1, '#388e3c');
      ctx.fillStyle = grass; ctx.fillRect(0, ch * 0.5, cw, ch * 0.5);

      // 구름
      ctx.fillStyle = 'rgba(255,255,255,0.88)';
      for (const [cx2, cy2, r] of [[cw*0.15, ch*0.1, 26],[cw*0.62, ch*0.07, 36],[cw*0.84, ch*0.16, 22]] as [number,number,number][]) {
        const ox = Math.sin(t*0.18+cx2)*6;
        ctx.beginPath(); ctx.arc(cx2+ox, cy2, r, 0, Math.PI*2); ctx.fill();
        ctx.beginPath(); ctx.arc(cx2+r*0.7+ox, cy2+6, r*0.65, 0, Math.PI*2); ctx.fill();
        ctx.beginPath(); ctx.arc(cx2-r*0.5+ox, cy2+4, r*0.55, 0, Math.PI*2); ctx.fill();
      }

      // 배경 나무
      for (const [tx2, ty2, ts2] of [[cw*0.07, ch*0.52, 1.1],[cw*0.91, ch*0.5, 1.3],[cw*0.76, ch*0.54, 0.9]] as [number,number,number][]) {
        drawSmallTree(tx2, ty2, ts2);
      }

      // 제목 패널
      const titleY = ch * 0.23;
      ctx.save(); ctx.globalAlpha = 0.22;
      roundRect(ctx, cw/2-175, titleY - 36, 350, 90, 20); ctx.fillStyle = '#fff'; ctx.fill();
      ctx.restore();
      cuteText('🌿 NEON SURVIVOR', cw/2, titleY, '#1b5e20', 30);
      cuteText('잔망루피와 친구들', cw/2, titleY + 30, '#388e3c', 18);

      // 플레이어 스프라이트 미리보기
      const sprY = ch * 0.44 + Math.sin(t*1.5)*7;
      if (sprites?.player?.naturalWidth) {
        ctx.save(); ctx.shadowBlur = 22; ctx.shadowColor = '#ffaacc';
        ctx.drawImage(sprites.player, cw/2-40, sprY, 80, 80); ctx.restore();
      } else {
        ctx.fillStyle = '#ff88cc'; ctx.beginPath(); ctx.arc(cw/2, sprY+40, 36, 0, Math.PI*2); ctx.fill();
      }
      ctx.save(); ctx.globalAlpha = 0.15 + Math.sin(t*1.5)*0.05;
      ctx.beginPath(); ctx.ellipse(cw/2, sprY+84, 24, 6, 0, 0, Math.PI*2);
      ctx.fillStyle = '#000'; ctx.fill(); ctx.restore();

      // 부제
      ctx.fillStyle = 'rgba(15,60,15,0.7)'; ctx.font = '13px Arial';
      ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.shadowBlur = 0;
      ctx.fillText('WASD · 방향키 이동  ·  자동 공격  ·  레벨업 강화', cw/2, ch*0.64);

      // 시작 버튼
      btn((cw-240)/2, ch*0.62, 240, 70, '▶  게임 시작', '#2e7d32');

      // 하단 힌트
      ctx.fillStyle = 'rgba(10,50,10,0.5)'; ctx.font = '12px Arial';
      ctx.fillText('모바일 · 태블릿: 터치 드래그로 이동', cw/2, ch*0.88);

      // 적 미리보기 (플레이어 양옆)
      const previews: Array<{ key: 'slime'|'ghost'|'goblin', ox: number, ot: number }> = [
        { key: 'slime', ox: -150, ot: 0 }, { key: 'ghost', ox: 150, ot: 1 }, { key: 'goblin', ox: -280, ot: 2 },
      ];
      for (const pe of previews) {
        if (sprites?.[pe.key]?.naturalWidth) {
          const ey = ch * 0.45 + Math.sin(t*1.1+pe.ot)*8;
          if (cw/2 + pe.ox - 20 > 0 && cw/2 + pe.ox + 20 < cw) {
            ctx.save(); ctx.globalAlpha = 0.6; ctx.shadowBlur = 8; ctx.shadowColor = '#44aa44';
            if (pe.key === 'ghost') ctx.filter = 'invert(1) brightness(1.2) saturate(0.6)';
            ctx.drawImage(sprites[pe.key], cw/2+pe.ox-20, ey, 40, 40); ctx.restore();
          }
        }
      }
    }

    function drawSmallTree(x: number, y: number, s: number) {
      ctx.fillStyle = '#6d4c41'; ctx.fillRect(x-4*s, y, 8*s, 18*s);
      ctx.fillStyle = '#4caf50'; ctx.beginPath(); ctx.arc(x, y-12*s, 20*s, 0, Math.PI*2); ctx.fill();
      ctx.fillStyle = '#388e3c'; ctx.beginPath(); ctx.arc(x-9*s, y-4*s, 14*s, 0, Math.PI*2); ctx.fill();
      ctx.beginPath(); ctx.arc(x+8*s, y-5*s, 13*s, 0, Math.PI*2); ctx.fill();
    }

    // ── HUD ───────────────────────────────────────────────────────────────
    function drawHUD(_t: number, cw: number, ch: number) {
      if (state.phase === 'gameover') return;
      const p = state.player;

      // XP 바 (상단)
      ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(0, 0, cw, 24);
      const xpPct = Math.min(state.exp / state.nextExp, 1);
      roundRect(ctx, 1, 1, (cw-2) * xpPct, 22, 11);
      const xpG = ctx.createLinearGradient(0, 0, cw, 0);
      xpG.addColorStop(0, '#66bb6a'); xpG.addColorStop(0.5, '#a5d6a7'); xpG.addColorStop(1, '#66bb6a');
      ctx.fillStyle = xpG; ctx.fill();
      roundRect(ctx, 3, 2, (cw-6) * xpPct, 9, 4);
      ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.fill();
      ctx.fillStyle = 'white'; ctx.font = 'bold 11px Arial'; ctx.textAlign = 'center';
      ctx.textBaseline = 'middle'; ctx.shadowBlur = 0;
      ctx.fillText(`⭐ LV ${state.level}  ·  ${state.exp} / ${state.nextExp} XP`, cw/2, 12);

      // 하단 HUD 바 (XP 바 바로 아래)
      const hudH = 36, hudY = 24;
      ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(0, hudY, cw, hudH);

      // HP 바 (왼쪽)
      const hpW = Math.min(cw * 0.28, 180);
      ctx.fillStyle = '#ff4488'; ctx.font = '16px Arial'; ctx.textAlign = 'left';
      ctx.textBaseline = 'middle'; ctx.fillText('♥', 8, hudY + hudH/2);
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      roundRect(ctx, 28, hudY+8, hpW, 20, 10); ctx.fill();
      const hpPct = Math.max(p.hp / p.maxHp, 0);
      const hpG = ctx.createLinearGradient(28, 0, 28+hpW, 0);
      hpG.addColorStop(0, '#ff4488'); hpG.addColorStop(1, '#ff88bb');
      ctx.fillStyle = hpG; roundRect(ctx, 28, hudY+8, hpW*hpPct, 20, 10); ctx.fill();
      ctx.fillStyle = 'white'; ctx.font = 'bold 10px Arial'; ctx.textAlign = 'center';
      ctx.fillText(`${Math.ceil(p.hp)} / ${p.maxHp}`, 28 + hpW/2, hudY + hudH/2);

      // 파워업 중 표시
      if (p.powerTimer > 0) {
        ctx.fillStyle = '#ffee55'; ctx.font = 'bold 11px Arial'; ctx.textAlign = 'left';
        ctx.shadowBlur = 6; ctx.shadowColor = '#ffaa00';
        ctx.fillText(`⚡ POWER ${p.powerTimer.toFixed(1)}s`, 32, hudY + hudH + 12);
        ctx.shadowBlur = 0;
      }

      // 시간 (중앙)
      const mm = Math.floor(state.time/60).toString().padStart(2,'0');
      const ss = Math.floor(state.time%60).toString().padStart(2,'0');
      ctx.fillStyle = '#e8f5e9'; ctx.font = 'bold 18px monospace'; ctx.textAlign = 'center';
      ctx.textBaseline = 'middle'; ctx.shadowBlur = 4; ctx.shadowColor = '#4caf50';
      ctx.fillText(`${mm}:${ss}`, cw/2, hudY + hudH/2); ctx.shadowBlur = 0;

      // 처치 수 (중앙 아래)
      ctx.fillStyle = 'rgba(200,255,200,0.65)'; ctx.font = '10px Arial';
      ctx.fillText(`처치 ${state.killCount}`, cw/2, hudY + hudH/2 + 13);

    }

    // ── 레벨업 ────────────────────────────────────────────────────────────
    function drawLevelUp(t: number, cw: number, ch: number) {
      ctx.fillStyle = 'rgba(0,0,0,0.68)'; ctx.fillRect(0, 0, cw, ch);
      const titleY = ch/2 - 115 + Math.sin(t*3)*3;
      cuteText('🌟 LEVEL UP! 🌟', cw/2, titleY, '#ffdd44', 32);
      ctx.fillStyle = 'rgba(200,255,200,0.65)'; ctx.font = '14px Arial';
      ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.shadowBlur = 0;
      ctx.fillText('강화를 선택하세요', cw/2, titleY + 28);

      const rects = getCardRects(cw, ch, state.upgradeChoices);
      for (let i = 0; i < state.upgradeChoices.length; i++) {
        const u = state.upgradeChoices[i], r = rects[i];
        const sc = r.scale;
        ctx.save();
        roundRect(ctx, r.x+3, r.y+5, r.w, r.h, 18*sc); ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fill();
        roundRect(ctx, r.x, r.y, r.w, r.h, 18*sc);
        const cg = ctx.createLinearGradient(r.x, r.y, r.x, r.y+r.h);
        cg.addColorStop(0, '#162a16'); cg.addColorStop(1, '#0d1a0d');
        ctx.fillStyle = cg; ctx.fill();
        ctx.strokeStyle = u.color; ctx.lineWidth = 2;
        ctx.shadowBlur = 12; ctx.shadowColor = u.color; ctx.stroke(); ctx.shadowBlur = 0;
        roundRect(ctx, r.x+4, r.y+4, r.w-8, 28*sc, 12*sc); ctx.fillStyle = 'rgba(255,255,255,0.06)'; ctx.fill();
        ctx.restore();

        ctx.fillStyle = u.color; ctx.font = `${Math.round(36*sc)}px Arial`; ctx.textAlign = 'center';
        ctx.shadowBlur = 10; ctx.shadowColor = u.color;
        ctx.fillText(u.icon, r.x+r.w/2, r.y+54*sc); ctx.shadowBlur = 0;
        cuteText(u.name, r.x+r.w/2, r.y+82*sc, u.color, Math.round(13*sc), 'center', false);
        ctx.fillStyle = 'rgba(200,255,200,0.6)'; ctx.font = `${Math.round(11*sc)}px Arial`; ctx.textAlign = 'center';
        ctx.textBaseline = 'alphabetic';
        const words = u.description.split(' ');
        let line = '', ly = r.y+104*sc;
        for (const w of words) {
          const test = line ? line+' '+w : w;
          if (ctx.measureText(test).width > r.w-18*sc && line) { ctx.fillText(line, r.x+r.w/2, ly); line = w; ly += 16*sc; }
          else line = test;
        }
        if (line) ctx.fillText(line, r.x+r.w/2, ly);
        const cnt = state.upgradeCounts[u.id] ?? 0;
        if (cnt > 0) {
          roundRect(ctx, r.x+r.w/2-22*sc, r.y+r.h-28*sc, 44*sc, 18*sc, 9*sc); ctx.fillStyle = u.color+'33'; ctx.fill();
          ctx.fillStyle = u.color; ctx.font = `bold ${Math.round(11*sc)}px Arial`; ctx.textAlign = 'center';
          ctx.textBaseline = 'alphabetic';
          ctx.fillText(`LV ${cnt+1}`, r.x+r.w/2, r.y+r.h-15*sc);
        }
      }
    }

    // ── 승리 화면 ─────────────────────────────────────────────────────────
    function drawVictory(t: number, cw: number, ch: number) {
      ctx.fillStyle = 'rgba(0,0,0,0.75)'; ctx.fillRect(0, 0, cw, ch);
      const bw = 340, bh = 320, bx = (cw - bw) / 2, by = (ch - bh) / 2;

      ctx.save();
      roundRect(ctx, bx+4, by+6, bw, bh, 22); ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fill();
      roundRect(ctx, bx, by, bw, bh, 22);
      const cbg = ctx.createLinearGradient(bx, by, bx, by+bh);
      cbg.addColorStop(0, '#1a3a0a'); cbg.addColorStop(1, '#0d2006');
      ctx.fillStyle = cbg; ctx.fill();
      ctx.strokeStyle = '#aaee44'; ctx.lineWidth = 2.5;
      ctx.shadowBlur = 20; ctx.shadowColor = '#aaee44'; ctx.stroke(); ctx.shadowBlur = 0;
      ctx.restore();

      // 반짝이 파티클 효과
      for (let i = 0; i < 6; i++) {
        const a = t * 1.5 + i * Math.PI / 3;
        const r = 120 + Math.sin(t * 2 + i) * 20;
        ctx.save(); ctx.globalAlpha = 0.5 + Math.sin(t * 3 + i) * 0.3;
        ctx.fillStyle = ['#ffee44','#ffcc00','#aaee44','#ffffff'][i % 4];
        ctx.font = '18px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('✨', cw/2 + Math.cos(a) * r, ch/2 + Math.sin(a) * r * 0.4 - 20);
        ctx.restore();
      }

      cuteText('🎉 성공! 🎉', cw/2, by + 62, '#aaee44', 34);
      cuteText('10분 생존 달성!', cw/2, by + 100, '#ccff66', 20);

      ctx.fillStyle = 'rgba(200,255,150,0.55)'; ctx.font = '13px Arial';
      ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.shadowBlur = 0;
      ctx.fillText('잔망루피와 친구들을 물리쳤어요!', cw/2, by + 130);

      const rows: [string, string, string][] = [
        ['⭐', '최대 레벨', `LV. ${state.level}`],
        ['🗡', '처치한 적', `${state.killCount}`],
      ];
      rows.forEach(([icon, label, value], i) => {
        const ry = by + 162 + i * 44;
        ctx.fillStyle = 'rgba(255,255,255,0.06)'; roundRect(ctx, bx+18, ry-14, bw-36, 36, 10); ctx.fill();
        ctx.font = '17px Arial'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.fillStyle = 'rgba(200,255,150,0.75)'; ctx.fillText(`${icon}  ${label}`, bx+32, ry+4);
        ctx.font = 'bold 16px Arial'; ctx.textAlign = 'right'; ctx.fillStyle = '#ddffaa';
        ctx.fillText(value, bx+bw-32, ry+4);
      });

      btn((cw-240)/2, ch/2 + 80, 240, 66, '🏠  메인화면으로', '#2e7d32');
    }

    // ── 게임 오버 ─────────────────────────────────────────────────────────
    function drawGameOver(_t: number, cw: number, ch: number) {
      ctx.fillStyle = 'rgba(0,0,0,0.85)'; ctx.fillRect(0, 0, cw, ch);
      const L = gameoverLayout(cw, ch);

      ctx.save();
      roundRect(ctx, L.bx+4, L.by+6, L.bw, L.bh, 22); ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fill();
      roundRect(ctx, L.bx, L.by, L.bw, L.bh, 22);
      const cbg = ctx.createLinearGradient(L.bx, L.by, L.bx, L.by+L.bh);
      cbg.addColorStop(0, '#2a0a0a'); cbg.addColorStop(1, '#160404');
      ctx.fillStyle = cbg; ctx.fill();
      ctx.strokeStyle = '#ff4466'; ctx.lineWidth = 2;
      ctx.shadowBlur = 16; ctx.shadowColor = '#ff4466'; ctx.stroke(); ctx.shadowBlur = 0;
      ctx.restore();

      cuteText('💀 GAME OVER', cw/2, L.by + 56, '#ff4466', 30);

      const mm = Math.floor(state.time/60).toString().padStart(2,'0');
      const ss = Math.floor(state.time%60).toString().padStart(2,'0');
      const rows: [string, string, string][] = [
        ['⏱', '생존 시간', `${mm}:${ss}`],
        ['⭐', '최대 레벨', `LV. ${state.level}`],
        ['🗡', '처치한 적', `${state.killCount}`],
      ];
      rows.forEach(([icon, label, value], i) => {
        const ry = L.by + 96 + i * 44;
        ctx.fillStyle = 'rgba(255,255,255,0.06)'; roundRect(ctx, L.bx+18, ry-14, L.bw-36, 36, 10); ctx.fill();
        ctx.font = '17px Arial'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.fillStyle = 'rgba(255,200,200,0.75)'; ctx.fillText(`${icon}  ${label}`, L.bx+32, ry+4);
        ctx.font = 'bold 16px Arial'; ctx.textAlign = 'right'; ctx.fillStyle = '#ffccdd';
        ctx.fillText(value, L.bx+L.bw-32, ry+4);
      });

      btn(L.btnX, L.btnY, L.btnW, L.btnH, '↺  다시 시작', '#cc2244');
    }

    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('touchstart', onTouchStart);
      canvas.removeEventListener('touchmove', onTouchMove);
      canvas.removeEventListener('touchend', onTouchEnd);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      style={{ position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', cursor: 'default', touchAction: 'none' }}
    />
  );
}
