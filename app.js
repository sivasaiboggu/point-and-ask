const { buildGeminiPayload, parseGeminiAnswer, describeGeminiError, detectSafety, confidenceLine, validateSettings, askToMarkdown, fitSize, canAskLive, pruneHistory, LANGUAGES, DEFAULT_MODEL } = window.PA_LOGIC;
const DEMO_OBJECTS = window.PA_DEMO;

const $ = (id) => document.getElementById(id);
const SETTINGS_KEY = "pa.settings.v1";
const HISTORY_KEY = "pa.history.v1";

function loadSettings() {
  try { return validateSettings(JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}")); }
  catch { return validateSettings({}); }
}
function saveSettings(s) { localStorage.setItem(SETTINGS_KEY, JSON.stringify(s)); }
function loadHistory() {
  try { const h = JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]"); return Array.isArray(h) ? h : []; }
  catch { return []; }
}
function saveHistory(h) {
  // localStorage throws when full; never let saving history break the ask.
  try { localStorage.setItem(HISTORY_KEY, JSON.stringify(h)); }
  catch {
    try { localStorage.setItem(HISTORY_KEY, JSON.stringify(pruneHistory(h))); }
    catch { /* history stays in memory for this session; the answer still shows */ }
  }
}

let settings = loadSettings();
let stream = null;
let photo = null; // { dataUrl, mimeType, base64 }
let currentAsk = null;

// ---------- tabs ----------
document.querySelectorAll("nav.tabs button").forEach((b) => {
  b.addEventListener("click", () => {
    document.querySelectorAll("nav.tabs button").forEach((x) => x.setAttribute("aria-selected", String(x === b)));
    document.querySelectorAll("section.view").forEach((v) => v.classList.add("hidden"));
    $("view-" + b.dataset.view).classList.remove("hidden");
    if (b.dataset.view === "history") renderHistory();
  });
});
$("btn-goto-settings").addEventListener("click", () => $("tab-settings").click());

// ---------- camera ----------
$("btn-camera").addEventListener("click", async () => {
  if (!navigator.mediaDevices?.getUserMedia) {
    showError("This browser cannot open the camera. Use Upload a photo instead.");
    return;
  }
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
    const v = $("video");
    v.srcObject = stream; v.classList.remove("hidden");
    $("vf-empty").classList.add("hidden"); $("preview").classList.add("hidden");
    $("btn-camera").classList.add("hidden"); $("btn-capture").classList.remove("hidden");
    hideError();
  } catch {
    showError("The camera is not available or permission was denied. Use Upload a photo instead — it works the same way.");
  }
});
$("btn-capture").addEventListener("click", () => {
  const v = $("video");
  const [w, h] = fitSize(v.videoWidth || 640, v.videoHeight || 480, 1024);
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  c.getContext("2d").drawImage(v, 0, 0, w, h);
  setPhoto(c.toDataURL("image/jpeg", 0.8), "image/jpeg");
  stopCamera();
});
$("btn-retake").addEventListener("click", () => {
  photo = null; currentAsk = null;
  $("preview").classList.add("hidden"); $("preview").src = "";
  $("vf-empty").classList.remove("hidden"); $("answer").classList.add("hidden");
  $("btn-retake").classList.add("hidden"); $("btn-camera").classList.remove("hidden");
  $("ask-status").textContent = "";
});
function stopCamera() {
  stream?.getTracks().forEach((t) => t.stop()); stream = null;
  $("video").classList.add("hidden"); $("btn-capture").classList.add("hidden");
  $("btn-camera").classList.remove("hidden");
}
$("btn-upload").addEventListener("click", () => $("file-input").click());
$("file-input").addEventListener("change", (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      const [w, h] = fitSize(img.width, img.height, 1024);
      const c = document.createElement("canvas"); c.width = w; c.height = h;
      c.getContext("2d").drawImage(img, 0, 0, w, h);
      setPhoto(c.toDataURL("image/jpeg", 0.8), "image/jpeg");
    };
    img.src = reader.result;
  };
  reader.readAsDataURL(file);
  e.target.value = "";
});
function setPhoto(dataUrl, mimeType) {
  photo = { dataUrl, mimeType, base64: dataUrl.split(",")[1] };
  $("preview").src = dataUrl; $("preview").classList.remove("hidden");
  $("vf-empty").classList.add("hidden"); $("video").classList.add("hidden");
  $("btn-retake").classList.remove("hidden"); $("btn-camera").classList.add("hidden"); $("btn-capture").classList.add("hidden");
  $("question").focus();
}

