// Analyst notes: Create, Read, Update, Delete through /api/notes
import { get, send } from "./api.js";
import { esc, teamRu } from "./i18n.js";
import { toast } from "./ui.js";

const TAGS = { idea: "💡 Идея", mistake: "❌ Ошибка", tactic: "🧠 Тактика", star: "⭐ Звезда" };

export function notesWidget(root, scope = {}) {
  root.innerHTML = `
    <form class="panel note-form" id="nf">
      <div class="row">
        <input class="input" name="title" maxlength="120" placeholder="Заголовок заметки" required>
        <select class="select" name="tag" style="flex:0 0 160px">${Object.entries(TAGS).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select>
        <input class="input" name="author" maxlength="60" placeholder="Автор" style="flex:0 0 160px">
      </div>
      <textarea class="textarea" name="body" maxlength="4000" placeholder="Что заметили? Например: «Левый фланг не страховал после потери»"></textarea>
      <div class="row"><span class="muted small">Сохраняется в PostgreSQL (таблица notes)</span><span class="spacer"></span>
        <button class="btn primary" type="submit">Сохранить заметку</button></div>
    </form>
    <div class="notes-list" id="nl" style="margin-top:14px"></div>`;
  const form = root.querySelector("#nf"), list = root.querySelector("#nl");
  try { form.author.value = localStorage.getItem("pitchlab-author") || ""; } catch (e) { /* ignore */ }

  async function load() {
    try {
      const rows = await get("/notes", scope);
      list.innerHTML = rows.length ? rows.map(noteHtml).join("") : `<div class="empty panel">Заметок пока нет — напишите первую.</div>`;
    } catch (e) { list.innerHTML = `<div class="empty panel">${esc(e.message)}</div>`; }
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(form));
    try { localStorage.setItem("pitchlab-author", body.author || ""); } catch (er) { /* ignore */ }
    try {
      await send("POST", "/notes", { ...body, ...scope });
      form.title.value = ""; form.body.value = "";
      toast("Заметка сохранена в базе", "ok");
      load();
    } catch (er) { toast(er.message, "err"); }
  });

  bindNoteActions(list, load);
  load();
  return { reload: load };
}

// edit / delete buttons inside any list of notes
export function bindNoteActions(list, load) {
  list.addEventListener("click", async (e) => {
    const card = e.target.closest(".note");
    if (!card) return;
    const id = card.dataset.id;
    if (e.target.matches("[data-del]")) {
      if (card.dataset.confirm !== "1") {
        card.dataset.confirm = "1";
        e.target.textContent = "Точно удалить?";
        setTimeout(() => { card.dataset.confirm = ""; e.target.textContent = "Удалить"; }, 3000);
        return;
      }
      try { await send("DELETE", `/notes/${id}`); toast("Заметка удалена", "ok"); load(); }
      catch (er) { toast(er.message, "err"); }
    }
    if (e.target.matches("[data-edit]")) {
      const t = card.querySelector("h4").textContent, b = card.querySelector(".body").textContent;
      card.innerHTML = `<div class="grid" style="gap:8px"><input class="input" value="${esc(t)}" data-f="title" maxlength="120">
        <textarea class="textarea" data-f="body" maxlength="4000">${esc(b)}</textarea>
        <div class="row"><button class="btn primary sm" data-save>Сохранить</button><button class="btn sm ghost" data-cancel>Отмена</button></div></div>`;
    }
    if (e.target.matches("[data-cancel]")) load();
    if (e.target.matches("[data-save]")) {
      try {
        await send("PUT", `/notes/${id}`, { title: card.querySelector("[data-f=title]").value, body: card.querySelector("[data-f=body]").value });
        toast("Заметка обновлена", "ok");
        load();
      } catch (er) { toast(er.message, "err"); }
    }
  });
}

export function noteHtml(n) {
  const when = new Date(n.updated_at).toLocaleString("ru-RU", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const links = [
    n.match_id ? `<a href="#/match/${n.match_id}">⚽ ${esc(teamRu(n.home))} — ${esc(teamRu(n.away))}</a>` : "",
    n.player_id ? `<a href="#/player/${n.player_id}">👤 ${esc(n.player_name)}</a>` : "",
  ].filter(Boolean).join(" · ");
  return `<div class="panel note ${n.tag}" data-id="${n.note_id}">
    <div class="row"><h4>${esc(n.title)}</h4><span class="spacer"></span><span class="chip">${TAGS[n.tag]}</span></div>
    <div class="body">${esc(n.body)}</div>
    <div class="meta"><span>✍ ${esc(n.author)}</span><span>${when}${n.updated_at !== n.created_at ? " (изм.)" : ""}</span>${links ? `<span>${links}</span>` : ""}
      <span class="spacer"></span><button class="btn sm ghost" data-edit>Изменить</button><button class="btn sm danger" data-del>Удалить</button></div>
  </div>`;
}
