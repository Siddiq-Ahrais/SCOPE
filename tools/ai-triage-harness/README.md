# SCOPE — AI Damage Triage

This repository contains the **AI analysis layer** for SCOPE (School Condition Observation and Prioritization Engine). It is a reusable Gemini inference module plus a small web harness to test it.

The AI receives **1–5 photos from one school facility damage report** and returns a preliminary, PRD-aligned triage:

- **Privacy check**: photos with identifiable human faces are rejected.
- **Severity**: `Ringan`, `Sedang`, or `Berat`.
- **Recommended damage level K**: `1`, `3`, or `5`.
- **Recommended safety risk B**: `1`–`5`.
- **Confidence score**: `0.0`–`1.0`.
- **Hazard summary**: visible hazards in Bahasa Indonesia.
- **Damage detections**: up to 8 defects with bounding boxes, center points, per-defect severity, and hazard notes.
- **Field inspection checklist**: 2–3 specific actions for the human verifier.
- **Manual-review flag**: set automatically for low confidence, incomplete output, corrected K, dropped detections, or fallback mode.

The AI is **decision support only**. A field officer must confirm or override every result.

> **Model note.** The proposal references `gemini-2.5-flash`, which is retired for new API keys. This implementation uses `gemini-3.5-flash` as the primary model and `gemini-3.5-flash-lite` as the fallback. `gemini-3.8-flash` timed out after 30 s during verification. The free tier has a low daily request quota (observed: 20 requests/day for the primary model); use a paid key for the demo. The fallback can return `503` under high demand; the module then returns `fallback_manual` instead of failing the report.

