import {
  CLASSIC_LAYOUT,
  FIXED_DT,
  Game,
  LANDSCAPE_LAYOUT,
  type Direction,
  type LevelLayout,
  type RoomView,
} from "@pacman/shared";
import { createHudSync } from "./hud";
import {
  attachFullscreenButton,
  attachInput,
  attachSwipe,
  attachTouchButtons,
  isTouchDevice,
  type DirectionSink,
} from "./input";
import { NetClient } from "./net";
import { OnlineSession } from "./online";
import { canvasSize, render } from "./render";

type Mode = "menu" | "solo" | "online";

const WS_URL =
  (import.meta.env.VITE_WS_URL as string | undefined) ??
  `${location.protocol === "https:" ? "wss" : "ws"}://${location.hostname}:3001`;

const landscapeQuery = window.matchMedia("(orientation: landscape) and (max-height: 500px)");

function element<T extends HTMLElement>(selector: string): T {
  const found = document.querySelector<T>(selector);
  if (!found) throw new Error(`Elemento ${selector} não encontrado`);
  return found;
}

export class App {
  private readonly canvas = element<HTMLCanvasElement>("#game");
  private readonly ctx: CanvasRenderingContext2D;

  private readonly menu = element<HTMLElement>("#menu");
  private readonly onlinePanel = element<HTMLElement>("#online-panel");
  private readonly lobby = element<HTMLElement>("#lobby");
  private readonly roomCodeEl = element<HTMLElement>("#room-code");
  private readonly playerList = element<HTMLUListElement>("#player-list");
  private readonly readyBtn = element<HTMLButtonElement>("#ready-btn");
  private readonly startBtn = element<HTMLButtonElement>("#start-btn");
  private readonly netStatus = element<HTMLElement>("#net-status");
  private readonly nameInput = element<HTMLInputElement>("#name-input");
  private readonly roomInput = element<HTMLInputElement>("#room-input");

  private mode: Mode = "menu";
  private landscape = landscapeQuery.matches;
  private soloGame = new Game({ seed: Date.now() % 100000, layout: this.layoutFor() });

  private net: NetClient | null = null;
  private session: OnlineSession | null = null;
  private room: RoomView | null = null;
  private playerId: string | null = null;
  private ready = false;
  private inputSeq = 0;

  private readonly syncHud = createHudSync(() => this.activeGame());
  private last = performance.now();
  private accumulator = 0;

  constructor() {
    const ctx = this.canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D não suportado");
    this.ctx = ctx;

    this.resizeCanvas();
    this.bindUi();
    this.bindInput();

    landscapeQuery.addEventListener("change", () => {
      this.landscape = landscapeQuery.matches;
      if (this.mode !== "online") this.soloGame.applyLayout(this.layoutFor());
      this.resizeCanvas();
    });

    document.addEventListener("visibilitychange", () => {
      this.last = performance.now();
      this.accumulator = 0;
    });

    requestAnimationFrame(this.frame);
  }

  private layoutFor(): LevelLayout {
    return this.landscape ? LANDSCAPE_LAYOUT : CLASSIC_LAYOUT;
  }

  private showHud(): boolean {
    return !this.landscape;
  }

  private activeGame(): Game {
    return this.mode === "online" && this.session ? this.session.game : this.soloGame;
  }

  private resizeCanvas(): void {
    const size = canvasSize(this.activeGame().maze, this.showHud());
    this.canvas.width = size.width;
    this.canvas.height = size.height;
  }

  private hideScreens(): void {
    this.menu.hidden = true;
    this.onlinePanel.hidden = true;
  }

  private bindUi(): void {
    element<HTMLButtonElement>("#solo-btn").addEventListener("click", () => {
      this.leaveOnline();
      this.mode = "solo";
      this.hideScreens();
      this.resizeCanvas();
    });

    element<HTMLButtonElement>("#online-btn").addEventListener("click", () => {
      this.menu.hidden = true;
      this.onlinePanel.hidden = false;
    });

    element<HTMLButtonElement>("#create-btn").addEventListener("click", () => this.connect());
    element<HTMLButtonElement>("#join-btn").addEventListener("click", () =>
      this.connect(this.roomInput.value),
    );

    element<HTMLButtonElement>("#back-btn").addEventListener("click", () => {
      this.leaveOnline();
      this.onlinePanel.hidden = true;
      this.menu.hidden = false;
    });

    this.readyBtn.addEventListener("click", () => {
      const ready = !this.ready;
      this.ready = ready;
      this.net?.send({ type: "ready", ready });
    });

    this.startBtn.addEventListener("click", () => this.net?.send({ type: "start" }));

    this.roomInput.addEventListener("input", () => {
      this.roomInput.value = this.roomInput.value.toUpperCase().slice(0, 4);
    });
  }

