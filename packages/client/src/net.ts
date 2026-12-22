import type { ClientMessage, GameEvent, RoomView, ServerMessage, Snapshot } from "@pacman/shared";

export interface NetHandlers {
  onWelcome?: (playerId: string, room: RoomView, layout: string) => void;
  onRoom?: (room: RoomView) => void;
  onStarted?: (layout: string) => void;
  onSnapshot?: (snapshot: Snapshot) => void;
  onEvent?: (event: GameEvent) => void;
  onError?: (message: string) => void;
  onClose?: () => void;
}

/** Cliente WebSocket do jogo: traduz o protocolo em callbacks. */
export class NetClient {
  private socket: WebSocket | null = null;
  private readonly handlers: NetHandlers;

  constructor(handlers: NetHandlers) {
    this.handlers = handlers;
  }

  connect(url: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const socket = new WebSocket(url);
      this.socket = socket;

      socket.addEventListener("open", () => resolve());
      socket.addEventListener("error", () => reject(new Error("Falha ao conectar ao servidor")));
      socket.addEventListener("close", () => this.handlers.onClose?.());
      socket.addEventListener("message", (event) => {
        let message: ServerMessage;
        try {
          message = JSON.parse(String(event.data)) as ServerMessage;
        } catch {
          return;
        }
        this.dispatch(message);
      });
    });
  }

  send(message: ClientMessage): void {
    if (this.socket?.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify(message));
    }
  }

  close(): void {
    this.socket?.close();
    this.socket = null;
  }

  private dispatch(message: ServerMessage): void {
    switch (message.type) {
      case "welcome":
        this.handlers.onWelcome?.(message.playerId, message.room, message.layout);
        break;
      case "room":
        this.handlers.onRoom?.(message.room);
        break;
      case "started":
        this.handlers.onStarted?.(message.layout);
        break;
      case "snapshot":
        this.handlers.onSnapshot?.(message.snapshot);
        break;
      case "event":
        this.handlers.onEvent?.(message.event);
        break;
      case "error":
        this.handlers.onError?.(message.message);
        break;
    }
  }
}