![stack](https://img.shields.io/badge/stack-Node.js%20%2B%20Gemini-5b7cff)

## How it works

```
Client (1–5 photos + optional kategori)
   │  POST /api/analyze  (multipart/form-data)
   ▼
Express harness (server.js)
   │  small images → inline base64
   │  large images → Gemini Files API
   ▼
AI module (analysis.js)
   │  prompt + strict JSON schema (prompt.js)
   ▼
Gemini → validated snake_case triage → JSON response
```

- `prompt.js` — privacy/severity/K/B instructions and the JSON response schema
- `analysis.js` — Gemini client, media handling, fallback routing, output validation, manual-review logic (**the integration point for the backend**)
- `server.js` — minimal HTTP harness: multipart upload → AI module
- `public/` — minimal test UI to exercise the AI module
- `uploads/` — temporary files, deleted after each request
- `test/parse.test.js` — unit tests for response validation
- `scripts/e2e.mjs` — direct end-to-end test against the real Gemini API

## Quick start

1. Get an API key: https://aistudio.google.com/apikey
2. Create your env file:

   ```powershell
   Copy-Item .env.example .env
   ```

3. Put your key in `.env`:

   ```
   GEMINI_API_KEY=your-key-here
   ```

4. Install and run:

   ```powershell
   npm install
   npm run dev
   ```

5. Open http://localhost:3000

Upload 1–5 photos, then click **Analyze**. Photo #1 should be the wide shot; photos #2–#5 should show damage details. The reported category is optional context.

## API contract

`POST /api/analyze` — `multipart/form-data`:

| Field      | Required | Description |
| ---------- | -------- | ----------- |
| `media`    | yes      | 1–5 image files. The harness allows up to 100 MB per file; production enforces 300 KB per photo. |
| `kategori` | no       | `atap`, `sanitasi`, or `kelistrikan`. Used as context, not as proof. |

```powershell
curl.exe -s -X POST `
  -F "media=@wide.jpg" `
  -F "media=@detail.jpg" `
  -F "kategori=atap" `
  http://localhost:3000/api/analyze
```

### Success — HTTP 200

```json
{
  "contains_identifiable_person": false,
  "flagged_photo_indices": [],
  "privacy_rejection_reason": "",
  "privacy_check": "ok",
  "severity_label": "Berat",
  "recommended_k": 5,
  "recommended_b": 5,
  "confidence_score": 0.95,
  "hazard_summary": "Atap dan plafon ruang kelas runtuh total hingga bagian atas terbuka langsung ke langit. Balok struktur dan saluran udara menggantung serta runtuh ke dalam ruangan.",
  "damage_detections": [
    {
      "photo_index": 0,
      "label": "Atap Runtuh dan Terbuka",
      "box_2d": [170, 415, 430, 995],
      "point_2d": [300, 705],
      "severity_point": 5,
      "hazard_note": "Struktur atap jebol dan terbuka langsung ke luar, berisiko runtuh susulan."
    }
  ],
  "inspection_checklist": [
    "Pasang barikade dan isolasi area kelas dari akses siswa maupun staf.",
    "Lakukan pemeriksaan teknis struktur oleh ahli bangunan.",
    "Padamkan aliran listrik utama di area yang terdampak."
  ],
  "needs_manual_review": false,
  "ai_status": "ok",
  "meta": {
    "k_corrected": false,
    "dropped_detections": 0,
    "model": "gemini-3.5-flash",
    "primary_model": "gemini-3.5-flash",
    "fallback_model": "gemini-3.5-flash-lite",
    "fallback_used": false,
    "attempts": [],
    "duration_ms": 10168,
    "photo_count": 2,
    "reported_category": "atap"
  }
}
```

### Privacy rejection — HTTP 422

If any photo contains a clearly recognizable face, the server returns `422` and **does not expose or store the triage result**.

```json
{
  "error": "Foto menampilkan wajah manusia yang dapat diidentifikasi secara jelas.",
  "code": "PRIVACY_REJECTED",
  "flagged_photo_indices": [0],
  "privacy_rejection_reason": "Foto menampilkan wajah manusia yang dapat diidentifikasi secara jelas."
}
```

### AI unavailable — HTTP 200 with `fallback_manual`

Per the PRD zero-failure mode, a total AI failure still returns `200` so the report can be saved and verified manually.

```json
{
  "contains_identifiable_person": false,
  "flagged_photo_indices": [],
  "privacy_rejection_reason": "",
  "privacy_check": "not_run",
  "severity_label": null,
  "recommended_k": null,
  "recommended_b": null,
  "confidence_score": 0,
  "hazard_summary": "Analisis AI tidak tersedia. Laporan perlu ditinjau manual oleh petugas lapangan.",
  "damage_detections": [],
  "inspection_checklist": [],
  "needs_manual_review": true,
  "ai_status": "fallback_manual",
  "meta": {
    "model": null,
    "primary_model": "gemini-3.5-flash",
    "fallback_model": "gemini-3.5-flash-lite",
    "fallback_used": true,
    "attempts": [
      { "model": "gemini-3.5-flash", "status": 429, "error": "quota exceeded" },
      { "model": "gemini-3.5-flash-lite", "status": 503, "error": "high demand" }
    ],
    "duration_ms": 6616,
    "photo_count": 5,
    "reported_category": "atap",
    "privacy_check": "not_run",
    "error": "..."
  }
}
```

### Field reference

| Field | Type | Notes |
| ----- | ---- | ----- |
| `contains_identifiable_person` | boolean | True if any input photo has a clearly recognizable, non-obscured face. |
| `flagged_photo_indices` | integer[] | Zero-based indices of photos with identifiable faces. |
| `privacy_rejection_reason` | string | Short Bahasa Indonesia explanation when rejected; empty otherwise. |
| `privacy_check` | string | Extra convenience field: `ok`, `rejected`, or `not_run`. Not in the PRD DB schema. |
| `severity_label` | string | `Ringan`, `Sedang`, or `Berat`. |
| `recommended_k` | integer | `1`, `3`, or `5`. Derived deterministically from severity; contradictions are corrected and flagged. |
| `recommended_b` | integer | `1`–`5`. Model-assigned safety risk. |
| `confidence_score` | number | `0.0`–`1.0`. Below `CONFIDENCE_THRESHOLD` triggers manual review. |
| `hazard_summary` | string | 1–2 sentences in Bahasa Indonesia about visible hazards. |
| `damage_detections` | array | Up to 8 defects. See detection fields below. |
| `inspection_checklist` | string[] | 2–3 field actions in Bahasa Indonesia. |
| `needs_manual_review` | boolean | True when any manual-review trigger applies. |
| `ai_status` | string | `ok` or `fallback_manual`. |
| `meta` | object | Diagnostics: models, fallback, attempts, duration, counts, reported category. |

Detection fields:

| Field | Type | Notes |
| ----- | ---- | ----- |
| `photo_index` | integer | Zero-based index of the photo containing the defect. |
| `label` | string | Short defect name in Bahasa Indonesia. |
| `box_2d` | integer[4] | `[ymin, xmin, ymax, xmax]`, normalized to `0`–`1000`, origin top-left. |
| `point_2d` | integer[2] | `[y, x]`, normalized to `0`–`1000`, origin top-left. |
| `severity_point` | integer | Visible severity at this defect, `1`–`5`. |
| `hazard_note` | string | One short Bahasa Indonesia sentence about the risk. |

### Backend mapping (PRD fields)

| PRD / Supabase field | AI output |
| -------------------- | --------- |
| `ai_detections_json` | `damage_detections` |
| `ai_checklist_json` | `inspection_checklist` |
| `ai_model_used` | `meta.model` |
| `ai_severity` | `severity_label` |
| `ai_recommended_k` | `recommended_k` |
| `ai_recommended_b` | `recommended_b` |
| `ai_confidence` | `confidence_score` |
| `ai_hazard_summary` | `hazard_summary` |
| `ai_needs_manual_review` | `needs_manual_review` |
| `ai_status` | `ai_status` |

On HTTP `422` (`PRIVACY_REJECTED`), do not save any AI fields for that report.

## Manual-review rule

`needs_manual_review` is `true` when any of these apply:

- Privacy was rejected (the server returns `422` instead).
- `severity_label`, `recommended_k`, or `recommended_b` is missing.
- The model's K contradicted the severity-derived K (`meta.k_corrected`).
- Any detection was dropped during validation (`meta.dropped_detections > 0`).
- `confidence_score < CONFIDENCE_THRESHOLD` (default `0.7`).
- `hazard_summary` is empty.
- The checklist has fewer than 2 items.
- `ai_status` is `fallback_manual`.

This implements the PRD's "Perlu Peninjauan Manual" mitigation and the human-in-the-loop requirement.

## Severity, K, and B rubric

Adapted from Permen PUPR No. 22/PRT/M/2018 for visual triage:

| Severity | Visible damage extent | Recommended K | Typical B |
| -------- | --------------------- | ------------- | --------- |
| `Ringan` | ≤ ~30% of visible components; facility still functions | `1` | `1`–`2` |
| `Sedang` | > ~30% – ~45%; partial loss of function or recurring problems | `3` | `2`–`4` |
| `Berat` | > ~45%, major structural/functional compromise, or imminent risk | `5` | `4`–`5` |

- K is **derived from severity** (`Ringan → 1`, `Sedang → 3`, `Berat → 5`). If the model returns a different valid K, the module corrects it and sets `meta.k_corrected`.
- B is model-assigned from `1` (comfort only) to `5` (life-threatening). The prompt asks for the highest credible level supported by visible evidence.
- If no damage is visible, the model returns `Ringan`, K `1`, B `1`, confidence below `0.70`, no detections, and a summary explaining that no clear damage is visible. Manual review is then required.

A photo cannot prove hidden conditions. The model uses only visible evidence, prefers the lower severity when ambiguous, and lowers confidence accordingly.

## Photo composition

- Send **1–5 photos** per report.
- Index `0` is the wide shot (building or school sign).
- Indices `1`–`4` are damage detail shots.
- A single photo is allowed for the harness/demo; it is treated as the wide shot with limited detail.

## Using the AI module directly

```js
import { analyzeDamage } from './analysis.js';

const result = await analyzeDamage({
  photos: [
    {
      filePath: 'uploads/wide.jpg',
      fileName: 'wide.jpg',
      mimeType: 'image/jpeg',
      sizeBytes: 530909
    },
    {
      filePath: 'uploads/detail.jpg',
      fileName: 'detail.jpg',
      mimeType: 'image/jpeg',
      sizeBytes: 175595
    }
  ],
  reportedCategory: 'atap' // optional: atap | sanitasi | kelistrikan
});
```

- The caller owns the temporary files. The module handles inline base64 vs Gemini Files API and cleans up uploaded Files API objects.
- The module throws for invalid input (wrong photo count, non-image, missing fields) and for non-fallback-worthy API errors.
- For fallback-worthy failures (timeouts, 429, 5xx, malformed output), it returns the `fallback_manual` result instead of throwing.
- The harness deletes uploaded files after each request; the AI module itself does not persist anything.

## Configuration

| Env var | Default | Description |
| ------- | ------- | ----------- |
| `GEMINI_API_KEY` | — | Required. Google AI Studio key. |
| `GEMINI_PRIMARY_MODEL` | `gemini-3.5-flash` | Primary vision model. |
| `GEMINI_FALLBACK_MODEL` | `gemini-3.5-flash-lite` | Fallback model. Set empty or equal to primary to disable the second attempt. |
| `GEMINI_TIMEOUT_MS` | `30000` | Primary request timeout. |
| `GEMINI_FALLBACK_TIMEOUT_MS` | `20000` | Fallback request timeout. |
| `CONFIDENCE_THRESHOLD` | `0.7` | Below this, results are flagged for manual review. |
| `ANALYSIS_PROMPT` | built-in prompt | Overrides the instructions; the JSON schema still applies. |
| `PORT` | `3000` | Harness server port. |

`GEMINI_MODEL` is still accepted as a legacy alias for `GEMINI_PRIMARY_MODEL`; prefer the new variables.

## Tests

```powershell
npm test
```

Runs 7 unit tests for `parseModelResponse` (privacy, K correction, detection validation, maximum photo index, checklist, confidence/manual review).

End-to-end against the real API:

```powershell
$env:TEST_CATEGORY = 'atap'
node scripts/e2e.mjs "C:\path\to\wide.jpg" "C:\path\to\detail.jpg"
```

The script prints the full JSON result. It requires a valid `GEMINI_API_KEY` and counts against the API quota. `scripts/e2e.mjs` is intentionally outside `test/` so `node --test` does not try to run it without photos.

## Before production

- **Port to the Next.js app**: move `prompt.js` + `analysis.js` into `src/lib/ai-triage.ts` (PRD target). Keep the snake_case output contract.
- **Enforce PRD limits**: 300 KB hard limit per photo on the server, client compression to ≤200 KB, 4.5 MB Vercel body limit, `maxDuration = 30`, target p95 ≤15 s.
- **Privacy before storage**: run the privacy check before persisting any report or photo. Return `422` and discard rejected uploads.
- **No temp files in serverless**: accept in-memory buffers instead of writing to `uploads/`.
- **Use a paid Gemini key** for the demo. The free tier quota is low, and the fallback model can be temporarily unavailable (`503`).
- **Log for audit**: `ai_model_used`, `ai_status`, `ai_needs_manual_review`, confidence, and the officer's final override.
- **Keep the human-in-the-loop step mandatory**; never let the AI auto-approve or auto-prioritize a report.
- **Add authentication and rate limiting**; the harness API is open to anyone who can reach it.
- **Update the PRD** model defaults from `gemini-3.8-flash` to `gemini-3.5-flash` and document the fallback caveat.
- **Update the proposal** from `gemini-2.5-flash` to a currently available model.
- **Redact people** from report photos before public display.

## Tech

- Node.js 20+, Express 5, multer
- [`@google/genai`](https://www.npmjs.com/package/@google/genai) SDK
- Vanilla HTML/CSS/JS test harness, no build step
