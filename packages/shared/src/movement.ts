import type { Maze } from "./maze";
import { EPS, tileOf } from "./math";
import {
  DIRECTIONS,
  GHOST_TURN_ORDER,
  OPPOSITE,
  type Direction,
  type Mover,
  type Vec2,
} from "./types";

/** Decide a direção a seguir em cada centro de tile (pode retornar null para parar). */
export type DecideFn = (tile: Vec2, current: Direction | null) => Direction | null;

/**
 * Move uma entidade ao longo do grid por `distance` tiles.
 *
 * Regras clássicas: a inversão de sentido pode acontecer a qualquer momento;
 * curvas e paradas só acontecem no centro de um tile, e só se o tile de
 * destino for transitável.
 */
export function moveMover(
  mover: Mover,
  maze: Maze,
  distance: number,
  canUseDoor: boolean,
  decide: DecideFn,
): void {
  if (mover.desiredDir && mover.dir && mover.desiredDir === OPPOSITE[mover.dir]) {
    mover.dir = mover.desiredDir;
  }

  let remaining = distance;
  let guard = 0;

  while (remaining > EPS && guard++ < 64) {
    // No centro de um tile: ponto de decisão (curva, parada...).
    if (isAtTileCenter(mover.pos)) {
      const tile = tileOf(mover.pos);
      const chosen = decide(tile, mover.dir);
      if (chosen && maze.canMove(tile, chosen, canUseDoor)) {
        mover.dir = chosen;
      } else if (mover.dir && !maze.canMove(tile, mover.dir, canUseDoor)) {
        mover.dir = null;
      }
    }

    if (!mover.dir) {
      // Parado: só consegue partir se estiver centralizado no eixo
      // perpendicular e houver caminho na direção desejada.
      const desired = mover.desiredDir;
      if (!desired) break;
      const horizontal = desired === "left" || desired === "right";
      if (!isCenteredOnAxis(mover.pos, horizontal)) break;
      if (!maze.canMove(tileOf(mover.pos), desired, canUseDoor)) break;
      mover.dir = desired;
    }

    const dir = mover.dir;
    const horizontal = dir === "left" || dir === "right";
    const sign = dir === "right" || dir === "down" ? 1 : -1;
    const value = horizontal ? mover.pos.x : mover.pos.y;

    // Próximo centro de tile à frente. Centros ficam em coordenadas n + 0.5.
    let nextCenter = Math.round(value - 0.5) + 0.5;
    if (sign > 0 ? nextCenter <= value + EPS : nextCenter >= value - EPS) {
      nextCenter += sign;
    }

    const toCenter = Math.abs(nextCenter - value);
    const step = Math.min(remaining, toCenter);

    if (horizontal) mover.pos.x += sign * step;
    else mover.pos.y += sign * step;
    remaining -= step;

    if (step >= toCenter - EPS) {
      if (horizontal) mover.pos.x = nextCenter;
      else mover.pos.y = nextCenter;
    }

    wrapX(mover.pos, maze.width);
  }
}

/** Verdadeiro quando a posição está exatamente no centro de um tile. */
export function isAtTileCenter(pos: Vec2): boolean {
  return (
    Math.abs(pos.x - (Math.round(pos.x - 0.5) + 0.5)) < EPS &&
    Math.abs(pos.y - (Math.round(pos.y - 0.5) + 0.5)) < EPS
  );
}

/** Verdadeiro quando a coordenada perpendicular ao movimento está centralizada. */
function isCenteredOnAxis(pos: Vec2, horizontal: boolean): boolean {
  const value = horizontal ? pos.y : pos.x;
  return Math.abs(value - (Math.round(value - 0.5) + 0.5)) < EPS;
}

/** Túneis laterais: atravessar a borda esquerda leva à direita, e vice-versa. */
export function wrapX(pos: Vec2, width: number): void {
  if (pos.x < -0.5) pos.x += width;
  else if (pos.x >= width - 0.5) pos.x -= width;
}

/**
 * BFS no labirinto: primeira direção do caminho mais curto entre dois tiles.
 * Usada pelos fantasmas comidos voltando para a casa.
 */
export function bfsDirection(
  maze: Maze,
  from: Vec2,
  to: Vec2,
  canUseDoor = false,
): Direction | null {
  const wrap = (x: number): number => ((x % maze.width) + maze.width) % maze.width;
  const start: Vec2 = { x: wrap(from.x), y: from.y };
  const goal: Vec2 = { x: wrap(to.x), y: to.y };
  const key = (p: Vec2): string => `${p.x},${p.y}`;

  if (key(start) === key(goal)) return null;

  const queue: Array<{ pos: Vec2; first: Direction | null }> = [{ pos: start, first: null }];
  const seen = new Set<string>([key(start)]);

  while (queue.length > 0) {
    const current = queue.shift();
    if (!current) break;

    for (const dir of GHOST_TURN_ORDER) {
      const delta = DIRECTIONS[dir];
      const next: Vec2 = { x: wrap(current.pos.x + delta.x), y: current.pos.y + delta.y };
      const nextKey = key(next);
      if (seen.has(nextKey)) continue;
      if (!maze.isWalkable(next.x, next.y, canUseDoor)) continue;

      const first = current.first ?? dir;
      if (nextKey === key(goal)) return first;

      seen.add(nextKey);
      queue.push({ pos: next, first });
    }
  }

  return null;
}
