# Point-and-Ask — Deepened Plan (SaaS level, demoable in 24–48h)

## 1. One-sentence brief
Point your phone at anything, ask in plain words, and hear a short spoken answer with safe next steps — no app install, no typing required.

## 2. Who it is for
- Homeowners / renters facing a broken appliance, a sick plant, a confusing label, menu or error screen.
- People who prefer speaking to typing, including older users and users reading a second language.
- Hackathon judges: the wow moment is a live photo + voice question answered out loud in under 10 seconds.

## 3. Core promise
One photo, one question, one spoken answer. If the app cannot see it clearly or the task is unsafe, it says so plainly instead of guessing.

## 4. Design identity
- Accent: deep teal `#0F766E`. Neutrals: warm off-white paper `#FAFAF7`, ink `#14201F`, muted `#5B6B68`, hairline `#E3E6E2`. No gradients, no glows.
- Type: IBM Plex Sans (400/500/600/700) + IBM Plex Mono for labels, times and confidence. Self-hosted via Google Fonts link with system fallback so the page works offline.
- Signature idea: the **viewfinder** — a camera frame with four teal corner marks, repeated on the capture screen, the photo preview and the answer card. Everything else is flat paper, hairlines and one teal button.
- References (from the playbook): **Mobbin** (real camera / visual-search flows — big capture target, thumb-reach controls), **Linear** (dense, quiet, one accent, honest empty states), **Raycast** (command-first, keyboard-friendly, plain copy). Borrowed: Mobbin's bottom-anchored capture bar, Linear's hairline cards and muted meta text, Raycast's plain "type to ask" field.
- Motion: 150–250ms opacity/transform only — viewfinder corners settle, answer card slides up, mic button pulses while listening. `prefers-reduced-motion` respected.

