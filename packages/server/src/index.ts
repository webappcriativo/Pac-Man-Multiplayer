import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { WebSocket, WebSocketServer, type RawData } from "ws";
import {
  CLASSIC_LAYOUT,
  DIRECTIONS,
  FIXED_DT,
  Game,
  MAX_PLAYERS,
  SNAPSHOT_RATE,
  TICK_RATE,
  createSnapshot,
  type ClientMessage,
  type Direction,
  type RoomView,
  type ServerMessage,
} from "@pacman/shared";

const PORT = Number(process.env.PORT ?? 3001);
const SNAPSHOT_EVERY = Math.max(1, Math.round(TICK_RATE / SNAPSHOT_RATE));
const LOOP_INTERVAL_MS = 10;
// Sem I/O para evitar confusão ao ditar códigos de sala.
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ";

interface Client {
  socket: WebSocket;
  id: string;
  name: string;
  roomCode: string | null;
  ready: boolean;
  lastSeq: number;
  lastDir: Direction | null;
}

interface Room {
  code: string;
  hostId: string | null;
  status: "lobby" | "playing";
  game: Game | null;
  clients: Map<string, Client>;
  tick: number;
  acks: Record<string, number>;
}

const rooms = new Map<string, Room>();

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isDirection(value: unknown): value is Direction {
  return typeof value === "string" && Object.hasOwn(DIRECTIONS, value);
}

function send(client: Client, message: ServerMessage): void {
  if (client.socket.readyState === WebSocket.OPEN) {
    client.socket.send(JSON.stringify(message));
  }
}

function broadcast(room: Room, message: ServerMessage): void {
  for (const client of room.clients.values()) send(client, message);
}

function roomOf(client: Client): Room | undefined {
  return client.roomCode ? rooms.get(client.roomCode) : undefined;
}

function roomView(room: Room): RoomView {
  return {
    code: room.code,
    hostId: room.hostId,
    status: room.status,
    players: [...room.clients.values()].map((client) => ({
      id: client.id,
      name: client.name,
      ready: client.ready,
      score: room.game?.player(client.id)?.score ?? 0,
    })),
  };
}

function generateCode(): string {
  for (;;) {
    let code = "";
    for (let i = 0; i < 4; i++) {
      code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)] ?? "A";
    }
    if (!rooms.has(code)) return code;
  }
}

function createRoom(): Room {
  const room: Room = {
    code: generateCode(),
    hostId: null,
    status: "lobby",
    game: null,
    clients: new Map(),
    tick: 0,
    acks: {},
  };
  rooms.set(room.code, room);
  return room;
}

function handleJoin(client: Client, message: { room?: string; name: string }): void {
  const name = message.name.trim().slice(0, 12) || "Jogador";
  client.name = name;

  let room: Room | undefined;
  if (message.room) {
    room = rooms.get(message.room.trim().toUpperCase());
    if (!room) {
      send(client, { type: "error", message: "Sala não encontrada" });
      return;
    }
    if (room.status === "playing") {
      send(client, { type: "error", message: "Partida em andamento nessa sala" });
      return;
    }
    if (room.clients.size >= MAX_PLAYERS) {
      send(client, { type: "error", message: "Sala cheia" });
      return;
    }
  } else {
    room = createRoom();
  }

  room.clients.set(client.id, client);
  client.roomCode = room.code;
  room.hostId ??= client.id;

  send(client, {
    type: "welcome",
    playerId: client.id,
    room: roomView(room),
    layout: CLASSIC_LAYOUT.name,
  });
  broadcast(room, { type: "room", room: roomView(room) });
}

function handleReady(client: Client, ready: boolean): void {
  const room = roomOf(client);
  if (!room || room.status !== "lobby") return;
  client.ready = ready;
  broadcast(room, { type: "room", room: roomView(room) });
}

