// Russian names, flags and labels

const TEAMS = {
  "Argentina": ["Аргентина", "🇦🇷"], "France": ["Франция", "🇫🇷"], "Brazil": ["Бразилия", "🇧🇷"],
  "England": ["Англия", "🏴󠁧󠁢󠁥󠁮󠁧󠁿"], "Spain": ["Испания", "🇪🇸"], "Germany": ["Германия", "🇩🇪"],
  "Portugal": ["Португалия", "🇵🇹"], "Netherlands": ["Нидерланды", "🇳🇱"], "Belgium": ["Бельгия", "🇧🇪"],
  "Croatia": ["Хорватия", "🇭🇷"], "Morocco": ["Марокко", "🇲🇦"], "Japan": ["Япония", "🇯🇵"],
  "South Korea": ["Южная Корея", "🇰🇷"], "United States": ["США", "🇺🇸"], "Mexico": ["Мексика", "🇲🇽"],
  "Senegal": ["Сенегал", "🇸🇳"], "Canada": ["Канада", "🇨🇦"], "Australia": ["Австралия", "🇦🇺"],
  "Poland": ["Польша", "🇵🇱"], "Switzerland": ["Швейцария", "🇨🇭"], "Serbia": ["Сербия", "🇷🇸"],
  "Cameroon": ["Камерун", "🇨🇲"], "Ghana": ["Гана", "🇬🇭"], "Uruguay": ["Уругвай", "🇺🇾"],
  "Denmark": ["Дания", "🇩🇰"], "Tunisia": ["Тунис", "🇹🇳"], "Saudi Arabia": ["Саудовская Аравия", "🇸🇦"],
  "Iran": ["Иран", "🇮🇷"], "Qatar": ["Катар", "🇶🇦"], "Ecuador": ["Эквадор", "🇪🇨"],
  "Wales": ["Уэльс", "🏴󠁧󠁢󠁷󠁬󠁳󠁿"], "Costa Rica": ["Коста-Рика", "🇨🇷"], "Italy": ["Италия", "🇮🇹"],
  "Scotland": ["Шотландия", "🏴󠁧󠁢󠁳󠁣󠁴󠁿"], "Hungary": ["Венгрия", "🇭🇺"], "Austria": ["Австрия", "🇦🇹"],
  "Slovenia": ["Словения", "🇸🇮"], "Slovakia": ["Словакия", "🇸🇰"], "Romania": ["Румыния", "🇷🇴"],
  "Ukraine": ["Украина", "🇺🇦"], "Turkey": ["Турция", "🇹🇷"], "Georgia": ["Грузия", "🇬🇪"],
  "Czech Republic": ["Чехия", "🇨🇿"], "Albania": ["Албания", "🇦🇱"],
};
export const teamRu = (n) => (TEAMS[n] || [n])[0];
export const flag = (n) => (TEAMS[n] || [null, "🏳️"])[1];

export const STAGES = {
  "Group Stage": "Групповой этап", "Round of 16": "1/8 финала", "Quarter-finals": "1/4 финала",
  "Semi-finals": "1/2 финала", "3rd Place Final": "Матч за 3-е место", "Final": "Финал",
};
export const stageRu = (s) => STAGES[s] || s;

export const POS = {
  1: ["ВР", "Вратарь"], 2: ["ПЗ", "Правый защитник"], 3: ["ПЦЗ", "Правый центральный защитник"],
  4: ["ЦЗ", "Центральный защитник"], 5: ["ЛЦЗ", "Левый центральный защитник"], 6: ["ЛЗ", "Левый защитник"],
  7: ["ПЛ", "Правый латераль"], 8: ["ЛЛ", "Левый латераль"], 9: ["ПОП", "Правый опорник"],
  10: ["ОП", "Опорный полузащитник"], 11: ["ЛОП", "Левый опорник"], 12: ["ПП", "Правый полузащитник"],
  13: ["ПЦП", "Правый центральный полузащитник"], 14: ["ЦП", "Центральный полузащитник"],
  15: ["ЛЦП", "Левый центральный полузащитник"], 16: ["ЛП", "Левый полузащитник"],
  17: ["ПВ", "Правый вингер"], 18: ["ПАП", "Правый атакующий полузащитник"],
  19: ["АП", "Атакующий полузащитник"], 20: ["ЛАП", "Левый атакующий полузащитник"],
  21: ["ЛВ", "Левый вингер"], 22: ["ПН", "Правый нападающий"], 23: ["ЦН", "Центральный нападающий"],
  24: ["ЛН", "Левый нападающий"], 25: ["ВН", "Второй нападающий"],
};
export const posShort = (id) => (POS[id] || ["—"])[0];
export const posRu = (id) => (POS[id] || [null, "Игрок"])[1];
export const GROUPS = { GK: "Вратари", DF: "Защитники", MF: "Полузащитники", FW: "Нападающие" };

// Formation spot for a StatsBomb position id (team attacking to the right, own half view)
export const SPOTS = {
  1: [5, 40], 2: [24, 70], 3: [18, 52], 4: [17, 40], 5: [18, 28], 6: [24, 10], 7: [38, 72], 8: [38, 8],
  9: [32, 52], 10: [31, 40], 11: [32, 28], 12: [50, 70], 13: [44, 54], 14: [44, 40], 15: [44, 26],
  16: [50, 10], 17: [64, 68], 18: [58, 54], 19: [58, 40], 20: [58, 26], 21: [64, 12], 22: [70, 50],
  23: [72, 40], 24: [70, 30], 25: [64, 40],
};

