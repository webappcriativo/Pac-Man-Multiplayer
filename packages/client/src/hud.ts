import type { Game } from "@pacman/shared";

/**
 * Sincroniza o HUD lateral (exibido no modo horizontal) com o estado do jogo
 * ativo. `getGame` é consultado a cada frame, então funciona para o jogo solo
 * e para o online. Retorna uma função para ser chamada a cada frame.
 */
export function createHudSync(getGame: () => Game): () => void {
  const scoreEl = document.querySelector<HTMLElement>("#hud-score");
  const levelEl = document.querySelector<HTMLElement>("#hud-level");
  const livesEl = document.querySelector<HTMLElement>("#hud-lives");
  if (!scoreEl || !levelEl || !livesEl) return () => {};

  let score = -1;
  let level = -1;
  let lives = -1;

  return () => {
    const game = getGame();

    if (game.score !== score) {
      score = game.score;
      scoreEl.textContent = String(score);
    }

    if (game.level !== level) {
      level = game.level;
      levelEl.textContent = String(level);
    }

    if (game.lives !== lives) {
      lives = game.lives;
      livesEl.replaceChildren(
        ...Array.from({ length: Math.max(0, lives) }, () => {
          const icon = document.createElement("span");
          icon.className = "hud-life";
          return icon;
        }),
      );
    }
  };
}
