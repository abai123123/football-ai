// Frontend <-> backend: every request to the Flask API goes through here.

export const state = { competition: null, season: null };

function qs(params = {}) {
  const p = new URLSearchParams();
  if (state.competition) { p.set("competition", state.competition); p.set("season", state.season); }
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== "") p.set(k, v);
  const s = p.toString();
  return s ? "?" + s : "";
}

const cache = new Map();

export async function get(path, params, { fresh = false } = {}) {
  const url = "/api" + path + qs(params);
  if (!fresh && cache.has(url)) return cache.get(url);
  const res = await fetch(url);
  const data = await res.json().catch(() => ({ error: "Неверный ответ сервера" }));
  if (!res.ok) throw new Error(data.error || `Ошибка ${res.status}`);
  if (!path.startsWith("/notes") && !path.startsWith("/health")) cache.set(url, data);
  return data;
}

export async function send(method, path, body) {
  const res = await fetch("/api" + path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Ошибка ${res.status}`);
  return data;
}

// AI text arrives in chunks (streaming) — call onChunk for each piece
export async function stream(path, onChunk, { refresh = false, signal } = {}) {
  const res = await fetch("/api" + path + (refresh ? "?refresh=1" : ""), { method: "POST", signal });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || `Ошибка ${res.status}`);
  }
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let text = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    text += dec.decode(value, { stream: true });
    onChunk(text);
  }
  return text;
}
