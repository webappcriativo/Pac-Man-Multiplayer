import { createServer } from "node:http";
import { WebSocketServer } from "ws";
import { SNAPSHOT_RATE, TICK_RATE } from "@pacman/shared";

const PORT = Number(process.env.PORT ?? 3001);

const httpServer = createServer((_req, res) => {
  res.writeHead(200, { "content-type": "text/plain; charset=utf-8" });
  res.end("Pac-Man Multiplayer server");
});

const wss = new WebSocketServer({ server: httpServer });

wss.on("connection", (socket) => {
  socket.send(JSON.stringify({ type: "welcome" }));
});

httpServer.listen(PORT, () => {
  console.log(`Servidor ouvindo em http://localhost:${PORT}`);
  console.log(`Tick: ${TICK_RATE} Hz | Snapshots: ${SNAPSHOT_RATE} Hz`);
});
