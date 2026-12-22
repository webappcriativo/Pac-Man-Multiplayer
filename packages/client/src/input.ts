import type { Direction, Game } from "@pacman/shared";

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
