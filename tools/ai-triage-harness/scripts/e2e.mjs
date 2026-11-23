import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { analyzeDamage } from '../analysis.js';

const args = process.argv.slice(2);
if (args.length === 0) {
  console.error('Usage: node scripts/e2e.mjs <photo1> [photo2 ...]');
  process.exit(1);
}

const MIME_TYPES = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif'
};

const photos = args.map((filePath) => ({
  filePath,
  fileName: path.basename(filePath),
  mimeType: MIME_TYPES[path.extname(filePath).toLowerCase()] || 'image/jpeg',
  sizeBytes: fs.statSync(filePath).size
}));

const result = await analyzeDamage({
  photos,
  reportedCategory: process.env.TEST_CATEGORY || null
});

console.log(JSON.stringify(result, null, 2));
