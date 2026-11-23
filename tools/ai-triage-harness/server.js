import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import multer from 'multer';
import { analyzeDamage, PRIMARY_MODEL, FALLBACK_MODEL } from './analysis.js';
import { DAMAGE_CATEGORIES, MAX_PHOTOS } from './prompt.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const uploadDir = path.join(__dirname, 'uploads');
const PORT = Number(process.env.PORT) || 3000;
const MAX_FILE_BYTES = 100 * 1024 * 1024;

fs.mkdirSync(uploadDir, { recursive: true });

const app = express();
app.use(express.static(path.join(__dirname, 'public')));

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).slice(0, 10).toLowerCase();
    cb(null, `${Date.now()}-${Math.random().toString(36).slice(2, 10)}${ext}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: MAX_FILE_BYTES, files: MAX_PHOTOS },
  fileFilter: (req, file, cb) => {
    if (!file.mimetype.startsWith('image/')) {
      const err = new Error('Only image files are supported. Upload 1-5 photos.');
      err.status = 415;
      return cb(err);
    }
    cb(null, true);
  }
});

function cleanup(files) {
  for (const file of files || []) {
    fs.promises.unlink(file.path).catch(() => {});
  }
}

app.post('/api/analyze', upload.array('media', MAX_PHOTOS), async (req, res, next) => {
  try {
    const files = Array.isArray(req.files) ? req.files : [];
    if (files.length === 0) {
      const err = new Error(
        `No photos were uploaded. Send 1-${MAX_PHOTOS} image files in the "media" field.`
      );
      err.status = 400;
      throw err;
    }

    const rawCategory =
      typeof req.body?.kategori === 'string' ? req.body.kategori.trim().toLowerCase() : '';

    if (rawCategory && !DAMAGE_CATEGORIES.includes(rawCategory)) {
      const err = new Error(`Invalid "kategori". Use one of: ${DAMAGE_CATEGORIES.join(', ')}.`);
      err.status = 400;
      throw err;
    }

    const result = await analyzeDamage({
      photos: files.map((file) => ({
        filePath: file.path,
        fileName: file.originalname,
        mimeType: file.mimetype,
        sizeBytes: file.size
      })),
      reportedCategory: rawCategory || null
    });

    if (result.privacy_check === 'rejected') {
      res.status(422).json({
        error: result.privacy_rejection_reason,
        code: 'PRIVACY_REJECTED',
        flagged_photo_indices: result.flagged_photo_indices,
        privacy_rejection_reason: result.privacy_rejection_reason
      });
      return;
    }

    if (result.ai_status === 'fallback_manual') {
      console.warn(`[analyze] fallback_manual: ${result.meta?.error || 'AI unavailable'}`);
    }

    res.json(result);
  } catch (err) {
    next(err);
  } finally {
    cleanup(req.files);
  }
});

app.use((err, req, res, next) => {
  const tooLarge = err.code === 'LIMIT_FILE_SIZE';
  const tooMany =
    err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE';
  const status = Number(err.status) || (tooLarge ? 413 : tooMany ? 400 : 500);
  const message = tooLarge
    ? `File is too large. The limit is ${MAX_FILE_BYTES / (1024 * 1024)} MB per photo.`
    : tooMany
      ? `Too many photos or an unexpected field. Send 1-${MAX_PHOTOS} images in the "media" field.`
      : err.message || 'Something went wrong.';

  cleanup(req.files);
  console.error(`[analyze] ${status}: ${message}`);
  res.status(status).json({ error: message });
});

app.listen(PORT, () => {
  console.log(`SCOPE AI triage running at http://localhost:${PORT}`);
  console.log(`Primary model: ${PRIMARY_MODEL} · Fallback model: ${FALLBACK_MODEL}`);
  if (!process.env.GEMINI_API_KEY) {
    console.warn('GEMINI_API_KEY is not set — analysis requests will fail until you add it to .env');
  }
});
