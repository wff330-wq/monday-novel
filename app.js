/* reader app */
const STORAGE_KEY = "monday-work-reader-v1";
const FONT_MIN = 0.95, FONT_MAX = 1.55, FONT_STEP = 0.08;

const state = {
  book: null,
  flat: [], // {partIndex, chapterIndex, part, chapter}
  index: 0,
  theme: "day",
  fontScale: 1.125,
  view: "cover",
};

function loadSettings() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const s = JSON.parse(raw);
    if (s.theme) state.theme = s.theme;
    if (s.fontScale) state.fontScale = s.fontScale;
    if (typeof s.index === "number") state.index = s.index;
    if (s.view) state.view = s.view;
  } catch (_) {}
}
function saveSettings() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({
    theme: state.theme,
    fontScale: state.fontScale,
    index: state.index,
    view: state.view,
  }));
}

function applyChrome() {
  document.documentElement.setAttribute("data-theme", state.theme === "night" ? "night" : "day");
  document.documentElement.style.setProperty("--font-size", state.fontScale + "rem");
  document.getElementById("btnTheme").textContent = state.theme === "night" ? "日" : "夜";
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = state.theme === "night" ? "#0c0a09" : "#f7f4ef";
}

function flatten(book) {
  const flat = [];
  book.parts.forEach((part, pi) => {
    part.chapters.forEach((ch, ci) => {
      flat.push({ partIndex: pi, chapterIndex: ci, part, chapter: ch });
    });
  });
  return flat;
}

function isDialoguePara(p) {
  const t = p.trim();
  return t.startsWith("「") || t.startsWith("『") || t.startsWith('"') || t.startsWith("“");
}
function isMetaPara(p) {
  const t = p.trim();
  return /^(20\d{2}年|香港時間|距離技術奇點|技術奇點後|\d{1,2}:\d{2}|\*|＊)/.test(t)
    || /^(美國，|Asterion|PROMETHEUS|廣場|跨實在)/.test(t) && t.length < 40;
}

function renderCover() {
  state.view = "cover";
  document.getElementById("cover").classList.remove("hidden");
  document.getElementById("reader").classList.remove("active");
  document.getElementById("headerTitle").textContent = state.book.title;
  const list = document.getElementById("partList");
  list.innerHTML = "";
  state.book.parts.forEach((part, pi) => {
    const a = document.createElement("button");
    a.type = "button";
    a.className = "part-card";
    a.innerHTML = '<div class="roman">PART ' + part.roman + '</div>'
      + '<div class="name">' + escapeHtml(part.title) + '</div>'
      + '<div class="sub">' + escapeHtml(part.subtitle) + ' · ' + part.chapters.length + ' 章</div>';
    a.addEventListener("click", () => {
      const idx = state.flat.findIndex(x => x.partIndex === pi);
      if (idx >= 0) openChapter(idx);
    });
    list.appendChild(a);
  });
  saveSettings();
  updateProgress();
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]));
}


function splitLines(p) {
  return p.replace(/\r/g, "").split("\n").map(s => s.trim()).filter(Boolean);
}

function makeTable(rows, header) {
  const wrap = document.createElement("div");
  wrap.className = "table-wrap";
  const table = document.createElement("table");
  table.className = "novel-table";
  rows.forEach((cells, ri) => {
    const tr = document.createElement("tr");
    cells.forEach(cell => {
      const td = document.createElement(header && ri === 0 ? "th" : "td");
      td.textContent = cell;
      if (cell.length <= 8) td.classList.add("nowrap");
      tr.appendChild(td);
    });
    table.appendChild(tr);
  });
  wrap.appendChild(table);
  return wrap;
}

function renderBlock(p) {
  const lines = splitLines(p);
  if (lines.length < 2) return null;

  if (lines.every(l => l.includes("｜"))) {
    const rows = lines.map(l => l.split("｜").map(c => c.trim()));
    const cols = rows[0].length;
    if (rows.every(r => r.length === cols) && cols >= 2) {
      const header = /^(時間|指標|選項|項目|研究方向|行程)｜/.test(lines[0]);
      return makeTable(rows, header);
    }
  }

  if (lines[0] === "系統" && lines[1].indexOf("有效AI科研能力") === 0 && (lines.length - 2) % 2 === 0) {
    const rows = [[lines[0], lines[1]]];
    for (let i = 2; i < lines.length; i += 2) rows.push([lines[i], lines[i + 1]]);
    return makeTable(rows, true);
  }

  const bullet = l => l.startsWith("•");
  const numbered = l => /^\d+\.\s/.test(l);
  if (lines.some(bullet) || lines.some(numbered)) {
    const box = document.createElement("div");
    box.className = "list-block";
    let list = null;
    let listKind = null;
    lines.forEach(line => {
      const kind = bullet(line) ? "ul" : numbered(line) ? "ol" : null;
      if (!kind) {
        list = null;
        listKind = null;
        const h = document.createElement("p");
        h.className = "list-lead";
        h.textContent = line;
        box.appendChild(h);
        return;
      }
      if (!list || listKind !== kind) {
        list = document.createElement(kind);
        listKind = kind;
        box.appendChild(list);
      }
      const li = document.createElement("li");
      li.textContent = bullet(line) ? line.replace(/^•\s*/, "") : line.replace(/^\d+\.\s*/, "");
      list.appendChild(li);
    });
    return box;
  }

  const box = document.createElement("div");
  box.className = "line-block";
  lines.forEach(line => {
    const el = document.createElement("p");
    el.textContent = line;
    box.appendChild(el);
  });
  return box;
}

