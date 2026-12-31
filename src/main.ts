import './style.css';
import { GameEngine } from './game/GameEngine';
import { HudController } from './ui/HudController';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
const hudRoot = document.getElementById('hud-root') as HTMLElement | null;

if (!canvas || !hudRoot) {
  throw new Error('Missing #game-canvas or #hud-root in DOM');
}

const hud = new HudController(hudRoot);

const engine = new GameEngine(canvas, {
  onStateChange: (snapshot) => {
    hud.update(snapshot);
  },
  onNotice: (text, tone) => {
    hud.showNotice(text, tone);
  },
  onScrollBanner: (event) => {
    hud.showScrollBanner(event);
  },
  onTowerBadgesFrame: (badges) => {
    hud.updateTowerBadges(badges);
  },
});

hud.bindEngine(engine);

// Expose engine hook on window for automated scenic preview capture & debugging
(window as unknown as { __inkTdEngine?: GameEngine }).__inkTdEngine = engine;
