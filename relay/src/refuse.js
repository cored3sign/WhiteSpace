// Browsers hide the reason when an upgrade fails, so connect, explain, then close.
// The headset reads the reason from the close itself.
export function refuse(why, msg, more = {}) {
  const [client, server] = Object.values(new WebSocketPair());
  server.accept();
  server.send(JSON.stringify({ t: "error", why, msg, ...more }));
  server.close(4000, `${why}: ${msg}`);
  return new Response(null, { status: 101, webSocket: client });
}
