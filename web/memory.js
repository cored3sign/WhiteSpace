// What this browser remembers: your name, and the last room. For the person who
// created the room, that includes its code, which nobody else is sent.
const KEY = "ws-room";
const DAY = 24 * 60 * 60 * 1000;

export const savedName = () => localStorage.getItem("ws-name") ?? "";
export const saveName = (name) => localStorage.setItem("ws-name", name);

// { id, at } and, for its creator, { code, qr, joinUrl }
export function savedRoom() {
  try {
    const room = JSON.parse(localStorage.getItem(KEY));
    return room && Date.now() - room.at < DAY ? room : null;
  } catch {
    return null;
  }
}
export const saveRoom = (room) => localStorage.setItem(KEY, JSON.stringify({ ...room, at: Date.now() }));
export const forgetRoom = () => localStorage.removeItem(KEY);