export const EVENTS = {
  "Pass": ["Пас", "➜"], "Carry": ["Ведение", "⟿"], "Shot": ["Удар", "🎯"], "Dribble": ["Обводка", "✦"],
  "Ball Recovery": ["Подбор", "♻"], "Interception": ["Перехват", "✋"], "Clearance": ["Вынос", "⤴"],
  "Goal Keeper": ["Вратарь", "🧤"], "Miscontrol": ["Плохой приём", "✗"], "Dispossessed": ["Потеря", "✗"],
  "Foul Committed": ["Фол", "⚠"], "Duel": ["Единоборство", "⚔"], "Block": ["Блок", "▣"],
  "Own Goal Against": ["Автогол", "⚽"], "Substitution": ["Замена", "⇄"], "Error": ["Ошибка", "✗"],
};
export const evRu = (t) => (EVENTS[t] || [t])[0];
export const evIcon = (t) => (EVENTS[t] || [null, "•"])[1];

export const OUTCOMES = {
  "Goal": "ГОЛ", "Saved": "сейв", "Off T": "мимо", "Blocked": "блок", "Post": "штанга",
  "Wayward": "неточно", "Saved Off Target": "сейв", "Saved To Post": "сейв, штанга",
  "Incomplete": "неточный", "Out": "в аут", "Complete": "успешно", "Own Goal": "автогол",
};
export const outRu = (o) => OUTCOMES[o] || o || "";

export const KIND = { goal: "Гол", own_goal: "Автогол", chance: "Момент", error: "Ошибка" };
export const ERR = { Dispossessed: "потеря мяча", Miscontrol: "плохой приём", Error: "грубая ошибка", Pass: "неточный пас" };

// ---------- formatting helpers
export const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const pname = (p) => p.nickname || p.name || p.player || "";
export const short = (name) => {
  const parts = String(name || "").split(" ");
  return parts.length > 1 ? parts[parts.length - 1] : name;
};
export const fmt = (v, d = 0) => (v == null ? "—" : Number(v).toLocaleString("ru-RU", { maximumFractionDigits: d, minimumFractionDigits: d }));
export const dateRu = (iso) => new Date(iso + "T12:00:00").toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric" });
export const ratingColor = (r) => (r >= 8 ? "#3cf2a0" : r >= 7 ? "#9be15d" : r >= 6.3 ? "#ffd166" : r >= 5.5 ? "#ff9f43" : "#ff5470");

// readable text colour on top of a kit colour
export function inkFor(hex) {
  const n = parseInt(hex.slice(1), 16);
  const r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  return (r * 299 + g * 587 + b * 114) / 1000 > 150 ? "#0b1220" : "#ffffff";
}

// pick a second kit if two teams look alike
export function kitColors(home, away) {
  const d = (a, b) => {
    const x = parseInt(a.slice(1), 16), y = parseInt(b.slice(1), 16);
    return Math.hypot((x >> 16) - (y >> 16), ((x >> 8) & 255) - ((y >> 8) & 255), (x & 255) - (y & 255));
  };
  let a = away.c1;
  if (d(home.c1, a) < 110) a = away.c2;
  if (d(home.c1, a) < 110) a = "#222831";
  return [home.c1, a];
}

// tiny markdown -> HTML (for AI text)
export function markdown(src) {
  const lines = esc(src).split("\n");
  let html = "", list = null;
  const inline = (s) => s.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/(^|[^*])\*([^*]+)\*/g, "$1<em>$2</em>");
  const close = () => { if (list) { html += `</${list}>`; list = null; } };
  for (const raw of lines) {
    const l = raw.trim();
    if (!l) { close(); continue; }
    let m;
    if ((m = l.match(/^#{1,4}\s+(.*)/))) { close(); html += `<h3>${inline(m[1])}</h3>`; }
    else if ((m = l.match(/^\*\*([^*]+)\*\*:?$/))) { close(); html += `<h3>${m[1]}</h3>`; }
    else if ((m = l.match(/^[-*•]\s+(.*)/))) { if (list !== "ul") { close(); html += "<ul>"; list = "ul"; } html += `<li>${inline(m[1])}</li>`; }
    else if ((m = l.match(/^\d+[.)]\s+(.*)/))) { if (list !== "ol") { close(); html += "<ol>"; list = "ol"; } html += `<li>${inline(m[1])}</li>`; }
    else { close(); html += `<p>${inline(l)}</p>`; }
  }
  close();
  return html;
}

// one action of an attack in plain Russian
export function actionRu(c) {
  const ok = !c.outcome;
  switch (c.type) {
    case "Pass": return ok ? (c.recipient ? `пас на ${c.recipient}` : "пас") : "неточный пас";
    case "Carry": return "ведёт мяч";
    case "Dribble": return c.outcome === "Complete" ? "обыгрывает соперника" : "неудачная обводка";
    case "Ball Recovery": return "подбирает мяч";
    case "Interception": return "перехватывает мяч";
    case "Dispossessed": return "теряет мяч";
    case "Miscontrol": return "плохо принимает мяч";
    case "Clearance": return "выносит мяч";
    case "Duel": return "единоборство";
    case "Shot": return "удар";
    default: return evRu(c.type).toLowerCase();
  }
}
