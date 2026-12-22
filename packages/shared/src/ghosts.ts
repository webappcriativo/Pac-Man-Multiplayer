import { centerOf, dist2, tileOf } from "./math";
import type { Maze } from "./maze";
import { pick, type Rng } from "./rng";
import {
  DIRECTIONS,
  GHOST_TURN_ORDER,
  OPPOSITE,
  type Direction,
  type Mover,
  type Vec2,
} from "./types";

export type GhostKind = "blinky" | "pinky" | "inky" | "clyde";

export type GhostState = "house" | "exiting" | "active" | "eaten";

export interface GhostConfig {
  readonly kind: GhostKind;
  readonly nickname: string;
  readonly color: string;
  readonly scatterCorner: Vec2;
  readonly start: Vec2;
  readonly releaseTime: number;
}

export const GHOST_CONFIGS: Record<GhostKind, GhostConfig> = {
  blinky: {
    kind: "blinky",
    nickname: "Blinky",
    color: "#ff0000",
    scatterCorner: { x: 26, y: 0 },
    start: { x: 13.5, y: 11.5 },
    releaseTime: 0,
  },
  pinky: {
    kind: "pinky",
    nickname: "Pinky",
    color: "#ffb8ff",
    scatterCorner: { x: 1, y: 0 },
    start: { x: 13.5, y: 14.5 },
    releaseTime: 2,
  },
  inky: {
    kind: "inky",
    nickname: "Inky",
    color: "#00ffff",
    scatterCorner: { x: 26, y: 30 },
    start: { x: 11.5, y: 14.5 },
    releaseTime: 5,
  },
  clyde: {
    kind: "clyde",
    nickname: "Clyde",
    color: "#ffb852",
    scatterCorner: { x: 1, y: 30 },
    start: { x: 15.5, y: 14.5 },
    releaseTime: 8,
  },
};

export class Ghost implements Mover {
  readonly kind: GhostKind;
  pos: Vec2;
  dir: Direction | null;
  desiredDir: Direction | null = null;
  state: GhostState;
  releaseTimer: number;
  bobPhase = 0;
  /** Posição inicial e canto de scatter (definidos pelo layout do nível). */
  start: Vec2;
  scatterCorner: Vec2;

  constructor(kind: GhostKind) {
    this.kind = kind;
    const config = GHOST_CONFIGS[kind];
    this.start = { ...config.start };
    this.scatterCorner = { ...config.scatterCorner };
    this.pos = { ...this.start };
    this.dir = kind === "blinky" ? "left" : null;
    this.state = kind === "blinky" ? "active" : "house";
    this.releaseTimer = config.releaseTime;
  }

  get color(): string {
    return GHOST_CONFIGS[this.kind].color;
  }

  reset(): void {
    this.pos = { ...this.start };
    this.dir = this.kind === "blinky" ? "left" : null;
    this.state = this.kind === "blinky" ? "active" : "house";
    this.releaseTimer = GHOST_CONFIGS[this.kind].releaseTime;
    this.bobPhase = 0;
  }
}

/**
 * Tile-alvo de cada fantasma, seguindo a IA clássica:
 * Blinky persegue direto, Pinky mira 4 tiles à frente, Inky usa o vetor
 * Blinky → Pac-Man e Clyde foge quando está perto.
 */
export function ghostTarget(
  ghost: Ghost,
  pacmanTile: Vec2,
  pacmanDir: Direction | null,
  blinkyTile: Vec2,
  mode: "scatter" | "chase",
): Vec2 {
  const corner = ghost.scatterCorner;
  if (mode === "scatter") return corner;

  const ahead = pacmanDir ? DIRECTIONS[pacmanDir] : { x: 0, y: 0 };

  switch (ghost.kind) {
    case "blinky":
      return pacmanTile;
    case "pinky":
      return { x: pacmanTile.x + ahead.x * 4, y: pacmanTile.y + ahead.y * 4 };
    case "inky": {
      const pivot = { x: pacmanTile.x + ahead.x * 2, y: pacmanTile.y + ahead.y * 2 };
      return { x: pivot.x * 2 - blinkyTile.x, y: pivot.y * 2 - blinkyTile.y };
    }
    case "clyde":
      return dist2(tileOf(ghost.pos), pacmanTile) > 8 * 8 ? pacmanTile : corner;
  }
}

export interface GhostDecisionOptions {
  maze: Maze;
  target: Vec2;
  frightened: boolean;
  canUseDoor: boolean;
  rng: Rng;
}

/** Escolhe a direção do fantasma no centro de um tile (nunca inverte, exceto becos sem saída). */
export function decideGhostDirection(
  ghost: Ghost,
  options: GhostDecisionOptions,
): Direction | null {
  const tile = tileOf(ghost.pos);
  const reverse = ghost.dir ? OPPOSITE[ghost.dir] : null;
  const forward = GHOST_TURN_ORDER.filter(
    (dir) => dir !== reverse && options.maze.canMove(tile, dir, options.canUseDoor),
  );
  const pool =
    forward.length > 0
      ? forward
      : GHOST_TURN_ORDER.filter((dir) => options.maze.canMove(tile, dir, options.canUseDoor));

  if (pool.length === 0) return null;
  if (options.frightened) return pick(pool, options.rng);

  let best: Direction | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const dir of pool) {
    const delta = DIRECTIONS[dir];
    const candidate = centerOf({ x: tile.x + delta.x, y: tile.y + delta.y });
    const distance = dist2(candidate, options.target);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = dir;
    }
  }
  return best;
}
