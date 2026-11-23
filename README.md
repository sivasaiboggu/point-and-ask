# Point-and-Ask

Point your phone at anything, ask in plain words, and hear a short spoken answer with safe next steps. No app install, no typing required.

## How it works

1. **Point** — start the camera and take one still photo, or upload a photo.
2. **Ask** — type a question, or ask by voice (Chrome/Android).
3. **Hear** — Gemini looks at the photo and answers in short spoken sentences, with 3–5 safe checks. The answer is read out loud; you can replay it, copy it, or save it to History.

## Try it with no key

Open `index.html` (or the GitHub Pages site) and tap any of the three **demo objects** — ceiling fan, potted plant, Telugu menu. Each has a saved sample answer, labelled **DEMO — sample answer**. The whole flow works with no API key and no network to Google.

## Live answers (needs a free key)

1. Get a free key at [Google AI Studio](https://aistudio.google.com/apikey).
2. Open **Settings**, paste the key, pick a model, save.
3. Take or upload a photo, ask, and the app calls Gemini directly from your browser.

- Default model: `gemini-2.5-flash` (verified 23 Nov 2026 on Google's AI for Developers models page). `gemini-2.5-flash-lite` and `gemini-3.8-flash` are offered as options.
- Your key is stored in `localStorage` only. It is sent to Google's Gemini API and nowhere else.
- One still frame per ask, resized to max 1024px JPEG, so each ask costs one small request.
- If Gemini rate-limits you (429), the app says so plainly and keeps your photo and question — it never invents an answer.

## Languages

English, Hindi, Telugu. The answer language, the spoken voice and the prompt all follow the choice in Settings.

## Safety

- Every answer carries **"AI guess — verify before acting."**
- If the photo or question involves mains electricity, gas, sparking, smoking, a burning smell or a damaged battery, the answer is **stop** — no repair steps, just "Stop. Do not touch it. Call a qualified technician." A client-side check enforces this even if the model does not.
- Identification is approximate. Answers can be wrong.

## History

Every ask is saved on the device only (`localStorage`): photo thumbnail, question, answer, safety level, time. Search it, reopen an old ask, delete one, or clear all. Photos never leave the device except in the single Gemini request you trigger.

## Run it

No build step, no server needed. Open `index.html` in a browser, or serve the folder:

```bash
python3 -m http.server 8000
# then open http://localhost:8000
```

Camera access needs a secure context (localhost or HTTPS). Upload-a-photo works everywhere, including `file://`.

## Tests

```bash
npm test
```

16 checks, 0 failures. They cover the Gemini payload and response parsing, the safety detector, error messages, settings validation, image sizing, Markdown export, and the demo data.

## Screenshots

In `screenshots/`: `desktop-1280.png` (1280px, zero horizontal overflow), `mobile-390.png` (390px, zero horizontal overflow), `desktop-demo-fan.png` and `mobile-demo-fan.png` (the fan demo answer on desktop and mobile).

## Design

Deep teal `#0F766E` + IBM Plex Sans, on warm off-white paper. The signature is the viewfinder — four teal corner marks repeated on the capture screen, the photo preview and the answer card. References: Mobbin (camera flows), Linear (quiet, one-accent cards), Raycast (plain command-style ask field). No gradients, no glows, no cliché copy.

## Stack

Plain HTML/CSS/JS, no framework, no build step. The original plan called for Next.js, but a server adds nothing here: the user pastes their own key in Settings, so the app calls the Gemini REST endpoint directly with `fetch`. That keeps it deployable as a static GitHub Pages site. Verified versions (23 Nov 2026): model `gemini-2.5-flash`; official JS SDK `@google/genai` 3.6.1 (not bundled — the app uses the REST endpoint, the SDK version is recorded in `PLAN.md` for a future Next.js variant).

## Honest limits

- Live answers need a Gemini API key and internet. Nothing runs on-device.
- Speech recognition is Chrome/Android-dependent and needs internet; typing always works.
- Free-tier Gemini is rate-limited; 429 errors are shown, not hidden.
- The three demo photos are simple drawn illustrations, labelled as samples — they stand in for real photos so the demo runs anywhere.
- Speech synthesis voices depend on the device; the Telugu/Hindi voice quality varies by device.

## License

MIT — see `LICENSE`.
