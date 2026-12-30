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
});

hud.bindEngine(engine);

// Welcome tip on first launch
hud.showNotice('请点击地面「阵」位建塔，随后点击「击鼓开阵」迎战妖潮', 'info');
