// The internet server runs on a free plan with a daily limit, which starts again at
// midnight UTC.
export const nextMidnightUTC = (now = Date.now()) => new Date(now).setUTCHours(24, 0, 0, 0);

export function fullToday(until = nextMidnightUTC(), locale, timeZone) {
  const time = new Date(until).toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit", timeZone });
  return `The free server is full for today. It opens again at ${time}, or play on home Wi-Fi.`;
}

// Past the limit, Cloudflare may answer in the server's place, with an error page.
export async function isFull(get = () => fetch("/api/hello")) {
  try {
    const res = await get();
    return res.status === 429 || (!res.ok && (await res.text()).includes("1027"));
  } catch {
    return false; // no connection at all
  }
}
