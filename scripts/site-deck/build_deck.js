// Build the "PrivMeet style" deck of site/presentation.html, in one of the site's thirteen themes,
// as an editable PowerPoint file.
//   node build_deck.js <art dir> docs/screenshots report/site-style [theme ...]
// writes report/site-style/PrivMeet_Site_Style_<Name>.pptx for each theme (all thirteen when none
// is named). <art dir> comes from capture.py: <art dir>/<theme>/ (landscapes, slide background,
// logo, the theme's palette.json) and <art dir>/icons/.
const fs = require("fs");
const path = require("path");
const pptxgen = require("pptxgenjs");
const [ART, SHOTS, OUTDIR, ...picked] = process.argv.slice(2);
// theme id -> the name in the file name (the names on the site's theme buttons)
const THEMES = { indigo: "Indigo", teal: "Teal", amber: "Amber", slate: "Slate", rose: "Sakura", forest: "Pine",
  dawn: "Dawn", glacier: "Glacier", neon: "Neon_Drive", meadow: "Meadow", nether: "Nether_Gate",
  overworld: "Overworld", ancient: "Ancient_City" };
const icon = (f) => path.join(ART, "icons", f);
const fileFor = (theme) => path.join(OUTDIR, `PrivMeet_Site_Style_${THEMES[theme]}.pptx`);

