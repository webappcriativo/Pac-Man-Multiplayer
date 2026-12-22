import type { Direction, Mover, Vec2 } from "./types";

export class Pacman implements Mover {
  pos: Vec2;
  dir: Direction | null;
  desiredDir: Direction | null;

  constructor(pos: Vec2, dir: Direction | null = "left") {
    this.pos = { ...pos };
    this.dir = dir;
    this.desiredDir = null;
  }

  reset(pos: Vec2): void {
    this.pos = { ...pos };
    this.dir = "left";
    this.desiredDir = null;
  }

  setDesiredDirection(dir: Direction): void {
    this.desiredDir = dir;
  }
}
