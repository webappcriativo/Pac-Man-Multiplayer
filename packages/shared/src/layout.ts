import { GHOST_CONFIGS, type GhostKind } from "./ghosts";
import { MAZE_ROWS } from "./maze";
import type { Vec2 } from "./types";

/** Descreve um labirinto e as posições-chave que a simulação usa. */
export interface LevelLayout {
  readonly name: string;
  readonly rows: readonly string[];
  readonly pacmanSpawn: Vec2;
  /** Centro da casa dos fantasmas (destino dos fantasmas comidos). */
  readonly houseCenter: Vec2;
  /** Tile da porta da casa: os fantasmas saem pela coluna dele, subindo. */
  readonly doorTile: Vec2;
  readonly ghostStarts: Record<GhostKind, Vec2>;
  readonly scatterCorners: Record<GhostKind, Vec2>;
}

/** Layout clássico 28x31, usado em telas em retrato. */
export const CLASSIC_LAYOUT: LevelLayout = {
  name: "classic",
  rows: MAZE_ROWS,
  pacmanSpawn: { x: 13.5, y: 23.5 },
  houseCenter: { x: 13.5, y: 14.5 },
  doorTile: { x: 13, y: 12 },
  ghostStarts: {
    blinky: { ...GHOST_CONFIGS.blinky.start },
    pinky: { ...GHOST_CONFIGS.pinky.start },
    inky: { ...GHOST_CONFIGS.inky.start },
    clyde: { ...GHOST_CONFIGS.clyde.start },
  },
  scatterCorners: {
    blinky: { ...GHOST_CONFIGS.blinky.scatterCorner },
    pinky: { ...GHOST_CONFIGS.pinky.scatterCorner },
    inky: { ...GHOST_CONFIGS.inky.scatterCorner },
    clyde: { ...GHOST_CONFIGS.clyde.scatterCorner },
  },
};

/**
 * Labirinto próprio para telas na horizontal: 36x20, mais largo que alto,
 * para aproveitar a tela deitada. Mesma convenção de caracteres do clássico.
 */
export const LANDSCAPE_ROWS: readonly string[] = [
  "####################################",
  "#................##................#",
  "#o###.####.#####.##.#####.####.###o#",
  "#.###.####.#####.##.#####.####.###.#",
  "#..................................#",
  "#.###.##.########..########.##.###.#",
  "#..................................#",
  "#.............###--###.............#",
  "#.............#      #.............#",
  "          .   #      #   .          ",
  "#.............#      #.............#",
  "#.............########.............#",
  "#..................................#",
  "#.###.####.#####.##.#####.####.###.#",
  "#..................................#",
  "#.###.####.#####.##.#####.####.###.#",
  "#o###.####.#####.##.#####.####.###o#",
  "#.###.####.#####.##.#####.####.###.#",
  "#..................................#",
  "####################################",
];

export const LANDSCAPE_LAYOUT: LevelLayout = {
  name: "landscape",
  rows: LANDSCAPE_ROWS,
  pacmanSpawn: { x: 17.5, y: 14.5 },
  houseCenter: { x: 17.5, y: 9.5 },
  doorTile: { x: 17, y: 7 },
  ghostStarts: {
    blinky: { x: 17.5, y: 6.5 },
    pinky: { x: 17.5, y: 9.5 },
    inky: { x: 15.5, y: 9.5 },
    clyde: { x: 19.5, y: 9.5 },
  },
  scatterCorners: {
    blinky: { x: 35, y: 0 },
    pinky: { x: 0, y: 0 },
    inky: { x: 35, y: 19 },
    clyde: { x: 0, y: 19 },
  },
};
