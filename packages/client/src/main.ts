import { FIXED_DT, Game } from "@pacman/shared";
import { createHudSync } from "./hud";
import {
  attachFullscreenButton,
  attachInput,
  attachSwipe,
  attachTouchButtons,
  isTouchDevice,
} from "./input";
import { CANVAS_HEIGHT, CANVAS_WIDTH, render } from "./render";

const canvas = document.querySelector<HTMLCanvasElement>("#game");
if (!canvas) throw new Error("Canvas #game não encontrado");

const ctx = canvas.getContext("2d");
if (!ctx) throw new Error("Canvas 2D não suportado");

const context: CanvasRenderingContext2D = ctx;
canvas.width = CANVAS_WIDTH;
canvas.height = CANVAS_HEIGHT;

const game = new Game({ seed: Date.now() % 100000 });
const syncHud = createHudSync(game);

attachInput(window, game);
attachSwipe(canvas, game);

if (isTouchDevice()) {
  document.querySelector<HTMLElement>("#touch-controls")?.removeAttribute("hidden");
  attachTouchButtons(game);
  attachFullscreenButton();
}

let last = performance.now();
let accumulator = 0;

function frame(now: number): void {
  const elapsed = Math.min((now - last) / 1000, 0.25);
  last = now;
  accumulator += elapsed;

  while (accumulator >= FIXED_DT) {
    game.update(FIXED_DT);
    accumulator -= FIXED_DT;
  }

  render(context, game, now / 1000);
  syncHud();
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);

// Evita um salto de tempo quando a aba volta a ficar visível.
document.addEventListener("visibilitychange", () => {
  last = performance.now();
  accumulator = 0;
});
