// mobsfx.js: the new zombies' effects (fx.js calls mobFx first for every floor
// event). Cosmetic stream only; sounds the floor didn't already ask for.
import { cosmetic as cr } from './rng.js';
import { ROOM_H } from './consts.js';
import { PAL } from './render.js';
import { audio } from './audio.js';

const TAUNTS = {
  'maitre-d:summon': ['TABLE FOR TWO!', 'SEAT THEM!'], 'middle-manager:summon': ["LET'S CIRCLE BACK!", 'ALL HANDS!'], 'doorman:charge': ['NO TICKET!', 'OUT!'],
};
export function mobFx(fx, e, floor) {
  const P = (n, x, y, vx0, vx1, vy0, vy1, life, cols, size = 1, grav = 300, bounce = false) => { for (let k = 0; k < n; k++) fx.part(x, y, cr.range(vx0, vx1), cr.range(vy0, vy1), cr.range(life * 0.6, life), cols[k % cols.length], size, grav, bounce); };
  switch (e.t) {
    case 'shieldBlock': P(4, e.x, e.y, e.dir * 20, e.dir * 70, -60, 10, 0.25, [PAL.white, '#9ae8ff', PAL.yellow], 1, 200); if (cr.chance(0.25)) fx.texts.push({ x: e.x, y: e.y - 8, s: 'CLANG', c: '#9ae8ff', life: 0.5, max: 0.5 }); return true;
    case 'shieldUp': fx.word(e.x, e.y - 18, cr.pick(['SHIELD UP!', 'CLONG!']), '#9ae8ff', 1); P(5, e.x, e.y, -40, 40, -80, -20, 0.3, [PAL.white, '#9ae8ff'], 1, 200); return true;
    case 'armourPing': P(3, e.x, e.y, e.dir * 20, e.dir * 80, -70, 0, 0.2, [PAL.yellow, PAL.white], 1, 200); if (cr.chance(0.2)) fx.texts.push({ x: e.x, y: e.y - 6, s: 'PING', c: '#c8d4e4', life: 0.45, max: 0.45 }); return true;
    case 'armourTurn': fx.texts.push({ x: e.x, y: e.y - 6, s: 'TURNED!', c: '#c8d4e4', life: 0.7, max: 0.7 }); return true;
    case 'mascotWobble': fx.texts.push({ x: e.x, y: e.y - 4, s: cr.pick(['SQUEAK', 'WOBBLE', 'BOING']), c: '#b48aff', life: 0.6, max: 0.6 }); return true;
    case 'mascotRip': P(16, e.x, ROOM_H - 20, -90, 90, -160, -30, 0.8, ['#7a5ad8', '#b48aff', '#f4efe6', '#e8b890'], 1, 400, true); fx.word(e.x, ROOM_H - 50, 'RRRIP!', '#b48aff', 2); fx.shake(2); return true;
    case 'sacBurst': P(14, e.x, e.y, -70, 70, -40, 80, 0.7, ['#7bd84a', '#c8ff9a', '#4a8a2a'], cr.chance(0.4) ? 2 : 1, 500, true); fx.word(e.x, e.y + 10, cr.pick(['SPLORCH!', 'BLORP!']), '#c8ff9a', 2); fx.shake(3); return true;
    case 'gasCloud': for (let k = 0; k < 14; k++) fx.puffs.push({ x: e.x + cr.range(-14, 14), y: e.y + cr.range(-8, 8), r: cr.range(4, 9), vx: cr.range(-6, 6), vy: cr.range(-4, 1), life: cr.range(2.4, 3), max: 3, delay: cr.range(0, 0.2), smoke: true, toxic: true, grey: false }); fx.word(e.x, e.y - 20, 'HSSSS', '#c8f070', 1); return true;
    case 'fireBurst': P(18, e.x, e.y, -90, 90, -150, -20, 0.6, [PAL.yellow, PAL.orange, '#e0461e', '#fff6c8'], cr.chance(0.4) ? 2 : 1, 200); fx.word(e.x, e.y - 22, 'FWOOMP!', PAL.orange, 2); fx.flash = Math.max(fx.flash, 0.2); fx.flashColor = '255,138,42'; return true;
    case 'heroIgnite': P(8, e.x, e.y, -30, 30, -70, -20, 0.4, [PAL.orange, PAL.yellow], 1, -40); fx.texts.push({ x: e.x, y: e.y - 14, s: 'ON FIRE!', c: PAL.orange, life: 0.9, max: 0.9 }); return true;
    case 'heroBurn': P(2, e.x + cr.range(-4, 4), e.y, -10, 10, -50, -20, 0.35, [PAL.orange, PAL.yellow], 1, -40); return true;
    case 'execWind': fx.texts.push({ x: e.x, y: e.y - 6, s: '!', c: PAL.orange, life: 0.3, max: 0.3 }); return true;
    case 'janitorSlide': fx.dust(e.x, ROOM_H, 3); fx.texts.push({ x: e.x, y: ROOM_H - 32, s: 'SQUEAK', c: '#9ae8ff', life: 0.6, max: 0.6 }); return true;
    case 'bossWind': {
      fx.texts.push({ x: e.x, y: e.y - 8, s: e.k === 'summon' ? '!!' : '!', c: e.k === 'swipe' || e.k === 'lash' ? PAL.red : PAL.orange, life: 0.45, max: 0.45 });
      if (e.k === 'summon' || e.k === 'fling') fx.shake(2);
      // a taunt over the boss as it calls its help or charges (Santa's sack has its own HO HO HO)
      const b = floor?.bossZ?.bossId, line = TAUNTS[`${b}:${e.k}`];
      if (line) fx.texts.push({ x: e.x, y: e.y - 18, s: cr.pick(line), c: PAL.white, life: 1.2, max: 1.2 });
      return true;
    }
    case 'addIn': fx.dust(e.x, e.y, 5); P(4, e.x, e.y - 10, -30, 30, -60, -10, 0.4, ['#b0a898'], 1, 200); return true;
    case 'sackFling': P(8, e.x, e.y, e.face * 20, e.face * 90, -90, -20, 0.4, ['#6a4a2a', '#8a6a3a'], 1, 300); fx.word(e.x, e.y - 16, 'HO HO HO!', '#f4efe6', 2); return true;
    case 'arenaSeal': fx.shake(4); fx.alarmT = 1.5; for (const x of e.doors || []) fx.dust(x, ROOM_H, 6); return true;
    case 'bossDown': fx.white = 3; fx.shake(9); fx.word(e.x, e.y - 30, cr.pick(['BOSS DOWN!', 'K.O.!', 'FINISHED!']), PAL.yellow, 3); P(24, e.x, e.y, -140, 140, -220, -40, 1, [PAL.yellow, PAL.white, PAL.orange, '#c8ff9a'], 2, 400, true); fx.showBanner?.('BOSS DOWN', e.name, PAL.yellow, { life: 2.2, subScale: 2 }); audio.sfx('chain-sting', { vary: false, vol: 1, rate: 0.8 }); return true;
    case 'grateRattle': P(4, e.x, e.y, -20, 20, 0, 40, 0.5, ['#8a8270', '#6a6e78'], 1, 200); return true;
    case 'grateBurst': P(16, e.x, e.y, -90, 90, -40, 120, 0.9, ['#6a6e78', '#8a8f9c', '#4a3a30'], cr.chance(0.4) ? 2 : 1, 500, true); fx.word(e.x, e.y + 26, 'SKITTER!', PAL.red, 2); fx.alarmT = Math.max(fx.alarmT || 0, 0.8); return true;
    case 'thrownHit': fx.word(e.x, e.y - 12, e.kind === 'bottle' ? 'CRASH!' : e.kind === 'goo' ? 'SPLAT!' : 'BONK!', e.kind === 'goo' ? '#c8ff9a' : PAL.white, 1); P(5, e.x, e.y, -40, 40, -60, -10, 0.3, e.kind === 'bottle' ? ['#9ae8a0', '#e0c860', PAL.white] : e.kind === 'goo' ? ['#7bd84a', '#c8ff9a'] : ['#8a5a30', PAL.white], 1, 300); return true;
    case 'thrownBreak': P(e.kind === 'bottle' ? 8 : 4, e.x, e.y, -50, 50, -70, -10, 0.4, e.kind === 'bottle' ? ['#9ae8a0', '#e0c860', PAL.white, '#fff6e0'] : e.kind === 'goo' ? ['#7bd84a', '#c8ff9a'] : ['#5a3a20', '#c8a060'], 1, 300, true); if (e.kind === 'bottle') fx.texts.push({ x: e.x, y: e.y - 8, s: 'FIZZ', c: '#fff6e0', life: 0.5, max: 0.5 }); return true;
    case 'gooDrip': return true;
    case 'siegeEnd':
      if (!e.boss) return false;
      fx.showBanner(e.early ? 'THE ARENA OPENS' : 'THE SEAL LIFTS', e.early ? 'TAKE YOUR PRIZE' : 'IT IS STILL IN THERE', e.early ? PAL.green : PAL.orange, { life: 2 });
      for (const dx of e.doors || []) for (let k = 0; k < 10; k++) fx.part(dx + cr.range(-4, 4), cr.range(10, 30), cr.range(-90, 90), cr.range(-120, 20), cr.range(0.3, 0.8), k % 3 ? PAL.yellow : PAL.white, 1, 380);
      return true;
    case 'deskHit': P(6, e.x, e.y, -60, 60, -90, -20, 0.5, ['#5a3a20', '#8a5a30', PAL.white], 1, 400, true); return true;
    case 'deskBreak': P(22, e.x, e.y, -120, 120, -200, -40, 1, ['#5a3a20', '#8a5a30', '#c8c0b0', '#3a3e44'], 2, 500, true); fx.word(e.x, e.y - 30, 'DESK DOWN!', PAL.yellow, 2); fx.shake(5); return true;
    case 'variantDrop': P(4, e.x, e.y, -20, 20, -60, -20, 0.4, [e.kind === 'snack' ? '#ff8ab0' : PAL.green, PAL.white], 1, 200); return true;
  }
  return false;
}