async function build(THEME) {
const art = (f) => path.join(ART, THEME, f);

// The theme's colours, resolved by the browser from site/css (palette.json), and the mixes the
// .sd rules of site/css/site.css make from them.
const P = JSON.parse(fs.readFileSync(art("palette.json"), "utf8"));
const LIGHT = P.mode === "light";
const hex = (h) => [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => hex(a).map((v, i) => Math.round(v * t + hex(b)[i] * (1 - t)).toString(16).padStart(2, "0")).join("").toUpperCase();
const K = {
  bg: P.bg, card: P.card, border: P.border, text: P.text, muted: P.muted, ok: P.ok, warn: P.warn,
  accent: LIGHT ? P.p700 : P.p300,                   // kicker, stats, table heads (light themes use the darker step)
  em: LIGHT ? P.p600 : P.p300,                       // "Your data." on the title slide
  grad: mix(P["grad-from"], P["grad-to"], 0.5),      // the gradient tiles, as one colour
  head: mix(P.p600, P.card, 0.14),
  cardHi: mix(P.p600, P.card, 0.2),
  usHead: mix(P.p600, P.card, 0.28),
  core: P.p500,
  client: mix(P.p400, P.border, 0.6),
  zone: LIGHT ? P.z300 : P.z600,
  zoneFill: mix(P.card, P.bg, 0.4),
  okCard: mix(P.ok, P.card, 0.14),
  warnCard: mix(P.warn, P.card, 0.1),
  p600: P.p600,
  pill: mix(P.p600, P.bg, 0.22), pillLine: mix(P.p400, P.bg, 0.5), pillText: LIGHT ? P.p800 : P.p200,
};
// Slide 11's screenshots: the theme's own where they were captured, else Indigo (dark) or Slate
// (light), the same rule as js/present.js.
const SHOT_THEME = ["indigo", "teal", "amber", "slate"].includes(THEME) ? THEME : LIGHT ? "slate" : "indigo";
const HEAD = "Consolas", BODY = "Calibri";

const pres = new pptxgen();
pres.layout = "LAYOUT_WIDE"; // 13.333 x 7.5 in; the web slide is 1920 x 1080 px, so 144 px per inch
pres.title = "PrivMeet: A Self-Hosted AI Meeting Notes System";
pres.author = "HM Karthik, Harsha GP, K Vinayak Kamath, Kashish R Shetty";
pres.subject = "Mini project presentation, PrivMeet style";
pres.theme = { headFontFace: HEAD, bodyFontFace: BODY };
const px = (v) => v / 144;           // web px -> inches
const pt = (v) => v / 2;             // web px font size -> points

pres.defineSlideMaster({
  title: "PM_CONTENT", background: { path: art("bg-content.jpg") },
  objects: [
    { placeholder: { options: { name: "kicker", type: "body", x: px(130), y: px(84), w: px(1660), h: px(40),
      fontFace: HEAD, fontSize: pt(24), color: K.accent, charSpacing: 3, margin: 0, valign: "top", align: "left" }, text: "" } },
    { placeholder: { options: { name: "title", type: "title", x: px(130), y: px(130), w: px(1660), h: px(100),
      fontFace: HEAD, fontSize: pt(74), bold: true, color: K.text, margin: 0, valign: "top", align: "left" }, text: "" } },
  ],
});
pres.defineSlideMaster({ title: "PM_TITLE", background: { path: art("bg-title.jpg") }, objects: [] });
pres.defineSlideMaster({ title: "PM_END", background: { path: art("bg-end.jpg") }, objects: [] });

let n = 0;
function content(kicker, title, notes) {
  const s = pres.addSlide({ masterName: "PM_CONTENT" });
  n++;
  s.addText(kicker.toUpperCase(), { placeholder: "kicker" });
  s.addText(title, { placeholder: "title" });
  if (notes) s.addNotes(notes);
  return s;
}
const T = (s, text, o) => s.addText(text, Object.assign({ isTextBox: true, margin: 0, fontFace: BODY, color: K.muted, valign: "top" }, o));
function card(s, x, y, w, h, o = {}) {
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h, rectRadius: o.r ?? px(26),
    fill: { color: o.fill || K.card }, line: { color: o.line || K.border, width: o.lw ?? 1.5, dashType: o.dash || "solid" },
    objectName: o.name });
}
function ico(s, name, x, y, size = px(84)) {
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w: size, h: size, rectRadius: size * 0.26, fill: { color: K.grad }, line: { type: "none" } });
  const i = size * 0.52;
  s.addImage({ path: icon(`ico-${name}.png`), x: x + (size - i) / 2, y: y + (size - i) / 2, w: i, h: i, altText: name + " icon" });
}
function num(s, label, x, y, size = px(64), fs = pt(32)) {
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w: size, h: size, rectRadius: size * 0.28, fill: { color: K.grad }, line: { type: "none" } });
  T(s, String(label), { x, y, w: size, h: size, fontFace: HEAD, fontSize: fs, bold: true, color: "FFFFFF", align: "center", valign: "middle" });
}
const H3 = (s, text, x, y, w, o = {}) => T(s, text, Object.assign({ x, y, w, h: px(50), fontFace: HEAD, fontSize: pt(34), bold: true, color: K.text }, o));
function table(s, head, rows, o) {
  const hdr = head.map((h, i) => ({ text: h, options: { fontFace: HEAD, fontSize: o.hfs || pt(25), bold: true, color: K.accent,
    fill: { color: o.usCol === i ? K.usHead : K.head } } }));
  const body = rows.map((r) => r.map((c, i) => ({ text: c, options: {
    fontFace: BODY, fontSize: o.fs || pt(29), color: i === 0 || o.usCol === i ? K.text : K.muted, bold: i === 0 || o.usCol === i,
    fill: { color: o.usCol === i ? K.cardHi : K.card } } })));
  s.addTable([hdr, ...body], { x: o.x, y: o.y, w: o.w, colW: o.colW, rowH: o.rowH, valign: "middle",
    border: { type: "solid", color: K.border, pt: 1 }, margin: [0.06, 0.16, 0.06, 0.16], fill: { color: K.card } });
}

