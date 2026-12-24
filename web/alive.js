// A connection can die without either end being told, for example when a router loses
// its internet. So each phone asks now and then whether the server is still there. The
// server's side is in server/server.js and relay/src/, the headset's in relay_link.gd.
export const PING = '{"t":"ping"}';
export const PONG = '{"t":"pong"}';
export const ASK_EVERY_MS = 25_000;

// Calls onDead once if nothing at all arrives between two questions.
export function keepAlive(socket, onDead) {
  let waiting = false;
  const timer = setInterval(() => {
    if (waiting) {
      clearInterval(timer);
      return onDead();
    }
    if (socket.readyState !== 1) return;
    waiting = true;
    socket.send(PING);
  }, ASK_EVERY_MS);
  socket.addEventListener("message", () => { waiting = false; });
  socket.addEventListener("close", () => clearInterval(timer));
}

// How long to wait before trying again, after so many failures in a row.
export const retryDelay = (failures) => Math.min(1500 * 2 ** (failures - 1), 15_000);
