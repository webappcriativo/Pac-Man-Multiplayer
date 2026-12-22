import { DIRECTIONS, type Direction, type Vec2 } from "./types";

export type TileKind = "wall" | "door" | "empty" | "pellet" | "power";

/**
 * Labirinto clássico 28x31.
 *
 * `#` parede · `.` pellet · `o` power pellet · `-` porta da casa dos fantasmas
 * · espaço = corredor vazio (usado nos túneis laterais e na casa).
 */
export const MAZE_ROWS: readonly string[] = [
  "############################",
  "#............##............#",
  "#.####.#####.##.#####.####.#",
  "#o####.#####.##.#####.####o#",
  "#.####.#####.##.#####.####.#",
  "#..........................#",
  "#.####.##.########.##.####.#",
  "#.####.##.########.##.####.#",
  "#......##....##....##......#",
  "######.##### ## #####.######",
  "     #.##### ## #####.#     ",
  "     #.##          ##.#     ",
  "     #.## ###--### ##.#     ",
  "######.## #      # ##.######",
  "      .   #      #   .      ",
  "######.## #      # ##.######",
  "     #.## ######## ##.#     ",
  "     #.##          ##.#     ",
  "     #.## ######## ##.#     ",
  "######.## ######## ##.######",
  "#............##............#",
  "#.####.#####.##.#####.####.#",
  "#.####.#####.##.#####.####.#",
  "#o..##.......  .......##..o#",
  "###.##.##.########.##.##.###",
  "###.##.##.########.##.##.###",
  "#......##....##....##......#",
  "#.##########.##.##########.#",
  "#.##########.##.##########.#",
  "#..........................#",
  "############################",
];

export class Maze {
  readonly width: number;
  readonly height: number;
  private readonly rows: readonly string[];

  constructor(rows: readonly string[] = MAZE_ROWS) {
    if (rows.length === 0) throw new Error("Mapa vazio");
    const width = rows[0]?.length ?? 0;
    for (const row of rows) {
      if (row.length !== width) {
        throw new Error("Todas as linhas do mapa devem ter o mesmo tamanho");
      }
    }
    this.rows = rows;
    this.width = width;
    this.height = rows.length;
  }

  /** Colunas se conectam nas bordas (túneis laterais). */
  private charAt(x: number, y: number): string {
    if (y < 0 || y >= this.height) return "#";
    const wrappedX = ((x % this.width) + this.width) % this.width;
    return this.rows[y]?.[wrappedX] ?? "#";
  }

  tileAt(x: number, y: number): TileKind {
    switch (this.charAt(x, y)) {
      case "#":
        return "wall";
      case "-":
        return "door";
      case ".":
        return "pellet";
      case "o":
        return "power";
      default:
        return "empty";
    }
  }

  isWall(x: number, y: number): boolean {
    return this.tileAt(x, y) === "wall";
  }

  isWalkable(x: number, y: number, canUseDoor = false): boolean {
    const tile = this.tileAt(x, y);
    return tile !== "wall" && (tile !== "door" || canUseDoor);
  }

  canMove(tile: Vec2, dir: Direction, canUseDoor = false): boolean {
    const delta = DIRECTIONS[dir];
    return this.isWalkable(tile.x + delta.x, tile.y + delta.y, canUseDoor);
  }

  walkableDirections(tile: Vec2, canUseDoor = false): Direction[] {
    return (Object.keys(DIRECTIONS) as Direction[]).filter((dir) =>
      this.canMove(tile, dir, canUseDoor),
    );
  }
}
