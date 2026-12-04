import { io } from "socket.io-client";

const url = process.argv[2] ?? "http://localhost:3000";
const socket = io(url, {
  auth: { pseudo: "smoke", sessionId: "smoke" },
  transports: ["websocket"],
  reconnection: false,
});

const timer = setTimeout(() => {
  console.error("smoke timeout");
  process.exit(1);
}, 5000);

socket.on("connect", () => {
  clearTimeout(timer);
  console.log("smoke ok");
  socket.disconnect();
  process.exit(0);
});

socket.on("connect_error", (err) => {
  clearTimeout(timer);
  console.error(`smoke failed: ${err.message}`);
  process.exit(1);
});