function openChapter(index) {
  if (index < 0 || index >= state.flat.length) return;
  state.index = index;
  state.view = "reader";
  const item = state.flat[index];
  document.getElementById("cover").classList.add("hidden");
  document.getElementById("reader").classList.add("active");
  document.getElementById("partHeading").textContent = "Part " + item.part.roman + " · " + item.part.title;
  document.getElementById("chapterTitle").textContent = item.chapter.title;
  document.getElementById("headerTitle").textContent = item.chapter.title;
  const prose = document.getElementById("prose");
  prose.innerHTML = "";
  item.chapter.paragraphs.forEach(p => {
    const block = renderBlock(p);
    if (block) {
      prose.appendChild(block);
      return;
    }
    const el = document.createElement("p");
    const bold = p.trim().match(/^\*\*(.+)\*\*$/);
    el.textContent = bold ? bold[1] : p;
    if (bold) el.classList.add("dialogue", "lead-bold");
    if (isDialoguePara(bold ? bold[1] : p)) el.classList.add("dialogue");
    if (!bold && (isMetaPara(p) || p.trim().length < 24 && !/[。！？!?]/.test(p))) {
      if (/^(20\d{2}|香港時間|距離|技術奇點|\d{1,2}:\d{2}|\*|＊)/.test(p.trim())) {
        el.classList.add("no-indent", "meta");
      }
    }
    if (p.trim() === "＊" || p.trim() === "*") {
      el.classList.add("no-indent", "meta");
      el.style.textAlign = "center";
    }
    prose.appendChild(el);
  });
  document.getElementById("btnPrev").disabled = index === 0;
  document.getElementById("btnNext").disabled = index === state.flat.length - 1;
  window.scrollTo({ top: 0, behavior: "instant" in window ? "instant" : "auto" });
  highlightToc();
  saveSettings();
  updateProgress();
}

function buildToc() {
  const toc = document.getElementById("toc");
  toc.innerHTML = "";
  state.book.parts.forEach((part, pi) => {
    const h = document.createElement("div");
    h.className = "toc-part";
    h.textContent = "Part " + part.roman + " · " + part.title;
    toc.appendChild(h);
    part.chapters.forEach((ch, ci) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "toc-chapter";
      btn.dataset.pi = String(pi);
      btn.dataset.ci = String(ci);
      btn.textContent = ch.title;
      btn.addEventListener("click", () => {
        const idx = state.flat.findIndex(x => x.partIndex === pi && x.chapterIndex === ci);
        closeDrawer();
        openChapter(idx);
      });
      toc.appendChild(btn);
    });
  });
}

function highlightToc() {
  const item = state.flat[state.index];
  document.querySelectorAll(".toc-chapter").forEach(el => {
    const on = state.view === "reader"
      && el.dataset.pi === String(item?.partIndex)
      && el.dataset.ci === String(item?.chapterIndex);
    el.classList.toggle("active", on);
  });
}

function openDrawer() {
  document.getElementById("drawer").classList.add("open");
  document.getElementById("backdrop").classList.add("open");
}
function closeDrawer() {
  document.getElementById("drawer").classList.remove("open");
  document.getElementById("backdrop").classList.remove("open");
}

function updateProgress() {
  const bar = document.getElementById("progress");
  if (state.view !== "reader" || !state.flat.length) {
    bar.style.width = "0";
    return;
  }
  const pct = ((state.index + 1) / state.flat.length) * 100;
  bar.style.width = pct + "%";
}

async function main() {
  loadSettings();
  applyChrome();
  const res = await fetch("content.json?v=20261217a");
  state.book = await res.json();
  state.flat = flatten(state.book);
  buildToc();
  document.getElementById("btnToc").addEventListener("click", openDrawer);
  document.getElementById("backdrop").addEventListener("click", closeDrawer);
  document.getElementById("btnHome").addEventListener("click", () => { closeDrawer(); renderCover(); });
  document.getElementById("btnTheme").addEventListener("click", () => {
    state.theme = state.theme === "night" ? "day" : "night";
    applyChrome(); saveSettings();
  });
  document.getElementById("btnFontUp").addEventListener("click", () => {
    state.fontScale = Math.min(FONT_MAX, state.fontScale + FONT_STEP);
    applyChrome(); saveSettings();
  });
  document.getElementById("btnFontDown").addEventListener("click", () => {
    state.fontScale = Math.max(FONT_MIN, state.fontScale - FONT_STEP);
    applyChrome(); saveSettings();
  });
  document.getElementById("btnPrev").addEventListener("click", () => openChapter(state.index - 1));
  document.getElementById("btnNext").addEventListener("click", () => openChapter(state.index + 1));
  if (state.view === "reader" && state.index >= 0 && state.index < state.flat.length) {
    openChapter(state.index);
  } else {
    renderCover();
  }
  window.addEventListener("scroll", () => {
    if (state.view !== "reader") return;
    const max = document.documentElement.scrollHeight - window.innerHeight;
    if (max <= 0) return;
    const chapterFrac = (state.index + window.scrollY / max) / state.flat.length;
    document.getElementById("progress").style.width = Math.min(100, chapterFrac * 100) + "%";
  }, { passive: true });
}

main().catch(err => {
  document.body.innerHTML = "<pre style='padding:1rem'>載入失敗：" + String(err) + "</pre>";
});