// ---------- voice input ----------
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
if (!SR) $("voice-note").textContent = "Voice input is not available in this browser. Typing always works.";
$("btn-mic").addEventListener("click", () => {
  if (!SR) { $("voice-note").textContent = "Voice input is not available in this browser — type your question instead."; return; }
  const rec = new SR();
  const lang = LANGUAGES.find((l) => l.code === settings.language) || LANGUAGES[0];
  rec.lang = lang.speech; rec.interimResults = false; rec.maxAlternatives = 1;
  $("btn-mic").classList.add("listening"); $("ask-status").textContent = "Listening… speak now.";
  rec.onresult = (e) => { $("question").value = e.results[0][0].transcript; $("ask-status").textContent = ""; };
  rec.onerror = () => { $("ask-status").textContent = "Voice input did not hear anything — type your question instead."; };
  rec.onend = () => $("btn-mic").classList.remove("listening");
  try { rec.start(); } catch { $("btn-mic").classList.remove("listening"); }
});

// ---------- speech output ----------
function speak(text) {
  if (!("speechSynthesis" in window)) return false;
  window.speechSynthesis.cancel();
  const lang = LANGUAGES.find((l) => l.code === settings.language) || LANGUAGES[0];
  const u = new SpeechSynthesisUtterance(text);
  u.lang = lang.speech; u.rate = settings.voiceRate;
  window.speechSynthesis.speak(u);
  return true;
}
function stopSpeaking() { if ("speechSynthesis" in window) window.speechSynthesis.cancel(); }

// ---------- chips ----------
$("chips").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-q]");
  if (b) { $("question").value = b.dataset.q; $("question").focus(); }
});

// ---------- ask ----------
$("btn-ask").addEventListener("click", ask);
$("question").addEventListener("keydown", (e) => { if (e.key === "Enter") ask(); });