## 5. Feature set (v1, SaaS level)
1. **Capture:** live camera via `getUserMedia` (rear camera preferred), still-frame capture (one frame, not video — cheaper, faster, fewer quota hits), upload-a-photo fallback, retake.
2. **Ask:** typed question (always works) + voice input via Web Speech `SpeechRecognition` (Chrome/Android; honest fallback message where unsupported) + quick-question chips ("What's wrong with this?", "Is this safe to touch?", "What does this say?").
3. **Answer (live, needs key):** Gemini `gemini-3.8-flash` (verified 29 Nov 2026, Google AI for Developers models page; free tier) via the REST `generateContent` endpoint with the photo as inline base64 + a strict prompt. Returns structured JSON: `whatItSees`, `spokenAnswer` (2–4 short sentences, spoken style), `steps` (3–5 safe checks), `safety` (`ok` | `caution` | `stop`), `confidence` (`high` | `medium` | `low`).
4. **Spoken answer:** `speechSynthesis` reads the spoken answer; play / pause / stop, rate control, auto-play toggle. Language follows the answer language.
5. **Languages:** English, Hindi, Telugu. The prompt, the spoken voice and the UI labels follow the choice. Only languages the team can verify are offered.
6. **Safety guardrails (non-negotiable):** if the photo/question involves mains electricity, gas, sparking, smoking, burning smell, or a damaged battery, the answer is `stop` — no repair steps, just "Stop. Do not touch it. Call a qualified technician." A visible "AI guess — verify before acting" note sits on every answer.
7. **History:** every ask saved to `localStorage` (photo thumbnail as small JPEG data URL, question, answer, safety, time). Search by text, open an old ask, delete one, clear all. Export one ask as plain text (copy to clipboard).
8. **Demo mode (no key needed):** three seeded demo objects — ceiling fan (humming, not spinning), overwatered plant, restaurant menu in Telugu — each with a real sample image drawn in-app and a cached answer, labelled **DEMO — sample answer** in the UI. Demo mode never pretends to be a live Gemini call.
9. **Settings:** Gemini API key field (stored in `localStorage` only, never sent anywhere except Google's API, show/hide, clear), model picker (`gemini-3.8-flash` default, `gemini-3.6-flash`, `gemini-3.5-flash-lite`), voice rate, auto-read toggle, language. A "How to get a free key" link to Google AI Studio.
10. **Honest states everywhere:** no key → the Ask button explains a key is needed and offers Demo mode; camera denied → upload fallback; speech recognition unsupported → typed field is the path; Gemini 429 / network error → plain error with retry, never a fabricated answer; low confidence → the answer says so.
11. **Share/export:** copy answer text, copy the whole ask as Markdown.
12. **Accessibility:** big tap targets (min 44px), keyboard flow (Tab to capture, Enter to ask), `aria-live` for the answer, focus-visible outlines, AA contrast (teal on white 5.9:1, ink on paper 15+:1).

## 6. Data model (localStorage, no server, no database for v1)
- `pa.settings.v1`: `{ apiKey, model, language, voiceRate, autoRead }`
- `pa.history.v1`: array of `{ id, createdAt, question, language, source: "live" | "demo", imageDataUrl (JPEG ≤ 480px), answer: { whatItSees, spokenAnswer, steps[], safety, confidence }, heardMs }`
- `pa.demo.v1` (seeded, in code not storage): 3 demo objects with image (inline SVG), question, cached answer.
- No account, no tracking, no analytics in v1. Photos never leave the device except as the single Gemini request the user triggers.

## 7. User flow end to end
1. Land on the camera screen: viewfinder, "Point at something" line, big teal capture button, "or upload a photo" link, language picker.
2. Capture / upload → photo preview inside the viewfinder frame → "Ask about this photo" field appears with mic button and quick chips.
3. Type or speak a question → Ask. If no key: a plain panel — "Add your free Gemini key in Settings to ask live, or try a demo object below." If a key is set: loading state ("Looking at the photo…", honest stage label), then the answer card slides up.
4. Answer card: what it sees (one line), spoken answer (large text), Play button (reads it aloud), 3–5 numbered steps, safety banner if `caution`/`stop`, confidence line ("Fairly sure — double-check before acting"), "AI guess — verify before acting" note, Copy + Save.
5. Ask is saved to History. History tab lists asks newest first with thumbnails; tap to reopen; search filters; delete per item.
6. Settings tab: key, model, language, voice rate, auto-read, clear history, about/limits.

## 8. API / prompt contract
- Endpoint: `POST https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={key}` with `contents` = image inlineData + text prompt; `generationConfig.responseMimeType: "application/json"`, `responseSchema` for the five fields above.
- System prompt (short): "You see one photo and one question. Answer in short spoken sentences in {language}. Identify what is in the photo first. Give 3–5 safe, practical checks. If the photo is unclear, say so and ask for a closer photo. NEVER give repair instructions for mains electricity, gas, sparking, smoking or damaged batteries — say stop and call a technician. Return JSON only."
- Cost control: one still frame resized to max 1024px JPEG quality 0.8 before sending; one request per ask; no retries on 429 (show the error, suggest waiting a minute).

## 9. 2-minute demo script
- 0:00–0:15 — "Point at anything, ask in plain words." Show the viewfinder, tap capture on the fan.
- 0:15–0:50 — Live (or demo) ask: "Why is it humming but not spinning?" Spoken answer plays; three safe checks appear.
- 0:50–1:20 — Second object: the plant — "Is this overwatered?" — then the Telugu menu, translated in one line.
- 1:20–1:45 — History: reopen the fan ask, show the safety banner and the "AI guess — verify" note.
- 1:45–2:00 — Close: "One photo, one question, one spoken answer — no app install, no typing." Show Settings key field for 3 seconds.
- Backup: the three demo objects run with no key and no network to Google, so the demo survives a dead connection.

## 10. Biggest risk + fallback
Live camera, bad light, or a Gemini 429 on stage. Fallback: the three seeded demo objects with cached answers, labelled as demo, plus a pre-recorded backup video. Never fake a live call.

## 11. Honest limits (shown in README + in-app About)
- Needs a Gemini API key + internet for live answers; nothing runs on-device.
- Speech recognition is Chrome/Android-dependent and needs internet; typing always works.
- Identification is approximate; answers can be wrong — verify before acting, especially on anything electrical, gas or medical.
- Free-tier Gemini is rate-limited; 429s are shown, not hidden.

## 12. Tech verification (29 Nov 2026)
- Model: `gemini-3.8-flash` — Google AI for Developers models page lists it as the stable Flash model. `gemini-3.6-flash` and `gemini-3.5-flash-lite` are also listed as stable; offered as options. `gemini-2.5-flash` is deprecated and routes to `gemini-3.5-flash-lite` from 1 Dec 2026, so it was removed from the picker and the model list.
- SDK: `@google/genai` latest stable 3.6.1 (published 18 Nov 2026, npm). **Not used in the shipped app:** the app calls the REST endpoint directly with `fetch`, so there is no build step and the page runs from `file://` or GitHub Pages. The SDK version is recorded here for the Next.js/Vercel variant.
- Stack decision: plain HTML/CSS/JS single page (no framework, no build) — the plan's Next.js route handler exists only to hide a key; here the user pastes their own key in Settings, so a server adds nothing and would block a static Pages deploy. All logic is client-side and testable with Node.

## 13. Launch checklist / v2 ideas
- Checklist: tests pass, 1280px + 390px screenshots read clean with zero overflow, README + LICENSE, demo objects verified, key flow tested, safety banner tested on a sparking-socket photo description.
- V2: accounts + cloud history sync, follow-up questions in the same thread, on-device small model for offline "what is this?" labels, shareable ask links, multi-photo compare, Pro tier with usage dashboard.
