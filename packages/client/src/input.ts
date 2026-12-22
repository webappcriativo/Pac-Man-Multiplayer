import { DIRECTIONS, type Direction, type Game } from "@pacman/shared";

const SWIPE_THRESHOLD = 24;

const KEY_DIRECTIONS: Record<string, Direction> = {
  ArrowUp: "up",
  KeyW: "up",
  ArrowLeft: "left",
  KeyA: "left",
  ArrowDown: "down",
  KeyS: "down",
  ArrowRight: "right",
  KeyD: "right",
};

export function attachInput(target: Window, game: Game): void {
  target.addEventListener("keydown", (event) => {
    const dir = KEY_DIRECTIONS[event.code];
    if (dir) {
      event.preventDefault();
      game.setDesiredDirection(dir);
      return;
    }

    if (event.code === "KeyR") {
      game.restart();
    }
  });
}

/** Swipe no canvas: funciona em qualquer dispositivo com tela de toque. */
export function attachSwipe(canvas: HTMLCanvasElement, game: Game): void {
  let startX = 0;
  let startY = 0;
  let tracking = false;

  canvas.addEventListener(
    "touchstart",
    (event) => {
      const touch = event.changedTouches[0];
      if (!touch) return;
      startX = touch.clientX;
      startY = touch.clientY;
      tracking = true;
      event.preventDefault();
    },
    { passive: false },
  );

  canvas.addEventListener(
    "touchmove",
    (event) => {
      if (!tracking) return;
      const touch = event.changedTouches[0];
      if (!touch) return;

      const dx = touch.clientX - startX;
      const dy = touch.clientY - startY;
      if (Math.abs(dx) < SWIPE_THRESHOLD && Math.abs(dy) < SWIPE_THRESHOLD) return;

      if (Math.abs(dx) > Math.abs(dy)) {
        game.setDesiredDirection(dx > 0 ? "right" : "left");
      } else {
        game.setDesiredDirection(dy > 0 ? "down" : "up");
      }

      // Reinicia o gesto para permitir swipes contínuos sem levantar o dedo.
      startX = touch.clientX;
      startY = touch.clientY;
      event.preventDefault();
    },
    { passive: false },
  );

  canvas.addEventListener(
    "touchend",
    (event) => {
      tracking = false;
      event.preventDefault();
    },
    { passive: false },
  );

  canvas.addEventListener("touchcancel", () => {
    tracking = false;
  });
}

/** D-pad virtual e botão de reiniciar (elementos presentes no HTML). */
export function attachTouchButtons(game: Game): void {
  const buttons = document.querySelectorAll<HTMLButtonElement>(".dpad-btn");
  for (const button of buttons) {
    const dir = button.dataset.dir;
    if (!dir || !Object.hasOwn(DIRECTIONS, dir)) continue;

    button.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      game.setDesiredDirection(dir as Direction);
    });
  }

  document
    .querySelector<HTMLButtonElement>("#restart-btn")
    ?.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      game.restart();
    });
}

export function isTouchDevice(): boolean {
  return window.matchMedia("(pointer: coarse)").matches || navigator.maxTouchPoints > 0;
}
