// Generates small real image fixtures used for manual processor/E2E smoke tests.
// Usage: npm run generate:fixtures [outputDir]
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const here = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(process.argv[2] ?? path.join(here, '..', 'test', 'fixtures'));
const width = 96;
const height = 64;

const raw = Buffer.alloc(width * height * 4);
for (let y = 0; y < height; y += 1) {
  for (let x = 0; x < width; x += 1) {
    const index = (y * width + x) * 4;
    raw[index] = Math.floor((x * 255) / (width - 1));
    raw[index + 1] = Math.floor((y * 255) / (height - 1));
    raw[index + 2] = ((x + y) * 3) % 256;
    raw[index + 3] = x < 12 ? 128 : 255;
  }
}
const input = { raw: { width, height, channels: 4 } };

await mkdir(outDir, { recursive: true });
await sharp(raw, input).png().toFile(path.join(outDir, 'sample.png'));
await sharp(raw, input).flatten({ background: '#ffffff' }).jpeg({ quality: 92 }).toFile(path.join(outDir, 'sample.jpg'));
await sharp(raw, input).flatten({ background: '#ffffff' }).avif({ quality: 80, effort: 2 }).toFile(path.join(outDir, 'sample.avif'));
await sharp(raw, input).avif({ quality: 90, effort: 2, chromaSubsampling: '4:4:4' }).toFile(path.join(outDir, 'sample-alpha.avif'));
await sharp(raw, input).flatten({ background: '#ffffff' }).tiff().toFile(path.join(outDir, 'sample.tiff'));
await sharp(raw, input)
  .flatten({ background: '#ffffff' })
  .jpeg({ quality: 92 })
  .withMetadata({ orientation: 6, density: 72 })
  .toFile(path.join(outDir, 'oriented.jpg'));
await writeFile(path.join(outDir, 'corrupt.png'), Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(200, 0x41)]));

console.log(`Fixtures written to ${outDir}`);
