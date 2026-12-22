import { PACMAN_SPEED_TILES } from "@pacman/shared";

const canvas = document.querySelector<HTMLCanvasElement>("#game");
if (!canvas) throw new Error("Canvas #game não encontrado");

const ctx = canvas.getContext("2d");
if (!ctx) throw new Error("Canvas 2D não suportado");

const TILE = 16;

function draw(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Placeholder: Pac-Man em um grid simples
  const x = canvas.width / 2;
  const y = canvas.height / 2;

  ctx.fillStyle = "#ffe600";
  ctx.beginPath();
  ctx.arc(x, y, TILE * 0.75, 0.25 * Math.PI, 1.75 * Math.PI);
  ctx.lineTo(x, y);
  ctx.fill();

  ctx.fillStyle = "rgba(255, 255, 255, 0.6)";
  ctx.font = "12px monospace";
  ctx.textAlign = "center";
  ctx.fillText(
    `Pac-Man Multiplayer · ${PACMAN_SPEED_TILES} tiles/s`,
    canvas.width / 2,
    canvas.height - 24,
  );
}

draw(canvas, ctx);
