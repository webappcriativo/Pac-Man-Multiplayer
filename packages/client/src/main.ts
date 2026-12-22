import { CLASSIC_LAYOUT, FIXED_DT, Game, LANDSCAPE_LAYOUT, type LevelLayout } from "@pacman/shared";
import { createHudSync } from "./hud";
import {
  attachFullscreenButton,
  attachInput,
  attachSwipe,
  attachTouchButtons,
  isTouchDevice,
} from "./input";
import { canvasSize, render } from "./render";

const canvas = document.querySelector<HTMLCanvasElement>("#game");
if (!canvas) throw new Error("Canvas #game não encontrado");

const ctx = canvas.getContext("2d");
if (!ctx) throw new Error("Canvas 2D não suportado");

const canvasEl: HTMLCanvasElement = canvas;
const context: CanvasRenderingContext2D = ctx;

// Mesmo critério do CSS do HUD lateral: tela deitada e baixa (celular na horizontal).
const landscapeQuery = window.matchMedia("(orientation: landscape) and (max-height: 500px)");

function layoutFor(landscape: boolean): LevelLayout {
  return landscape ? LANDSCAPE_LAYOUT : CLASSIC_LAYOUT;
}

function showHudFor(landscape: boolean): boolean {
  return !landscape;
}

let landscape = landscapeQuery.matches;
const game = new Game({ seed: Date.now() % 100000, layout: layoutFor(landscape) });
const syncHud = createHudSync(game);

function resizeCanvas(): void {
  const size = canvasSize(game.maze, showHudFor(landscape));
  canvasEl.width = size.width;
  canvasEl.height = size.height;
}
resizeCanvas();

landscapeQuery.addEventListener("change", () => {
  landscape = landscapeQuery.matches;
  // Mantém placar/vidas/nível; a rodada recomeça no labirinto da nova orientação.
  game.applyLayout(layoutFor(landscape));
  resizeCanvas();
});

attachInput(window, game);
attachSwipe(canvasEl, game);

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

  render(context, game, now / 1000, { showHud: showHudFor(landscape) });
  syncHud();
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);

// Evita um salto de tempo quando a aba volta a ficar visível.
document.addEventListener("visibilitychange", () => {
  last = performance.now();
  accumulator = 0;
});

// PWA: service worker só em produção (em dev ele atrapalharia o HMR do Vite).
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    void navigator.serviceWorker.register("/sw.js");
  });
}