function handleStart(client: Client): void {
  const room = roomOf(client);
  if (!room || room.status !== "lobby") return;

  if (room.hostId !== client.id) {
    send(client, { type: "error", message: "Só o anfitrião pode iniciar" });
    return;
  }

  const others = [...room.clients.values()].filter((other) => other.id !== client.id);
  if (others.some((other) => !other.ready)) {
    send(client, { type: "error", message: "Todos os jogadores precisam estar prontos" });
    return;
  }

  room.status = "playing";
  room.tick = 0;
  room.acks = {};
  room.game = new Game({
    seed: Math.floor(Math.random() * 1_000_000_000),
    layout: CLASSIC_LAYOUT,
    players: [...room.clients.values()].map((player) => ({ id: player.id, name: player.name })),
  });

  for (const player of room.clients.values()) {
    player.lastSeq = 0;
    player.lastDir = null;
    player.ready = false;
  }

  broadcast(room, { type: "started", layout: CLASSIC_LAYOUT.name, tick: 0 });
  broadcast(room, { type: "room", room: roomView(room) });
}

function handleInput(client: Client, seq: number, dir: Direction): void {
  const room = roomOf(client);
  if (!room?.game || room.status !== "playing") return;
  if (seq <= client.lastSeq) return;
  client.lastSeq = seq;
  client.lastDir = dir;
  room.acks[client.id] = seq;
}

function handleRestart(client: Client): void {
  const room = roomOf(client);
  if (!room?.game) return;
  if (room.hostId !== client.id) return;
  if (room.game.status !== "gameover" && room.game.status !== "won") return;
  room.game.restart();
  room.tick = 0;
}

function handleMessage(client: Client, raw: RawData): void {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw.toString());
  } catch {
    send(client, { type: "error", message: "Mensagem inválida" });
    return;
  }
  if (!isRecord(parsed) || typeof parsed.type !== "string") return;

  const message = parsed as unknown as ClientMessage;
  switch (message.type) {
    case "join":
      if (!client.roomCode && typeof message.name === "string") handleJoin(client, message);
      break;
    case "ready":
      if (typeof message.ready === "boolean") handleReady(client, message.ready);
      break;
    case "start":
      handleStart(client);
      break;
    case "input":
      if (typeof message.seq === "number" && isDirection(message.dir)) {
        handleInput(client, message.seq, message.dir);
      }
      break;
    case "restart":
      handleRestart(client);
      break;
  }
}

function handleDisconnect(client: Client): void {
  const room = roomOf(client);
  client.roomCode = null;
  if (!room) return;

  room.clients.delete(client.id);
  room.game?.removePlayer(client.id);

  if (room.hostId === client.id) {
    room.hostId = room.clients.keys().next().value ?? null;
  }

  if (room.clients.size === 0) {
    rooms.delete(room.code);
    return;
  }

  broadcast(room, { type: "room", room: roomView(room) });
}

/** Um passo de simulação (60 Hz) em todas as salas ativas. */
function tickRooms(): void {
  for (const room of rooms.values()) {
    const game = room.game;
    if (room.status !== "playing" || !game) continue;

    for (const client of room.clients.values()) {
      if (client.lastDir) game.setDesiredDirection(client.lastDir, client.id);
    }

    game.update(FIXED_DT);
    room.tick++;

    for (const event of game.drainEvents()) {
      broadcast(room, { type: "event", event });
    }

    if (room.tick % SNAPSHOT_EVERY === 0) {
      broadcast(room, {
        type: "snapshot",
        snapshot: createSnapshot(game, room.tick, room.acks),
      });
    }
  }
}

let last = performance.now();
let accumulator = 0;

setInterval(() => {
  const now = performance.now();
  accumulator += Math.min((now - last) / 1000, 0.25);
  last = now;
  while (accumulator >= FIXED_DT) {
    tickRooms();
    accumulator -= FIXED_DT;
  }
}, LOOP_INTERVAL_MS);

const httpServer = createServer((_req, res) => {
  res.writeHead(200, { "content-type": "text/plain; charset=utf-8" });
  res.end("Pac-Man Multiplayer server");
});

const wss = new WebSocketServer({ server: httpServer });

wss.on("connection", (socket) => {
  const client: Client = {
    socket,
    id: randomUUID(),
    name: "Jogador",
    roomCode: null,
    ready: false,
    lastSeq: 0,
    lastDir: null,
  };

  socket.on("message", (data) => handleMessage(client, data));
  socket.on("close", () => handleDisconnect(client));
  socket.on("error", () => handleDisconnect(client));
});

httpServer.listen(PORT, () => {
  console.log(`Servidor ouvindo em http://localhost:${PORT}`);
  console.log(
    `Tick: ${TICK_RATE} Hz | Snapshots: ${SNAPSHOT_RATE} Hz | Salas: ${MAX_PLAYERS} jogadores`,
  );
});