async function ask() {
  hideError(); stopSpeaking();
  const question = $("question").value.trim();
  const photoCheck = canAskLive(photo);
  if (!photoCheck.ok) { showError(photoCheck.error); return; }
  if (!question) { showError("Ask a question about the photo first."); $("question").focus(); return; }
  if (!settings.apiKey) { $("nokey").classList.remove("hidden"); $("nokey").scrollIntoView({ behavior: "smooth", block: "nearest" }); return; }
  $("nokey").classList.add("hidden");
  $("ask-status").textContent = "Looking at the photo…";
  $("btn-ask").disabled = true;
  const started = Date.now();
  try {
    const { url, body } = buildGeminiPayload({ imageBase64: photo.base64, mimeType: photo.mimeType, question, language: settings.language, model: settings.model });
    const res = await fetch(url + "?key=" + encodeURIComponent(settings.apiKey), {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(describeGeminiError(res.status, await res.text().catch(() => "")));
    let answer = parseGeminiAnswer(await res.text());
    // Client-side safety second opinion: never let a "stop" case slip through as "ok".
    if (detectSafety(question, answer.whatItSees) === "stop" && answer.safety !== "stop") answer = { ...answer, safety: "stop" };
    const askRecord = { id: "ask-" + Date.now(), createdAt: new Date().toISOString(), question, language: settings.language, source: "live", imageDataUrl: photo.dataUrl, answer, heardMs: Date.now() - started };
    saveAsk(askRecord);
    renderAnswer(askRecord, $("answer"));
    if (settings.autoRead) speak(answer.spokenAnswer);
  } catch (err) {
    showError(err.message || "Something went wrong. Try again in a moment.");
  } finally {
    $("ask-status").textContent = ""; $("btn-ask").disabled = false;
  }
}

function saveAsk(record) {
  const h = loadHistory(); h.unshift(record); saveHistory(h.slice(0, 100));
}

function renderAnswer(askRecord, container) {
  currentAsk = askRecord;
  const a = askRecord.answer;
  const safetyHtml = a.safety === "stop"
    ? `<div class="safety stop">Stop — do not touch it. Call a qualified technician. No repair steps are given for this.</div>`
    : a.safety === "caution"
      ? `<div class="safety caution">Be careful with this one — follow the steps below and stop if anything smells, sparks or feels hot.</div>` : "";
  container.innerHTML = `
    <span class="eyebrow">${askRecord.source === "demo" ? "Demo — sample answer" : "Live answer · " + askRecord.heardMs + " ms · " + settings.model}</span>
    <span class="badge ${askRecord.source === "demo" ? "demo" : ""}" style="margin-left:8px">${askRecord.source === "demo" ? "DEMO" : "LIVE"}</span>
    <h2>${escapeHtml(askRecord.question)}</h2>
    <p class="muted">It sees: ${escapeHtml(a.whatItSees)}</p>
    <p class="spoken">${escapeHtml(a.spokenAnswer)}</p>
    ${safetyHtml}
    <ol>${a.steps.map((s) => `<li>${escapeHtml(s)}</li>`).join("")}</ol>
    <div class="meta"><span>Confidence: ${a.confidence} — ${confidenceLine(a.confidence)}</span><span>Safety: ${a.safety}</span></div>
    <div class="row">
      <button class="btn primary" data-act="speak">Read it out loud</button>
      <button class="btn" data-act="stop">Stop reading</button>
      <button class="btn" data-act="copy">Copy answer</button>
      <button class="btn" data-act="md">Copy as Markdown</button>
    </div>
    <p class="disclaimer">AI guess — verify before acting. If anything about this looks wrong, trust your own eyes over the answer.</p>`;
  container.classList.remove("hidden");
  container.querySelector('[data-act="speak"]').addEventListener("click", () => speak(a.spokenAnswer));
  container.querySelector('[data-act="stop"]').addEventListener("click", stopSpeaking);
  container.querySelector('[data-act="copy"]').addEventListener("click", (e) => copyText(a.spokenAnswer, e.target));
  container.querySelector('[data-act="md"]').addEventListener("click", (e) => copyText(askToMarkdown(askRecord), e.target));
  container.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
async function copyText(text, btn) {
  try { await navigator.clipboard.writeText(text); if (btn) { const t = btn.textContent; btn.textContent = "Copied"; setTimeout(() => { btn.textContent = t; }, 1500); } }
  catch { showError("Copy did not work in this browser — select the text and copy it by hand."); }
}
function showError(msg) { $("error-text").textContent = msg; $("error-box").classList.remove("hidden"); }
function hideError() { $("error-box").classList.add("hidden"); }

// ---------- demo objects ----------
const grid = $("demo-grid");
DEMO_OBJECTS.forEach((d) => {
  const b = document.createElement("button");
  b.className = "demo-card"; b.type = "button";
  b.innerHTML = `<img src="${d.image}" alt="Sample photo: ${escapeHtml(d.title)}"><span>${escapeHtml(d.title)}</span><small>“${escapeHtml(d.question)}”</small>`;
  b.addEventListener("click", () => {
    stopSpeaking();
    photo = { dataUrl: d.image, mimeType: "image/svg+xml", base64: "", demo: true };
    $("preview").src = d.image; $("preview").classList.remove("hidden");
    $("vf-empty").classList.add("hidden"); $("video").classList.add("hidden");
    $("btn-retake").classList.remove("hidden");
    $("btn-camera").classList.add("hidden"); $("btn-capture").classList.add("hidden");
    $("question").value = d.question;
    const record = { id: "demo-" + d.id + "-" + Date.now(), createdAt: new Date().toISOString(), question: d.question, language: settings.language, source: "demo", imageDataUrl: d.image, answer: d.answer, heardMs: 0 };
    saveAsk(record);
    renderAnswer(record, $("answer"));
    if (settings.autoRead) speak(d.answer.spokenAnswer);
    hideError(); $("nokey").classList.add("hidden");
  });
  grid.appendChild(b);
});

// ---------- history ----------
function renderHistory() {
  const q = ($("hist-search").value || "").toLowerCase();
  const list = $("hist-list");
  const items = loadHistory().filter((h) => !q || h.question.toLowerCase().includes(q) || (h.answer.whatItSees || "").toLowerCase().includes(q));
  if (!items.length) {
    list.innerHTML = `<div class="notice"><h3>Nothing here yet</h3><p>Ask about a photo and it will show up here, newest first.</p></div>`;
    return;
  }
  list.innerHTML = "";
  items.forEach((h) => {
    const b = document.createElement("button");
    b.className = "hist-item"; b.type = "button";
    b.innerHTML = `<img src="${h.imageDataUrl}" alt=""><span><span class="q">${escapeHtml(h.question)}</span><br><span class="m">${new Date(h.createdAt).toLocaleString()} · ${h.source} · ${escapeHtml(h.answer.safety)}</span></span><span class="x muted" aria-hidden="true">›</span>`;
    b.addEventListener("click", () => { renderAnswer(h, $("hist-answer")); $("hist-answer").scrollIntoView({ behavior: "smooth" }); });
    const del = document.createElement("button");
    del.className = "btn small danger"; del.textContent = "Delete"; del.type = "button";
    del.addEventListener("click", (e) => { e.stopPropagation(); saveHistory(loadHistory().filter((x) => x.id !== h.id)); renderHistory(); });
    const row = document.createElement("div");
    row.style.cssText = "display:flex;gap:8px;align-items:stretch";
    row.appendChild(b); row.appendChild(del);
    list.appendChild(row);
  });
}
$("hist-search").addEventListener("input", renderHistory);
$("btn-clear-history").addEventListener("click", () => {
  if (confirm("Delete all saved asks on this device?")) { saveHistory([]); $("hist-answer").innerHTML = ""; renderHistory(); }
});

// ---------- settings ----------
function fillSettingsForm() {
  $("api-key").value = settings.apiKey || "";
  $("model").value = settings.model || DEFAULT_MODEL;
  $("language").value = settings.language;
  $("voice-rate").value = String(settings.voiceRate);
  $("auto-read").checked = settings.autoRead;
}
$("btn-save-settings").addEventListener("click", () => {
  settings = validateSettings({ apiKey: $("api-key").value, model: $("model").value, language: $("language").value, voiceRate: $("voice-rate").value, autoRead: $("auto-read").checked });
  saveSettings(settings);
  $("settings-status").textContent = settings.apiKey ? "Saved. Live answers are ready." : "Saved. Add a key to get live answers.";
});
$("btn-show-key").addEventListener("click", () => {
  const el = $("api-key"); el.type = el.type === "password" ? "text" : "password";
  $("btn-show-key").textContent = el.type === "password" ? "Show key" : "Hide key";
});
$("btn-clear-key").addEventListener("click", () => {
  settings = { ...settings, apiKey: "" }; saveSettings(settings); $("api-key").value = "";
  $("key-status").textContent = "Key cleared.";
});
fillSettingsForm();
// Deep link for rehearsal / screenshots: #demo-fan, #demo-plant or #demo-menu opens that demo answer.
const demoHash = (location.hash || "").replace("#demo-", "");
if (demoHash) {
  const card = [...grid.children].find((c, i) => DEMO_OBJECTS[i].id === demoHash);
  if (card) setTimeout(() => card.click(), 300);
}
