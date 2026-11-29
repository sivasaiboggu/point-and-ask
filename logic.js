(function(){
// Pure logic for Point-and-Ask — no DOM, no network. Tested by tests/logic.test.js
const MODELS = ["gemini-3.8-flash", "gemini-3.6-flash", "gemini-3.5-flash-lite"];
const DEFAULT_MODEL = "gemini-3.8-flash";
const LANGUAGES = [
  { code: "en", label: "English", speech: "en-IN", promptName: "English" },
  { code: "hi", label: "हिन्दी", speech: "hi-IN", promptName: "Hindi" },
  { code: "te", label: "తెలుగు", speech: "te-IN", promptName: "Telugu" },
];

const DANGER_WORDS = [
  "spark", "sparking", "smoke", "smoking", "burning smell", "gas", "gas leak", "gas smell",
  "mains", "live wire", "exposed wire", "shock", "electrocution", "battery swell",
  "swollen battery", "fire", "flame",
];

function detectSafety(question, whatItSees = "") {
  const text = `${question} ${whatItSees}`.toLowerCase();
  return DANGER_WORDS.some((w) => text.includes(w)) ? "stop" : "ok";
}

function buildPrompt(question, languageCode) {
  const lang = LANGUAGES.find((l) => l.code === languageCode) || LANGUAGES[0];
  return [
    "You see one photo and one question. Answer in short spoken sentences in " + lang.promptName + ".",
    "First identify what is in the photo in one short sentence.",
    "Then give 3 to 5 safe, practical checks the person can do.",
    "If the photo is unclear, say so and ask for a closer photo instead of guessing.",
    "NEVER give repair instructions for mains electricity, gas, sparking, smoking, burning smells or damaged batteries.",
    "For those, say stop, do not touch it, and call a qualified technician.",
    "Question: " + question,
    'Return JSON only with keys: whatItSees (string), spokenAnswer (string, 2-4 short sentences), steps (array of 3-5 strings), safety ("ok", "caution" or "stop"), confidence ("high", "medium" or "low").',
  ].join(" ");
}

const ANSWER_SCHEMA = {
  type: "OBJECT",
  properties: {
    whatItSees: { type: "STRING" },
    spokenAnswer: { type: "STRING" },
    steps: { type: "ARRAY", items: { type: "STRING" } },
    safety: { type: "STRING", enum: ["ok", "caution", "stop"] },
    confidence: { type: "STRING", enum: ["high", "medium", "low"] },
  },
  required: ["whatItSees", "spokenAnswer", "steps", "safety", "confidence"],
};

function buildGeminiPayload({ imageBase64, mimeType, question, language, model }) {
  return {
    url: `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    body: {
      contents: [{
        parts: [
          { inlineData: { mimeType, data: imageBase64 } },
          { text: buildPrompt(question, language) },
        ],
      }],
      generationConfig: { responseMimeType: "application/json", responseSchema: ANSWER_SCHEMA, maxOutputTokens: 800 },
    },
  };
}

function parseGeminiAnswer(rawText) {
  const parsed = JSON.parse(rawText);
  const text = parsed?.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") || "";
  if (!text.trim()) throw new Error("Gemini returned an empty answer.");
  const answer = JSON.parse(text);
  if (typeof answer.whatItSees !== "string" || typeof answer.spokenAnswer !== "string") {
    throw new Error("Gemini returned an answer in an unexpected shape.");
  }
  if (!Array.isArray(answer.steps) || answer.steps.length === 0) answer.steps = [];
  if (!["ok", "caution", "stop"].includes(answer.safety)) answer.safety = "caution";
  if (!["high", "medium", "low"].includes(answer.confidence)) answer.confidence = "low";
  return answer;
}

function describeGeminiError(status, bodyText = "") {
  if (status === 429) return "Gemini is rate-limited right now (429). Wait a minute and try again — your photo and question are still here.";
  if (status === 400) return "Gemini rejected the request (400). The photo may be too large, or the key may be wrong. Check Settings and try a smaller photo.";
  if (status === 401 || status === 403) return "Gemini did not accept the API key (HTTP " + status + "). Check the key in Settings — it comes from Google AI Studio and is free.";
  if (status === 404) return "Gemini could not find that model (404). Try gemini-3.8-flash in Settings.";
  return "Gemini returned an error (HTTP " + status + "). " + (bodyText ? bodyText.slice(0, 120) : "Try again in a moment.");
}

function confidenceLine(confidence) {
  if (confidence === "high") return "Fairly sure — still worth a quick check.";
  if (confidence === "medium") return "A reasonable guess — double-check before acting.";
  return "Not sure from this photo — take a closer one if it matters.";
}

function validateSettings(s) {
  const out = { apiKey: (s?.apiKey || "").trim(), model: DEFAULT_MODEL, language: "en", voiceRate: 1, autoRead: true };
  if (MODELS.includes(s?.model)) out.model = s.model;
  if (LANGUAGES.some((l) => l.code === s?.language)) out.language = s.language;
  const r = Number(s?.voiceRate);
  if (Number.isFinite(r) && r >= 0.5 && r <= 2) out.voiceRate = r;
  if (typeof s?.autoRead === "boolean") out.autoRead = s.autoRead;
  return out;
}

function askToMarkdown(ask) {
  const lines = [`# Point-and-Ask — ${ask.question}`, "", `Asked: ${new Date(ask.createdAt).toLocaleString()}`, `Source: ${ask.source === "demo" ? "Demo (sample answer)" : "Live Gemini answer"}`, "", `What it sees: ${ask.answer.whatItSees}`, "", ask.answer.spokenAnswer, ""];
  ask.answer.steps.forEach((s, i) => lines.push(`${i + 1}. ${s}`));
  lines.push("", `Safety: ${ask.answer.safety} · Confidence: ${ask.answer.confidence}`, "", "AI guess — verify before acting.");
  return lines.join("\n");
}

// Fit an image inside maxSide, keeping aspect ratio. Returns [w,h].
function fitSize(w, h, maxSide = 1024) {
  const m = Math.max(w, h);
  if (m <= maxSide) return [w, h];
  const s = maxSide / m;
  return [Math.round(w * s), Math.round(h * s)];
}

// Can this photo be sent to Gemini? Demo photos are SVG samples with no
// image bytes (base64 is empty) — sending one would only produce a 400 from
// Gemini, so the app must say so instead of asking.
function canAskLive(photo) {
  if (!photo) return { ok: false, error: "Take or upload a photo first — the answer needs something to look at." };
  if (photo.demo) return { ok: false, error: "This is a demo photo — a sample, not a real picture. Take or upload a real photo to ask live." };
  if (!photo.base64) return { ok: false, error: "This photo has no image data to send. Take or upload a photo and try again." };
  return { ok: true };
}

// History is stored in localStorage, which is small (~5 MB) and throws when
// full — a throw in the middle of asking used to swallow the answer entirely.
// pruneHistory returns a storable copy: it drops the photo from every record
// except the newest first, then drops whole old records, until the JSON fits.
function pruneHistory(history, maxBytes) {
  const limit = maxBytes || 2500000;
  let copy = (history || []).map((h) => ({ ...h }));
  const size = () => JSON.stringify(copy).length;
  for (let i = copy.length - 1; i > 0 && size() > limit; i--) {
    if (copy[i].imageDataUrl) copy[i] = { ...copy[i], imageDataUrl: "" };
  }
  while (copy.length > 1 && size() > limit) copy.pop();
  if (size() > limit && copy.length) copy[0] = { ...copy[0], imageDataUrl: "" };
  return copy;
}

globalThis.PA_LOGIC = { MODELS, DEFAULT_MODEL, LANGUAGES, DANGER_WORDS, detectSafety, buildPrompt, ANSWER_SCHEMA, buildGeminiPayload, parseGeminiAnswer, describeGeminiError, confidenceLine, validateSettings, askToMarkdown, fitSize, canAskLive, pruneHistory };

})();
