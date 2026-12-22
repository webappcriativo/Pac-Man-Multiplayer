import { DIRECTIONS, type Direction } from "@pacman/shared";

/** Quem recebe as direções: o jogo local ou o cliente de rede. */
export interface DirectionSink {
  setDesiredDirection(dir: Direction): void;
}

const SWIPE_THRESHOLD = 24;

const KEY_DIRECTIONS: Record<string, Direction> = {
  ArrowUp: "up",
  KeyW: "up",
  ArrowLeft: "left",
  KeyA: "left",
  ArrowDown: "down",
  KeyS: "down",
  ArrowRight: "right",
  KeyD: "right",
};

export function attachInput(target: Window, sink: DirectionSink, onRestart: () => void): void {
  target.addEventListener("keydown", (event) => {
    // Não atrapalha digitação nos campos de texto.
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) {
      return;
    }

    const dir = KEY_DIRECTIONS[event.code];
    if (dir) {
      event.preventDefault();
      sink.setDesiredDirection(dir);
      return;
    }

    if (event.code === "KeyR") {
      onRestart();
    }
  });
}

/** Swipe no canvas: funciona em qualquer dispositivo com tela de toque. */
export function attachSwipe(canvas: HTMLCanvasElement, sink: DirectionSink): void {
  let startX = 0;
  let startY = 0;
  let tracking = false;

  canvas.addEventListener(
    "touchstart",
    (event) => {
      const touch = event.changedTouches[0];
      if (!touch) return;
      startX = touch.clientX;
      startY = touch.clientY;
      tracking = true;
      event.preventDefault();
    },
    { passive: false },
  );

  canvas.addEventListener(
    "touchmove",
    (event) => {
      if (!tracking) return;
      const touch = event.changedTouches[0];
      if (!touch) return;

      const dx = touch.clientX - startX;
      const dy = touch.clientY - startY;
      if (Math.abs(dx) < SWIPE_THRESHOLD && Math.abs(dy) < SWIPE_THRESHOLD) return;

      if (Math.abs(dx) > Math.abs(dy)) {
        sink.setDesiredDirection(dx > 0 ? "right" : "left");
      } else {
        sink.setDesiredDirection(dy > 0 ? "down" : "up");
      }

      // Reinicia o gesto para permitir swipes contínuos sem levantar o dedo.
      startX = touch.clientX;
      startY = touch.clientY;
      event.preventDefault();
    },
    { passive: false },
  );

  canvas.addEventListener(
    "touchend",
    (event) => {
      tracking = false;
      event.preventDefault();
    },
    { passive: false },
  );

  canvas.addEventListener("touchcancel", () => {
    tracking = false;
  });
}

/** D-pad virtual e botão de reiniciar (elementos presentes no HTML). */
export function attachTouchButtons(sink: DirectionSink, onRestart: () => void): void {
  const buttons = document.querySelectorAll<HTMLButtonElement>(".dpad-btn");
  for (const button of buttons) {
    const dir = button.dataset.dir;
    if (!dir || !Object.hasOwn(DIRECTIONS, dir)) continue;

    button.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      sink.setDesiredDirection(dir as Direction);
    });
  }

  document
    .querySelector<HTMLButtonElement>("#restart-btn")
    ?.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      onRestart();
    });
}

export function isTouchDevice(): boolean {
  return window.matchMedia("(pointer: coarse)").matches || navigator.maxTouchPoints > 0;
}

interface WebkitDocument extends Document {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
}

interface WebkitElement extends HTMLElement {
  webkitRequestFullscreen?: () => Promise<void> | void;
}

/** Botão de tela cheia, com fallback para navegadores WebKit (iOS/iPadOS). */
export function attachFullscreenButton(): void {
  const button = document.querySelector<HTMLButtonElement>("#fullscreen-btn");
  if (!button) return;

  const doc = document as WebkitDocument;
  const root = document.documentElement as WebkitElement;
  const canvas = document.querySelector<HTMLCanvasElement>("#game") as WebkitElement | null;
  const supported =
    document.fullscreenEnabled || typeof root.webkitRequestFullscreen === "function";

  if (!supported) {
    button.hidden = true;
    return;
  }

  const fullscreenElement = (): Element | null =>
    document.fullscreenElement ?? doc.webkitFullscreenElement ?? null;

  const updateLabel = (): void => {
    const active = fullscreenElement() !== null;
    button.textContent = active ? "✕" : "⛶";
    button.setAttribute("aria-label", active ? "Sair da tela cheia" : "Tela cheia");
  };

  const enter = async (): Promise<void> => {
    // Tenta o documento inteiro e, se o navegador recusar, o canvas.
    for (const target of [root, canvas]) {
      if (!target) continue;
      try {
        if (target.requestFullscreen) {
          await target.requestFullscreen({ navigationUI: "hide" });
          return;
        }
        if (target.webkitRequestFullscreen) {
          await target.webkitRequestFullscreen();
          return;
        }
      } catch (error) {
        console.warn("Tela cheia recusada:", error);
      }
    }
  };

  const exit = async (): Promise<void> => {
    try {
      if (document.exitFullscreen) await document.exitFullscreen();
      else await doc.webkitExitFullscreen?.();
    } catch (error) {
      console.warn("Sair da tela cheia falhou:", error);
    }
  };

  // `click` (e não `pointerdown`) para preservar a ativação do usuário exigida pela API.
  button.addEventListener("click", (event) => {
    event.preventDefault();
    void (fullscreenElement() ? exit() : enter());
  });

  document.addEventListener("fullscreenchange", updateLabel);
  document.addEventListener("webkitfullscreenchange", updateLabel);
  updateLabel();
}
