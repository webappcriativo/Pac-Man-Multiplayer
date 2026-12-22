import {
  DIRECTIONS,
  type Direction,
  type Game,
  type Ghost,
  type Maze,
  type Pacman,
} from "@pacman/shared";

export const TILE = 16;

const WALL_COLOR = "#2121de";
const DOOR_COLOR = "#ffb8ff";
const PELLET_COLOR = "#ffb8ae";
const PACMAN_COLOR = "#ffe600";
const PLAYER_COLORS = ["#ffe600", "#ff7edb", "#7ef9ff", "#ffb852"] as const;
const FRIGHTENED_COLOR = "#2121ff";
const EYE_COLOR = "#2121ff";

export interface RenderOptions {
  /** Desenha o HUD dentro do canvas (desligado no modo horizontal, que usa o HUD lateral). */
  showHud?: boolean;
}

/** Espaco reservado acima do labirinto quando o HUD do canvas está visível. */
export function mazeOriginY(showHud: boolean): number {
  return showHud ? 48 : 0;
}

export function canvasSize(maze: Maze, showHud: boolean): { width: number; height: number } {
  return {
    width: maze.width * TILE,
    height: mazeOriginY(showHud) + maze.height * TILE + (showHud ? 32 : 0),
  };
}

export function render(
  ctx: CanvasRenderingContext2D,
  game: Game,
  time: number,
  options: RenderOptions = {},
): void {
  const showHud = options.showHud ?? true;
  const originY = mazeOriginY(showHud);
  const { width, height } = canvasSize(game.maze, showHud);

  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, width, height);

  drawMaze(ctx, game.maze, originY);
  drawPellets(ctx, game, time, originY);

  const dying = game.status === "dying";
  if (!dying) {
    for (const ghost of game.ghosts) drawGhost(ctx, game, ghost, time, originY);
    game.players.forEach((player, index) => {
      drawPacman(
        ctx,
        player.pacman,
        time,
        originY,
        PLAYER_COLORS[index % PLAYER_COLORS.length] ?? PACMAN_COLOR,
      );
    });
  }

  if (showHud) drawHud(ctx, game, width, height);
  drawOverlay(ctx, game, originY);
}

function drawMaze(ctx: CanvasRenderingContext2D, maze: Maze, originY: number): void {
  const inset = 5;
  ctx.lineWidth = 2;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  for (let y = 0; y < maze.height; y++) {
    for (let x = 0; x < maze.width; x++) {
      const kind = maze.tileAt(x, y);
      const px = x * TILE;
      const py = originY + y * TILE;

      if (kind === "door") {
        ctx.strokeStyle = DOOR_COLOR;
        ctx.beginPath();
        ctx.moveTo(px, py + TILE / 2);
        ctx.lineTo(px + TILE, py + TILE / 2);
        ctx.stroke();
        continue;
      }

      if (kind !== "wall") continue;

      const openTop = !maze.isWall(x, y - 1);
      const openBottom = !maze.isWall(x, y + 1);
      const openLeft = !maze.isWall(x - 1, y);
      const openRight = !maze.isWall(x + 1, y);

      ctx.strokeStyle = WALL_COLOR;
      ctx.beginPath();
      if (openTop) {
        ctx.moveTo(px + (openLeft ? inset : 0), py + inset);
        ctx.lineTo(px + TILE - (openRight ? inset : 0), py + inset);
      }
      if (openBottom) {
        ctx.moveTo(px + (openLeft ? inset : 0), py + TILE - inset);
        ctx.lineTo(px + TILE - (openRight ? inset : 0), py + TILE - inset);
      }
      if (openLeft) {
        ctx.moveTo(px + inset, py + (openTop ? inset : 0));
        ctx.lineTo(px + inset, py + TILE - (openBottom ? inset : 0));
      }
      if (openRight) {
        ctx.moveTo(px + TILE - inset, py + (openTop ? inset : 0));
        ctx.lineTo(px + TILE - inset, py + TILE - (openBottom ? inset : 0));
      }
      ctx.stroke();
    }
  }
}