// ---- 1 title
{
  const s = pres.addSlide({ masterName: "PM_TITLE" }); n++;
  s.addImage({ path: art("logo.png"), x: px(140), y: px(110), w: px(96), h: px(96), altText: "PrivMeet logo" });
  T(s, "MINI PROJECT · DEPT. OF CSE (AI & ML) · AJIET, MANGALURU", { x: px(264), y: px(110), w: px(1400), h: px(96), valign: "middle",
    fontFace: HEAD, fontSize: pt(24), color: K.accent, charSpacing: 3 });
  T(s, "PrivMeet", { x: px(140), y: px(262), w: px(1300), h: px(170), fontFace: HEAD, fontSize: pt(150), bold: true, color: K.text, valign: "middle" });
  T(s, [{ text: "Your meetings. ", options: { color: K.text } }, { text: "Your data.", options: { color: K.em } }, { text: " Your control.", options: { color: K.text } }],
    { x: px(140), y: px(450), w: px(1400), h: px(70), fontFace: HEAD, fontSize: pt(46), bold: true });
  T(s, "A self-hosted AI meeting notes system", { x: px(140), y: px(528), w: px(1300), h: px(50), fontSize: pt(32) });
  const team = [["HM Karthik", "4JK24CI040"], ["Harsha GP", "4JK24CI041"], ["K Vinayak Kamath", "4JK24CI053"], ["Kashish R Shetty", "4JK24CI056"]];
  team.forEach(([name, usn], i) => {
    const x = px(140 + (i % 2) * 560), y = px(650 + Math.floor(i / 2) * 58);
    T(s, [{ text: name + "   ", options: { color: K.text, bold: true, fontFace: BODY } }, { text: usn, options: { color: K.muted, fontFace: HEAD } }],
      { x, y, w: px(540), h: px(50), fontSize: pt(30), valign: "middle" });
  });
  T(s, [{ text: "Under the guidance of " }, { text: "Mrs. Deeptha Hegde", options: { bold: true, color: K.text } }, { text: ", Assistant Professor, Dept. of CSE (AI & ML)" }],
    { x: px(140), y: px(830), w: px(1200), h: px(90), fontSize: pt(28) });
  s.addNotes("PrivMeet: a self-hosted AI meeting notes system. Introduce the team and our guide.");
}

// ---- 2 contents
{
  const s = content("Overview", "Contents");
  const items = ["Introduction", "Problem statement", "Objectives", "Existing system", "Proposed system", "System design", "Implementation and results", "Conclusion and future scope"];
  const top = 270, colW = 800, gap = 60, rowH = 140, rowGap = 26;
  items.forEach((t, i) => {
    const col = Math.floor(i / 4), row = i % 4;   // column-major like the reading order 1-4 | 5-8
    const x = px(130 + col * (colW + gap)), y = px(top + row * (rowH + rowGap));
    card(s, x, y, px(colW), px(rowH), { r: px(24) });
    num(s, i + 1, x + px(36), y + px((rowH - 84) / 2), px(84), pt(36));
    T(s, t, { x: x + px(150), y, w: px(colW - 180), h: px(rowH), valign: "middle", fontFace: HEAD, fontSize: pt(40), bold: true, color: K.text });
  });
}

// ---- 3 introduction
{
  const s = content("01 · Introduction", "Meetings decide. Details vanish.");
  const bullets = [
    [{ text: "Meetings are where teams decide, divide work and set deadlines, yet most of what is said is lost unless someone writes it down." }],
    [{ text: "Speech recognition (Whisper), speaker diarization and language models can now turn a recording into a transcript, a summary and action items." }],
    [{ text: "Commercial assistants do it in the vendor's cloud. " }, { text: "PrivMeet does it on your own computer.", options: { bold: true, color: K.text } }],
  ];
  const runs = [];
  bullets.forEach((b, i) => b.forEach((r, j) => runs.push({ text: r.text, options: Object.assign({}, r.options,
    j === 0 ? { bullet: { code: "25A0" }, paraSpaceAfter: 22, indentLevel: 0 } : {}, j === b.length - 1 && i < bullets.length - 1 ? { breakLine: true } : {}) })));
  T(s, runs, { x: px(130), y: px(290), w: px(820), h: px(640), fontSize: pt(34), valign: "middle", lineSpacingMultiple: 1.05 });
  const cards = [["shield", "Privacy", "Meeting audio is highly sensitive; it never leaves the machine."],
    ["download", "Cost and access", "No subscription, and it works offline once the models are downloaded."],
    ["monitor", "Ordinary hardware", "Runs on a 6 GB laptop with no GPU, and uses a GPU when present."]];
  cards.forEach(([ic, h, p], i) => {
    const x = px(1010), y = px(290 + i * 222), w = px(780), h0 = px(196);
    card(s, x, y, w, h0);
    ico(s, ic, x + px(32), y + (h0 - px(84)) / 2);
    H3(s, h, x + px(146), y + px(36), w - px(176));
    T(s, p, { x: x + px(146), y: y + px(88), w: w - px(176), h: px(84), fontSize: pt(29) });
  });
}

