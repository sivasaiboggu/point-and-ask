import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// The app loads logic.js / demo-data.js as classic scripts in the browser,
// so the tests load the same files in a vm sandbox instead of importing them.
const root = path.dirname(fileURLToPath(import.meta.url));
const sandbox = { globalThis: {} };
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(root, "..", "logic.js"), "utf8"), sandbox);
vm.runInContext(fs.readFileSync(path.join(root, "..", "demo-data.js"), "utf8"), sandbox);
const {
  MODELS, DEFAULT_MODEL, buildPrompt, buildGeminiPayload, parseGeminiAnswer,
  describeGeminiError, detectSafety, confidenceLine, validateSettings,
  askToMarkdown, fitSize, canAskLive, pruneHistory,
} = sandbox.PA_LOGIC;
const { DEMO_OBJECTS } = { DEMO_OBJECTS: sandbox.PA_DEMO };

const SAMPLE_GEMINI = JSON.stringify({
  candidates: [{ content: { parts: [{ text: JSON.stringify({
    whatItSees: "A ceiling fan, still.",
    spokenAnswer: "It hums but does not spin.",
    steps: ["Switch it off.", "Push the blades.", "Call an electrician if it still hums."],
    safety: "caution", confidence: "medium",
  }) }] } }],
});

test("default model is gemini-3.8-flash and is in the model list", () => {
  assert.equal(DEFAULT_MODEL, "gemini-3.8-flash");
  assert.ok(MODELS.includes("gemini-3.8-flash"));
  assert.ok(MODELS.includes("gemini-3.6-flash"));
  assert.ok(MODELS.includes("gemini-3.5-flash-lite"));
  assert.ok(!MODELS.includes("gemini-2.5-flash"), "deprecated 2.5-flash must not be offered");
  assert.ok(!MODELS.includes("gemini-2.0-flash"), "shut down 2.0-flash must not be offered");
});

test("buildPrompt includes the question and the chosen language", () => {
  const p = buildPrompt("Why is it humming?", "te");
  assert.ok(p.includes("Why is it humming?"));
  assert.ok(p.includes("Telugu"));
  assert.ok(p.toLowerCase().includes("never"));
});

test("buildPrompt falls back to English for an unknown language", () => {
  assert.ok(buildPrompt("q", "xx").includes("English"));
});

test("buildGeminiPayload targets the right model and sends image + prompt", () => {
  const { url, body } = buildGeminiPayload({ imageBase64: "abc", mimeType: "image/jpeg", question: "What is this?", language: "en", model: "gemini-3.8-flash" });
  assert.ok(url.includes("gemini-3.8-flash:generateContent"));
  assert.equal(body.contents[0].parts[0].inlineData.data, "abc");
  assert.equal(body.contents[0].parts[0].inlineData.mimeType, "image/jpeg");
  assert.equal(body.generationConfig.responseMimeType, "application/json");
  assert.ok(body.generationConfig.responseSchema.properties.spokenAnswer);
});

test("parseGeminiAnswer extracts the structured answer", () => {
  const a = parseGeminiAnswer(SAMPLE_GEMINI);
  assert.equal(a.whatItSees, "A ceiling fan, still.");
  assert.equal(a.steps.length, 3);
  assert.equal(a.safety, "caution");
  assert.equal(a.confidence, "medium");
});

test("parseGeminiAnswer throws on an empty candidate list", () => {
  assert.throws(() => parseGeminiAnswer(JSON.stringify({ candidates: [] })), /empty/);
});

test("parseGeminiAnswer throws on malformed inner JSON", () => {
  const bad = JSON.stringify({ candidates: [{ content: { parts: [{ text: "not json" }] } }] });
  assert.throws(() => parseGeminiAnswer(bad));
});

test("parseGeminiAnswer normalises unknown safety/confidence values", () => {
  const raw = JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ whatItSees: "x", spokenAnswer: "y", steps: ["z"], safety: "weird", confidence: "nope" }) }] } }] });
  const a = parseGeminiAnswer(raw);
  assert.equal(a.safety, "caution");
  assert.equal(a.confidence, "low");
});

test("detectSafety flags sparking, smoke and gas, passes a plant question", () => {
  assert.equal(detectSafety("Why is the socket sparking?"), "stop");
  assert.equal(detectSafety("It smells of gas near the cooker"), "stop");
  assert.equal(detectSafety("There is smoke from the plug"), "stop");
  assert.equal(detectSafety("Is this plant overwatered?"), "ok");
  assert.equal(detectSafety("What does this menu say?"), "ok");
});