function drawPellets(
  ctx: CanvasRenderingContext2D,
  game: Game,
  time: number,
  originY: number,
): void {
  const blink = 0.55 + 0.45 * Math.sin(time * 6);
  for (let y = 0; y < game.maze.height; y++) {
    for (let x = 0; x < game.maze.width; x++) {
      const kind = game.pelletAt(x, y);
      if (kind === 0) continue;

      const cx = (x + 0.5) * TILE;
      const cy = originY + (y + 0.5) * TILE;

      ctx.fillStyle = PELLET_COLOR;
      if (kind === 1) {
        ctx.fillRect(cx - 1.5, cy - 1.5, 3, 3);
      } else {
        ctx.globalAlpha = blink;
        ctx.beginPath();
        ctx.arc(cx, cy, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    }
  }
}

function drawPacman(
  ctx: CanvasRenderingContext2D,
  pacman: Pacman,
  time: number,
  originY: number,
  color: string,
): void {
  const cx = pacman.pos.x * TILE;
  const cy = originY + pacman.pos.y * TILE;
  const radius = TILE * 0.78;

  const base =
    pacman.dir === "up"
      ? -Math.PI / 2
      : pacman.dir === "down"
        ? Math.PI / 2
        : pacman.dir === "left"
          ? Math.PI
          : 0;
  const mouth =
    pacman.dir === null ? 0.3 * Math.PI : (0.06 + Math.abs(Math.sin(time * 12)) * 0.28) * Math.PI;

  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.arc(cx, cy, radius, base + mouth, base - mouth + Math.PI * 2);
  ctx.closePath();
  ctx.fill();
}

function drawGhost(
  ctx: CanvasRenderingContext2D,
  game: Game,
  ghost: Ghost,
  time: number,
  originY: number,
): void {
  const cx = ghost.pos.x * TILE;
  const cy = originY + ghost.pos.y * TILE;
  const radius = TILE * 0.72;

  const frightened = game.frightened && ghost.state === "active";
  const flashing = frightened && game.frightenedTimer < 2 && Math.floor(time * 8) % 2 === 0;
  const eaten = ghost.state === "eaten";

  if (!eaten) {
    const color = frightened ? (flashing ? "#ffffff" : FRIGHTENED_COLOR) : ghost.color;
    drawGhostBody(ctx, cx, cy, radius, color);
  }

  drawGhostFace(ctx, cx, cy, radius, ghost.dir, frightened);
}

function drawGhostBody(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  color: string,
): void {
  const top = cy - radius * 0.2;
  const bottom = cy + radius;
  const humps = 3;
  const humpWidth = (radius * 2) / humps;

  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(cx, top, radius, Math.PI, 0);
  ctx.lineTo(cx + radius, bottom);
  for (let i = 0; i < humps; i++) {
    const xRight = cx + radius - i * humpWidth;
    const xLeft = xRight - humpWidth;
    ctx.quadraticCurveTo((xRight + xLeft) / 2, bottom - humpWidth * 0.7, xLeft, bottom);
  }
  ctx.closePath();
  ctx.fill();
}

function drawGhostFace(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  dir: Direction | null,
  frightened: boolean,
): void {
  if (frightened) {
    ctx.fillStyle = "#fff";
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(cx + side * radius * 0.35, cy - radius * 0.15, radius * 0.18, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = Math.max(1.5, radius * 0.12);
    ctx.beginPath();
    const halfWidth = radius * 0.55;
    const mouthY = cy + radius * 0.5;
    ctx.moveTo(cx - halfWidth, mouthY);
    for (let i = 0; i < 4; i++) {
      ctx.lineTo(
        cx - halfWidth + ((i + 1) * halfWidth) / 2,
        mouthY + (i % 2 === 0 ? -radius * 0.18 : radius * 0.18),
      );
    }
    ctx.stroke();
    return;
  }

  const look = dir ? DIRECTIONS[dir] : { x: 0, y: 0 };
  for (const side of [-1, 1]) {
    const ex = cx + side * radius * 0.4;
    const ey = cy - radius * 0.2;
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.ellipse(ex, ey, radius * 0.28, radius * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = EYE_COLOR;
    ctx.beginPath();
    ctx.arc(
      ex + look.x * radius * 0.12,
      ey + look.y * radius * 0.12,
      radius * 0.15,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }
}

function drawHud(ctx: CanvasRenderingContext2D, game: Game, width: number, height: number): void {
  ctx.textBaseline = "middle";
  ctx.font = "bold 14px monospace";
  ctx.fillStyle = "#fff";

  ctx.textAlign = "left";
  ctx.fillText(`PONTOS ${game.score}`, 12, 24);

  ctx.textAlign = "right";
  ctx.fillText(`NÍVEL ${game.level}`, width - 12, 24);

  const livesY = height - 16;
  for (let i = 0; i < game.lives; i++) {
    const x = 18 + i * 24;
    ctx.fillStyle = PACMAN_COLOR;
    ctx.beginPath();
    ctx.arc(x, livesY, 7, 0.25 * Math.PI, 1.75 * Math.PI);
    ctx.lineTo(x, livesY);
    ctx.fill();
  }

  if (game.frightened) {
    ctx.textAlign = "right";
    ctx.fillStyle = FRIGHTENED_COLOR;
    ctx.fillText("ASSUSTADOS!", width - 12, livesY);
  }
}

function drawOverlay(ctx: CanvasRenderingContext2D, game: Game, originY: number): void {
  let title: string | null = null;
  let subtitle: string | null = null;

  switch (game.status) {
    case "ready":
      title = "PRONTO!";
      break;
    case "gameover":
      title = "FIM DE JOGO";
      subtitle = "Pressione R para reiniciar";
      break;
    case "won":
      title = "NÍVEL COMPLETO!";
      subtitle = `Nível ${game.level + 1} em breve...`;
      break;
    default:
      return;
  }

  const width = game.maze.width * TILE;
  const cy = originY + (game.maze.height * TILE) / 2;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  ctx.font = "bold 22px monospace";
  const titleWidth = ctx.measureText(title).width;
  ctx.font = "bold 14px monospace";
  const subtitleWidth = subtitle ? ctx.measureText(subtitle).width : 0;
  const boxWidth = Math.max(titleWidth, subtitleWidth) + 40;

  ctx.fillStyle = "rgba(0, 0, 0, 0.85)";
  ctx.fillRect(width / 2 - boxWidth / 2, cy - 44, boxWidth, subtitle ? 88 : 56);

  ctx.font = "bold 22px monospace";
  ctx.fillStyle = PACMAN_COLOR;
  ctx.fillText(title, width / 2, cy - 12);

  if (subtitle) {
    ctx.font = "bold 14px monospace";
    ctx.fillStyle = "#fff";
    ctx.fillText(subtitle, width / 2, cy + 20);
  }
}