// ---- 4 problem statement
{
  const s = content("02 · Problem statement", "The problem");
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: px(130), y: px(270), w: px(1660), h: px(330), rectRadius: px(28), fill: { color: K.grad }, line: { type: "none" } });
  T(s, "Design and build a self-hosted application that turns an uploaded or browser-recorded meeting into structured notes, without sending audio or text to any outside service by default, on a low-end laptop.",
    { x: px(186), y: px(270), w: px(1548), h: px(330), valign: "middle", fontSize: pt(40), color: "FFFFFF" });
  const cards = [["text", "Transcript and speakers", "timestamped, who said what"], ["check", "Summary and actions", "key points, owners, due dates"],
    ["search", "Search and cited Q&A", "answers point to [mm:ss]"], ["box", "Low-end first", "6 GB RAM, CPU only, easy install"]];
  const w = (1660 - 3 * 30) / 4;
  cards.forEach(([ic, h, p], i) => {
    const x = px(130 + i * (w + 30)), y = px(640);
    card(s, x, y, px(w), px(320));
    ico(s, ic, x + (px(w) - px(84)) / 2, y + px(34));
    H3(s, h, x + px(20), y + px(140), px(w - 40), { align: "center", h: px(90), fontSize: pt(32) });
    T(s, p, { x: x + px(20), y: y + px(232), w: px(w - 40), h: px(60), fontSize: pt(29), align: "center" });
  });
}

// ---- 5 objectives
{
  const s = content("03 · Objectives", "What we set out to build");
  const items = [["Processing pipeline", "Any audio or video file to a transcript, speaker labels and notes from a local LLM."],
    ["Fit in 6 GB", "One heavy model in memory at a time; sizes chosen from the hardware tier."],
    ["Search and Q&A", "Full-text search across meetings; answers cite [mm:ss] and jump to the audio."],
    ["Web interface", "Upload or record (with a shared call's sound), review, edit and export."],
    ["Easy to install", "Docker images and a Windows/Linux desktop app, released automatically."],
    ["Measure it", "Memory, speed and accuracy on low-end hardware; compare design choices."]];
  gridCards(s, items.map(([h, p], i) => ({ num: i + 1, h, p })));
}
function gridCards(s, items) {
  const w = (1660 - 2 * 30) / 3, h = 330;
  items.forEach((it, i) => {
    const x = px(130 + (i % 3) * (w + 30)), y = px(270 + Math.floor(i / 3) * (h + 30));
    card(s, x, y, px(w), px(h));
    if (it.num) num(s, it.num, x + px(32), y + px(32)); else ico(s, it.ico, x + px(32), y + px(32));
    const top = it.num ? 112 : 132;
    H3(s, it.h, x + px(32), y + px(top), px(w - 64));
    T(s, it.p, { x: x + px(32), y: y + px(top + 58), w: px(w - 64), h: px(h - top - 80), fontSize: pt(29) });
  });
}