  private bindInput(): void {
    const sink: DirectionSink = {
      setDesiredDirection: (dir: Direction) => {
        if (this.mode === "online") {
          this.session?.setDesiredDirection(dir);
          this.inputSeq++;
          this.net?.send({ type: "input", seq: this.inputSeq, dir });
        } else {
          this.soloGame.setDesiredDirection(dir);
        }
      },
    };

    const onRestart = (): void => {
      if (this.mode === "online") this.net?.send({ type: "restart" });
      else this.soloGame.restart();
    };

    attachInput(window, sink, onRestart);
    attachSwipe(this.canvas, sink);

    if (isTouchDevice()) {
      document.querySelector<HTMLElement>("#touch-controls")?.removeAttribute("hidden");
      attachTouchButtons(sink, onRestart);
      attachFullscreenButton();
    }
  }

  private connect(room?: string): void {
    const name = this.nameInput.value.trim() || "Jogador";
    this.leaveOnline();
    this.setStatus("Conectando...");

    const net = new NetClient({
      onWelcome: (playerId, roomView, layout) => {
        this.playerId = playerId;
        this.room = roomView;
        this.session = new OnlineSession(layout, playerId);
        this.resizeCanvas();
        this.renderRoom();
        this.setStatus("Conectado. Aguardando no lobby...");
      },
      onRoom: (roomView) => {
        this.room = roomView;
        this.renderRoom();
      },
      onStarted: () => {
        this.hideScreens();
        this.mode = "online";
        this.resizeCanvas();
      },
      onSnapshot: (snapshot) => {
        this.session?.applySnapshot(snapshot, performance.now());
      },
      onError: (message) => this.setStatus(message, true),
      onClose: () => {
        this.lobby.hidden = true;
        if (this.mode === "online") {
          this.mode = "solo";
          this.menu.hidden = false;
        }
        this.setStatus("Conexão encerrada", true);
      },
    });

    this.net = net;
    void net
      .connect(WS_URL)
      .then(() => {
        this.menu.hidden = true;
        this.onlinePanel.hidden = false;
        net.send({ type: "join", name, room: room?.trim().toUpperCase() || undefined });
      })
      .catch(() => this.setStatus("Não foi possível conectar ao servidor", true));
  }

  private leaveOnline(): void {
    this.net?.close();
    this.net = null;
    this.session = null;
    this.room = null;
    this.playerId = null;
    this.ready = false;
    this.lobby.hidden = true;
    if (this.mode === "online") this.mode = "solo";
  }

  private renderRoom(): void {
    const room = this.room;
    if (!room) {
      this.lobby.hidden = true;
      return;
    }

    this.lobby.hidden = false;
    this.roomCodeEl.textContent = room.code;

    this.playerList.replaceChildren(
      ...room.players.map((player) => {
        const item = document.createElement("li");
        const tags = [
          player.id === room.hostId ? "anfitrião" : null,
          player.ready ? "pronto" : null,
        ].filter(Boolean);
        item.textContent = tags.length > 0 ? `${player.name} · ${tags.join(" · ")}` : player.name;
        if (player.id === this.playerId) item.classList.add("me");
        return item;
      }),
    );

    this.startBtn.hidden = room.hostId !== this.playerId;
    const me = room.players.find((player) => player.id === this.playerId);
    this.ready = me?.ready ?? false;
    this.readyBtn.textContent = this.ready ? "NÃO ESTOU PRONTO" : "ESTOU PRONTO";
  }

  private setStatus(message: string, error = false): void {
    this.netStatus.textContent = message;
    this.netStatus.classList.toggle("error", error);
  }

  private readonly frame = (now: number): void => {
    const elapsed = Math.min((now - this.last) / 1000, 0.25);
    this.last = now;
    this.accumulator += elapsed;

    if (this.mode === "online" && this.session) {
      const session = this.session;
      while (this.accumulator >= FIXED_DT) {
        session.update(FIXED_DT, performance.now());
        this.accumulator -= FIXED_DT;
      }
    } else if (this.mode !== "online") {
      while (this.accumulator >= FIXED_DT) {
        this.soloGame.update(FIXED_DT);
        this.accumulator -= FIXED_DT;
      }
    }

    render(this.ctx, this.activeGame(), now / 1000, { showHud: this.showHud() });
    this.syncHud();
    requestAnimationFrame(this.frame);
  };
}
