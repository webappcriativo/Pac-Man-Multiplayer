export interface Vec2 {
  x: number;
  y: number;
}

export const DIRECTIONS = {
  up: { x: 0, y: -1 },
  left: { x: -1, y: 0 },
  down: { x: 0, y: 1 },
  right: { x: 1, y: 0 },
} as const satisfies Record<string, Vec2>;

export type Direction = keyof typeof DIRECTIONS;

export const OPPOSITE: Record<Direction, Direction> = {
  up: "down",
  left: "right",
  down: "up",
  right: "left",
};

/** Ordem clássica de desempate da IA dos fantasmas. */
export const GHOST_TURN_ORDER: readonly Direction[] = ["up", "left", "down", "right"];

/** Entidade que se move pelo labirinto em coordenadas de tile. */
export interface Mover {
  pos: Vec2;
  dir: Direction | null;
  desiredDir: Direction | null;
}