// ---- 6 existing system
{
  const s = content("04 · Existing system", "What is out there");
  table(s, ["", "Hosted assistants", "Built into call app", "Whisper CLI tools", "PrivMeet"], [
    ["Where audio is processed", "Vendor cloud", "Vendor cloud", "Local", "Local"],
    ["Speaker labels", "Yes", "Yes", "Usually no", "Yes"],
    ["Summary and action items", "Yes", "Yes", "No", "Yes"],
    ["Search and Q&A", "Yes", "Partly", "No", "Yes, with citations"],
    ["Works offline", "No", "No", "Yes", "Yes"],
    ["Cost", "Subscription", "Licence add-on", "Free", "Free (MIT)"],
    ["Runs on 6 GB, no GPU", "n/a", "n/a", "Small models", "Yes"],
  ], { x: px(130), y: px(262), w: px(1660), colW: [px(400), px(330), px(330), px(290), px(310)], rowH: px(80), fs: pt(27), usCol: 4 });
  T(s, [{ text: "The gap: ", options: { bold: true, color: K.text } }, { text: "cloud tools send recordings to a vendor; local tools stop at a raw transcript." }],
    { x: px(130), y: px(935), w: px(1660), h: px(50), fontSize: pt(28) });
}

// ---- 7 proposed system
{
  const s = content("05 · Proposed system", "One local app, recording to notes");
  gridCards(s, [
    { ico: "mic", h: "Upload or record", p: "Ten formats, or the mic plus a shared Meet, Zoom or Teams call." },
    { ico: "text", h: "Transcribe", p: "whisper.cpp with voice detection; 99 languages, or translate to English." },
    { ico: "users", h: "Who spoke", p: "sherpa-onnx diarization (about 35 MB); rename and merge speakers." },
    { ico: "spark", h: "Notes", p: "Summary, key points, action items with owners and dates; templates." },
    { ico: "chat", h: "Search and ask", p: "Full-text search; answers cite [mm:ss] and jump to the audio." },
    { ico: "download", h: "Export and share", p: "PDF, Word, Markdown, SRT, CSV, calendar and an HTML page." },
  ]);
}

// ---- 8 architecture
{
  const s = content("06 · System design", "Architecture");
  const box = (x, y, w, h, b, sub, o = {}) => {
    card(s, x, y, w, h, Object.assign({ r: px(20) }, o));
    T(s, [{ text: b, options: { fontFace: HEAD, fontSize: o.bfs || pt(33), bold: true, color: K.text, breakLine: true } }, { text: sub, options: { fontSize: pt(25), color: K.muted } }],
      { x: x + px(14), y, w: w - px(28), h, align: "center", valign: "middle" });
  };
  // client zone
  card(s, px(130), px(270), px(420), px(470), { fill: K.zoneFill, line: K.zone, dash: "dash" });
  T(s, "Browser or desktop app", { x: px(156), y: px(284), w: px(380), h: px(34), fontFace: HEAD, fontSize: pt(21) });
  box(px(158), px(340), px(364), px(170), "React web UI", "pages, player, editors", { line: K.client });
  box(px(158), px(540), px(364), px(170), "Recorder", "mic + shared call sound", { line: K.client });
  // arrows
  [["API calls", 425], ["upload", 625]].forEach(([t, y]) => {
    s.addShape(pres.shapes.LINE, { x: px(565), y: px(y), w: px(110), h: 0, line: { color: K.accent, width: 2, endArrowType: "triangle" } });
    T(s, t, { x: px(550), y: px(y - 44), w: px(140), h: px(34), fontFace: HEAD, fontSize: pt(21), align: "center" });
  });
  // main zone
  const mx = 690, mw = 1100;
  card(s, px(mx), px(270), px(mw), px(470), { fill: K.zoneFill, line: K.zone, dash: "dash" });
  T(s, "Your computer · 127.0.0.1:8000 only", { x: px(mx + 26), y: px(284), w: px(mw - 52), h: px(34), fontFace: HEAD, fontSize: pt(21) });
  box(px(mx + 28), px(340), px(mw - 56), px(190), "privmeet-server", "one Rust program · JSON API · CSRF\npipeline thread, one job at a time", { fill: K.cardHi, line: K.core, bfs: pt(36) });
  const tw = (mw - 56 - 2 * 18) / 3;
  [["Ollama", "Qwen2.5 model"], ["FFmpeg", "convert, probe"], ["SQLite + FTS5", "meetings, search"]].forEach(([b, sub], i) =>
    box(px(mx + 28 + i * (tw + 18)), px(556), px(tw), px(156), b, sub));
  box(px(mx + mw * 0.2), px(770), px(mw * 0.6), px(120), "Optional cloud LLM", "off by default · HTTPS, opt-in", { fill: K.warnCard, line: K.warn, dash: "dash" });
  // pills
  let x = 130;
  ["Local first", "One process, one queue", "One heavy model at a time", "Hardware-aware tiers"].forEach((t) => {
    const w = t.length * 15.5 + 50;
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: px(x), y: px(930), w: px(w), h: px(56), rectRadius: px(28), fill: { color: K.pill }, line: { color: K.pillLine, width: 1 } });
    T(s, t, { x: px(x), y: px(930), w: px(w), h: px(56), align: "center", valign: "middle", fontFace: HEAD, fontSize: pt(25), color: K.pillText });
    x += w + 18;
  });
}