test("describeGeminiError explains 429, 401 and 404 honestly", () => {
  assert.match(describeGeminiError(429), /rate-limited/);
  assert.match(describeGeminiError(401), /API key/);
  assert.match(describeGeminiError(404), /model/);
  assert.match(describeGeminiError(500), /500/);
});

test("confidenceLine says something different per level", () => {
  assert.notEqual(confidenceLine("high"), confidenceLine("low"));
  assert.match(confidenceLine("low"), /Not sure/);
});

test("validateSettings keeps good values and repairs bad ones", () => {
  const v = validateSettings({ apiKey: "  key123 ", model: "gemini-3.8-flash", language: "hi", voiceRate: "1.25", autoRead: false });
  assert.equal(v.apiKey, "key123");
  assert.equal(v.language, "hi");
  assert.equal(v.voiceRate, 1.25);
  assert.equal(v.autoRead, false);
  const bad = validateSettings({ model: "gpt-9", language: "xx", voiceRate: 99 });
  assert.equal(bad.model, DEFAULT_MODEL);
  assert.equal(bad.language, "en");
  assert.equal(bad.voiceRate, 1);
  assert.equal(bad.apiKey, "");
  // A stored model that Google has since retired also falls back to default.
  assert.equal(validateSettings({ model: "gemini-2.5-flash" }).model, DEFAULT_MODEL);
  assert.equal(validateSettings({ model: "gemini-2.0-flash" }).model, DEFAULT_MODEL);
});

test("askToMarkdown contains question, answer, steps and the honesty note", () => {
  const md = askToMarkdown({ question: "Why hum?", createdAt: "2026-11-23T10:00:00.000Z", source: "demo", answer: { whatItSees: "fan", spokenAnswer: "It hums.", steps: ["A", "B"], safety: "caution", confidence: "medium" } });
  assert.match(md, /Why hum\?/);
  assert.match(md, /1\. A/);
  assert.match(md, /verify before acting/);
  assert.match(md, /Demo/);
});

test("fitSize leaves small images alone and caps large ones at 1024", () => {
  assert.equal(fitSize(640, 480).join("x"), "640x480");
  assert.equal(fitSize(2048, 1536).join("x"), "1024x768");
  assert.equal(fitSize(800, 2000).join("x"), "410x1024");
});

test("demo objects: exactly 3, each with image, question and a complete answer", () => {
  assert.equal(DEMO_OBJECTS.length, 3);
  for (const d of DEMO_OBJECTS) {
    assert.ok(d.id && d.title && d.image && d.question);
    assert.equal(typeof d.answer.whatItSees, "string");
    assert.equal(typeof d.answer.spokenAnswer, "string");
    assert.ok(d.answer.steps.length >= 3, d.id + " needs at least 3 steps");
    assert.ok(["ok", "caution", "stop"].includes(d.answer.safety));
    assert.ok(["high", "medium", "low"].includes(d.answer.confidence));
    assert.ok(!d.answer.spokenAnswer.toLowerCase().includes("seamless"));
  }
  const ids = [...DEMO_OBJECTS.map((d) => d.id)];
  assert.deepEqual(ids, ["fan", "plant", "menu"]);
});

test("demo fan answer is caution, never tells the user to open mains wiring", () => {
  const fan = DEMO_OBJECTS.find((d) => d.id === "fan");
  assert.equal(fan.answer.safety, "caution");
  assert.match(fan.answer.spokenAnswer, /electrician/);
});


test("canAskLive: demo photo is blocked with a plain message, real photo passes", () => {
  assert.equal(canAskLive(null).ok, false);
  const demo = canAskLive({ dataUrl: "x.svg", mimeType: "image/svg+xml", base64: "", demo: true });
  assert.equal(demo.ok, false);
  assert.match(demo.error, /demo photo/i);
  assert.equal(canAskLive({ dataUrl: "data:image/jpeg;base64,AAA", mimeType: "image/jpeg", base64: "AAA" }).ok, true);
  assert.equal(canAskLive({ base64: "" }).ok, false);
});

test("pruneHistory: oversized history drops photos first, keeps the newest ask", () => {
  const big = "x".repeat(100000);
  const history = Array.from({ length: 5 }, (_, i) => ({
    id: "a" + i, question: "q" + i, imageDataUrl: "data:image/jpeg;base64," + big,
    answer: { whatItSees: "s", spokenAnswer: "a", steps: [], safety: "ok", confidence: "high" },
  }));
  const pruned = pruneHistory(history, 150000);
  assert.ok(JSON.stringify(pruned).length <= 150000);
  assert.equal(pruned[0].question, "q0");
  assert.ok(pruned[0].imageDataUrl.length > 0, "newest photo survives");
  assert.equal(pruned.filter((h) => h.imageDataUrl).length, 1);
});
