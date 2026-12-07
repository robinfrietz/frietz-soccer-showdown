// Everything the eye sees: the pitch and its markings, the two teams, the ball,
// the scoreboard, the GOAL! banner and the title / full-time screens. Drawing
// only — no rules live here, the world hands it a state to paint.

import { CENTRE, FONT, PALETTE, PITCH, PLAYER, TEAMS } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_GOAL = 'goal';
export const SCREEN_FULLTIME = 'fulltime';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const W = 1280;
  const H = 720;

  function fitCanvas() {
    const scale = Math.min(window.innerWidth / W, window.innerHeight / H);
    canvas.width = W;
    canvas.height = H;
    canvas.style.width = `${Math.floor(W * scale)}px`;
    canvas.style.height = `${Math.floor(H * scale)}px`;
  }
  fitCanvas();
  window.addEventListener('resize', fitCanvas);

  function drawPitch() {
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, W, H);
    // Mowed stripes.
    const stripes = 12;
    for (let i = 0; i < stripes; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? PALETTE.pitchA : PALETTE.pitchB;
      ctx.fillRect(PITCH.x + (i * PITCH.width) / stripes, PITCH.y, PITCH.width / stripes, PITCH.height);
    }
    ctx.strokeStyle = PALETTE.line;
    ctx.lineWidth = 3;
    ctx.strokeRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
    // Halfway line and centre circle + spot.
    ctx.beginPath();
    ctx.moveTo(CENTRE.x, PITCH.y);
    ctx.lineTo(CENTRE.x, PITCH.y + PITCH.height);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(CENTRE.x, CENTRE.y, 92, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = PALETTE.line;
    ctx.beginPath();
    ctx.arc(CENTRE.x, CENTRE.y, 4, 0, Math.PI * 2);
    ctx.fill();
    // Penalty boxes, six-yard boxes and penalty spots, both ends.
    for (const side of [0, 1]) {
      const left = side === 0;
      const boxW = 168;
      const boxH = 340;
      const sixW = 66;
      const sixH = 200;
      const bx = left ? PITCH.x : PITCH.x + PITCH.width - boxW;
      const by = CENTRE.y - boxH / 2;
      ctx.strokeRect(bx, by, boxW, boxH);
      const sx = left ? PITCH.x : PITCH.x + PITCH.width - sixW;
      const sy = CENTRE.y - sixH / 2;
      ctx.strokeRect(sx, sy, sixW, sixH);
      const px = left ? PITCH.x + 118 : PITCH.x + PITCH.width - 118;
      ctx.beginPath();
      ctx.arc(px, CENTRE.y, 4, 0, Math.PI * 2);
      ctx.fill();
      // Corner arcs.
      const cx = left ? PITCH.x : PITCH.x + PITCH.width;
      const cyTop = PITCH.y;
      const cyBottom = PITCH.y + PITCH.height;
      ctx.beginPath();
      ctx.arc(cx, cyTop, 14, side === 0 ? 0 : Math.PI / 2, side === 0 ? Math.PI / 2 : Math.PI);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cyBottom, 14, side === 0 ? -Math.PI / 2 : Math.PI, side === 0 ? 0 : Math.PI * 1.5);
      ctx.stroke();
    }
    // Goals: white frames with a net grid, sticking out past each goal line.
    for (const side of [0, 1]) {
      const left = side === 0;
      const gx = left ? PITCH.x - PITCH.goalDepth : PITCH.x + PITCH.width;
      const gy = CENTRE.y - PITCH.goalMouth / 2;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4;
      ctx.strokeRect(gx, gy, PITCH.goalDepth, PITCH.goalMouth);
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 1;
      for (let i = 1; i < 4; i += 1) {
        const x = gx + (i * PITCH.goalDepth) / 4;
        ctx.beginPath();
        ctx.moveTo(x, gy);
        ctx.lineTo(x, gy + PITCH.goalMouth);
        ctx.stroke();
      }
      for (let i = 1; i < 6; i += 1) {
        const y = gy + (i * PITCH.goalMouth) / 6;
        ctx.beginPath();
        ctx.moveTo(gx, y);
        ctx.lineTo(gx + PITCH.goalDepth, y);
        ctx.stroke();
      }
    }
  }

  function drawPlayer(p, controlled) {
    // Soft shadow under the player.
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(p.x + 2, p.y + PLAYER.radius - 2, PLAYER.radius, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    if (controlled) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, PLAYER.radius + 6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - PLAYER.radius - 16);
      ctx.lineTo(p.x - 6, p.y - PLAYER.radius - 26);
      ctx.lineTo(p.x + 6, p.y - PLAYER.radius - 26);
      ctx.closePath();
      ctx.fill();
    }
    const team = TEAMS[p.team];
    ctx.fillStyle = team.colour;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = team.dark;
    ctx.lineWidth = 2;
    ctx.stroke();
    // Facing tick, so the direction of play reads at a glance.
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + p.faceX * (PLAYER.radius + 6), p.y + p.faceY * (PLAYER.radius + 6));
    ctx.stroke();
    // Shirt number.
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 15px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.num), p.x, p.y + 1);
    // Stamina bar above the controlled player only.
    if (controlled) {
      const w = 44;
      const h = 5;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      roundRect(ctx, p.x - w / 2, p.y - PLAYER.radius - 12, w, h, 2);
      ctx.fill();
      ctx.fillStyle = p.stamina > 30 ? '#7ee787' : '#ffd23e';
      roundRect(ctx, p.x - w / 2, p.y - PLAYER.radius - 12, (w * p.stamina) / 100, h, 2);
      ctx.fill();
    }
  }

  function drawBall(ball) {
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(ball.x + 3, ball.y + 5, 9, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.ball;
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#222';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#222';
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawConfetti(confetti) {
    for (const c of confetti) {
      ctx.globalAlpha = Math.max(0, Math.min(1, c.life));
      ctx.fillStyle = c.color;
      ctx.fillRect(c.x - 3, c.y - 3, 6, 6);
    }
    ctx.globalAlpha = 1;
  }

  function drawHud(state) {
    ctx.fillStyle = PALETTE.hud;
    ctx.fillRect(0, 0, W, 56);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `bold 24px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const minutes = Math.floor(state.clock);
    const clockText = state.phase === 'fulltime' ? 'FULL TIME' : `${minutes}'`;
    ctx.fillText(`${TEAMS[0].short}  ${state.score[0]} — ${state.score[1]}  ${TEAMS[1].short}`, W / 2 - 130, 28);
    ctx.fillStyle = PALETTE.banner;
    ctx.fillText(clockText, W / 2 + 190, 28);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `16px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText('FRITZ SOCCER SHOWDOWN', 16, 28);
    ctx.textAlign = 'right';
    const hint = state.phase === 'play' ? 'WASD move · Shift sprint · J pass · K shoot · R restart' : '';
    ctx.fillText(hint, W - 16, 28);
  }

  function drawGoalBanner(state) {
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = PALETTE.banner;
    ctx.font = `bold 96px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(state.bannerText, W / 2, H / 2 - 30);
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 32px ${FONT}`;
    ctx.fillText(`${TEAMS[state.bannerTeam].name} — ${state.score[0]} : ${state.score[1]}`, W / 2, H / 2 + 50);
  }

  function drawTitle(state) {
    ctx.fillStyle = 'rgba(6,20,12,0.78)';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 64px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('FRITZ SOCCER SHOWDOWN', W / 2, 190);
    ctx.fillStyle = PALETTE.banner;
    ctx.font = `bold 28px ${FONT}`;
    ctx.fillText('5 v 5  ·  You are the Blues  ·  90 minutes, one second a minute', W / 2, 250);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `20px ${FONT}`;
    const lines = [
      'WASD / Arrows — move (you control the Blue nearest the ball)',
      'Shift — sprint (watch the stamina bar)    J / X — pass    K / Space — shoot',
      'Mouse click — pass toward cursor    Right-click / M — shoot toward cursor',
      'Score more than the Crimson Rivals before full time.  R — restart',
    ];
    lines.forEach((line, i) => ctx.fillText(line, W / 2, 330 + i * 36));
    ctx.fillStyle = PALETTE.banner;
    ctx.font = `bold 30px ${FONT}`;
    ctx.fillText('Press ENTER or click to kick off', W / 2, 540);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `16px ${FONT}`;
    ctx.fillText(`Best result this browser: ${state.bestLine ?? ''}`, W / 2, 590);
  }

  function drawFullTime(state) {
    ctx.fillStyle = 'rgba(6,20,12,0.82)';
    ctx.fillRect(0, 0, W, H);
    const won = state.score[0] > state.score[1];
    const drawn = state.score[0] === state.score[1];
    const result = drawn ? 'DRAW' : won ? 'YOU WIN!' : 'YOU LOSE';
    ctx.fillStyle = won ? '#7ee787' : drawn ? PALETTE.banner : '#ff8a80';
    ctx.font = `bold 72px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(result, W / 2, 250);
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 44px ${FONT}`;
    ctx.fillText(`${TEAMS[0].name} ${state.score[0]} — ${state.score[1]} ${TEAMS[1].name}`, W / 2, 340);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `22px ${FONT}`;
    ctx.fillText('Full time — 90 minutes played. Press ENTER or R to play again.', W / 2, 420);
  }

  function draw(state, screen) {
    drawPitch();
    for (const p of state.players) drawPlayer(p, state.controlled[0] === state.players.indexOf(p));
    drawBall(state.ball);
    drawConfetti(state.confetti);
    drawHud(state);
    if (screen === SCREEN_GOAL || state.phase === 'goal') drawGoalBanner(state);
    else if (screen === SCREEN_TITLE) drawTitle(state);
    else if (screen === SCREEN_FULLTIME) drawFullTime(state);
  }

  return { draw, fitCanvas };
}