// ---- 9 pipeline and tiers
{
  const s = content("06 · System design", "Pipeline and hardware tiers");
  const steps = [["Upload", "validate"], ["Convert", "FFmpeg · 16 kHz"], ["Transcribe", "whisper.cpp + VAD"], ["Diarize", "sherpa-onnx"], ["Summarize", "LLM map-reduce"], ["Done", "notes ready"]];
  const w = (1660 - 5 * 40) / 6, y = 300, h = 170;
  steps.forEach(([b, sub], i) => {
    const x = 130 + i * (w + 40), done = i === 5;
    card(s, px(x), px(y), px(w), px(h), { r: px(22), fill: done ? K.okCard : K.card, line: done ? K.ok : K.border });
    s.addShape(pres.shapes.OVAL, { x: px(x + w / 2 - 22), y: px(y - 22), w: px(44), h: px(44), fill: { color: done ? K.ok : K.p600 }, line: { type: "none" } });
    T(s, String(i + 1), { x: px(x + w / 2 - 22), y: px(y - 22), w: px(44), h: px(44), align: "center", valign: "middle", fontFace: HEAD, fontSize: pt(22), bold: true, color: "FFFFFF" });
    T(s, [{ text: b, options: { fontFace: HEAD, fontSize: pt(31), bold: true, color: K.text, breakLine: true } }, { text: sub, options: { fontSize: pt(24) } }],
      { x: px(x + 8), y: px(y + 20), w: px(w - 16), h: px(h - 30), align: "center", valign: "middle" });
    if (i < 5) T(s, "→", { x: px(x + w + 2), y: px(y), w: px(36), h: px(h), align: "center", valign: "middle", fontSize: pt(32), color: K.accent });
  });
  T(s, "One heavy model in memory at a time. A failed meeting keeps its error and can be retried.", { x: px(130), y: px(505), w: px(1660), h: px(50), align: "center", fontSize: pt(28) });
  table(s, ["Tier", "When", "Whisper", "Language model", "Speakers"], [
    ["Low", "under 7.5 GB RAM, no GPU", "base, 8-bit, CPU", "qwen2.5:1.5b", "off (can turn on)"],
    ["Mid", "7.5 GB or more, no GPU", "small, 8-bit, CPU", "qwen2.5:3b", "on"],
    ["High", "NVIDIA GPU", "large-v3-turbo, CUDA", "qwen2.5:7b (3b on 4 GB)", "on"],
  ], { x: px(130), y: px(600), w: px(1660), colW: [px(170), px(420), px(380), px(420), px(270)], rowH: px(96) });
}

// ---- 10 technology stack
{
  const s = content("07 · Implementation", "Technology stack");
  const rows = [["layout", "Interface", "React 19, Vite, Tailwind CSS 4, lucide icons; Tauri 2 desktop app"],
    ["box", "Server", "Rust: axum + tokio, one process, one pipeline thread; CSRF and Host checks"],
    ["spark", "AI models", "whisper.cpp + Silero VAD · sherpa-onnx · Qwen2.5 via Ollama (cloud optional)"],
    ["search", "Data and media", "SQLite with FTS5 full-text search · FFmpeg / ffprobe"],
    ["download", "Delivery", "Docker images (CPU + GPU) · GitHub Actions · .exe, .msi, .deb, AppImage, Arch"]];
  const h = 124, gap = 20;
  rows.forEach(([ic, t, p], i) => {
    const y = px(270 + i * (h + gap));
    card(s, px(130), y, px(1660), px(h));
    ico(s, ic, px(164), y + px((h - 84) / 2));
    H3(s, t, px(290), y, px(360), { h: px(h), valign: "middle" });
    T(s, p, { x: px(660), y, w: px(1100), h: px(h), valign: "middle", fontSize: pt(30) });
  });
}

// ---- 11 the working application
{
  const s = content("07 · Results", "The working application");
  const shots = [[`meeting-summary-${SHOT_THEME}.png`, "AI summary, key points, action items, participants"], ["meeting-transcript-indigo.png", "Transcript: synced player, speakers, cited Q&A"]];
  const w = (1660 - 44) / 2, h = w * 800 / 1280;
  shots.forEach(([f, cap], i) => {
    const x = px(130 + i * (w + 44)), y = px(300);
    s.addImage({ path: path.join(SHOTS, f), x, y, w: px(w), h: px(h), rounding: false, altText: cap,
      shadow: { type: "outer", color: "000000", opacity: LIGHT ? 0.15 : 0.35, blur: 18, offset: 8, angle: 90 } });
    s.addShape(pres.shapes.RECTANGLE, { x, y, w: px(w), h: px(h), fill: { type: "none" }, line: { color: K.border, width: 1.5 } });
    T(s, cap, { x, y: y + px(h + 24), w: px(w), h: px(50), align: "center", fontSize: pt(29) });
  });
}

// ---- 12 speed and memory
{
  const s = content("07 · Results", "Speed and memory");
  card(s, px(130), px(290), px(820), px(640));
  H3(s, "Processing a 10-minute meeting", px(170), px(330), px(740));
  s.addChart(pres.charts.BAR, [{ name: "Seconds", labels: ["Low · 6 GB, CPU", "Mid · 8 GB+, CPU", "High · 4 GB GPU"], values: [44, 144, 125] }], {
    x: px(150), y: px(400), w: px(780), h: px(510), barDir: "bar", catAxisOrientation: "maxMin",
    chartColors: [K.grad], barGapWidthPct: 55,
    showValue: true, dataLabelPosition: "outEnd", dataLabelFormatCode: '0" s"', dataLabelColor: K.text, dataLabelFontSize: 16, dataLabelFontFace: HEAD, dataLabelFontBold: true,
    catAxisLabelColor: K.muted, catAxisLabelFontSize: 14, catAxisLabelFontFace: "+mn-lt", catAxisLineShow: false,
    valAxisHidden: true, valAxisMaxVal: 175, valAxisMinVal: 0, valGridLine: { style: "none" }, catGridLine: { style: "none" },
    showLegend: false, showTitle: false,
  });
  const stats = [["263 → 20 MB", "idle server memory after the rewrite from Django to Rust"], ["< 0.5 GB", "peak server memory; the LLM loads after speech models are freed"],
    ["2.9×", "faster high tier on a 4 GB GPU"], ["18.7 → 1.4 %", "CPU of an idle animated theme"]];
  const w = (780 - 30) / 2, h = (640 - 30) / 2;
  stats.forEach(([b, p], i) => {
    const x = px(1010 + (i % 2) * (w + 30)), y = px(290 + Math.floor(i / 2) * (h + 30));
    card(s, x, y, px(w), px(h));
    T(s, b, { x: x + px(30), y: y + px(34), w: px(w - 60), h: px(80), fontFace: HEAD, fontSize: pt(42), bold: true, color: K.accent });
    T(s, p, { x: x + px(30), y: y + px(124), w: px(w - 60), h: px(h - 150), fontSize: pt(27) });
  });
}

// ---- 13 testing
{
  const s = content("07 · Results", "Testing");
  const stats = [["86", "unit tests (68 server, 18 desktop), in CI"], ["9", "API tests through the real router"], ["156", "UI page loads, 0 errors"], ["44,858", "API requests in 60 s, 0 errors"]];
  const w = (1660 - 90) / 4;
  stats.forEach(([b, p], i) => {
    const x = px(130 + i * (w + 30)), y = px(270);
    card(s, x, y, px(w), px(220));
    T(s, b, { x: x + px(30), y: y + px(28), w: px(w - 60), h: px(76), fontFace: HEAD, fontSize: pt(54), bold: true, color: K.accent });
    T(s, p, { x: x + px(30), y: y + px(112), w: px(w - 60), h: px(90), fontSize: pt(27) });
  });
  table(s, ["Same 57 s meeting", "Size", "Processing time", "Server peak"], [
    ["MP3, 64 kb/s", "455 KB", "63.5 s", "392 MB"], ["WAV, 16 kHz PCM", "1.8 MB", "65.0 s", "392 MB"],
    ["MP4 video, AAC", "449 KB", "59.7 s", "391 MB"], ["WebM Opus (browser recording)", "183 KB", "58.7 s", "392 MB"],
  ], { x: px(130), y: px(534), w: px(1660), colW: [px(620), px(320), px(400), px(320)], rowH: px(96) });
}

// ---- 14 conclusion
{
  const s = content("08 · Conclusion", "Conclusion and future scope");
  card(s, px(130), px(280), px(850), px(660));
  H3(s, "What we delivered", px(170), px(316), px(770), { color: K.ok });
  const done = ["Recording to transcript, speakers, notes, search and cited Q&A, all on the user's computer.", "Fits a 6 GB laptop with no GPU; uses an NVIDIA GPU when present.",
    "The Rust rewrite cut idle memory from 263 MB to 20 MB.", "Windows and Linux installers and Docker images, now at v0.1.8."];
  T(s, done.map((t, i) => ({ text: t, options: { bullet: { code: "25A0" }, paraSpaceAfter: 18, breakLine: i < done.length - 1 } })),
    { x: px(170), y: px(390), w: px(770), h: px(520), fontSize: pt(31), valign: "middle" });
  H3(s, "Future scope", px(1040), px(290), px(750));
  const fut = ["Live transcript preview while the meeting runs", "Semantic search with a small embedding model", "Better diarization with a speaker-count hint",
    "Multi-user mode for a team's own server", "Calendar and meeting-app integration", "Mobile capture app sending to your own server"];
  fut.forEach((t, i) => {
    const y = px(380 + i * 92);
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: px(1040), y: y + px(22), w: px(22), h: px(22), rectRadius: px(6), fill: { color: K.grad }, line: { type: "none" } });
    T(s, t, { x: px(1086), y, w: px(704), h: px(66), valign: "middle", fontSize: pt(32) });
  });
}

// ---- 15 thank you
{
  const s = pres.addSlide({ masterName: "PM_END" }); n++;
  s.addImage({ path: art("logo.png"), x: px(140), y: px(300), w: px(120), h: px(120), altText: "PrivMeet logo" });
  T(s, "Thank you", { x: px(140), y: px(450), w: px(1300), h: px(170), fontFace: HEAD, fontSize: pt(150), bold: true, color: K.text, valign: "middle" });
  T(s, "Questions?", { x: px(140), y: px(630), w: px(1000), h: px(70), fontFace: HEAD, fontSize: pt(46), bold: true, color: K.text });
  T(s, "privmeet.olittechnologies.co.in · github.com/kashish1809/PrivMeet", { x: px(140), y: px(714), w: px(1400), h: px(50), fontSize: pt(32) });
}

await pres.writeFile({ fileName: fileFor(THEME) });
console.log("wrote", fileFor(THEME), n, "slides");
}

(async () => {
  fs.mkdirSync(OUTDIR, { recursive: true });
  for (const t of picked.length ? picked : Object.keys(THEMES)) {
    if (!THEMES[t]) throw new Error("unknown theme " + t);
    await build(t);
  }
})();
