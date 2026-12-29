import { cp, mkdir, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const srcDir = path.join(rootDir, 'node_modules', '@mediapipe', 'tasks-vision', 'wasm');
const destDir = path.join(rootDir, 'public', 'mediapipe', 'wasm');

await mkdir(destDir, { recursive: true });
const entries = await readdir(srcDir);
for (const entry of entries) {
  await cp(path.join(srcDir, entry), path.join(destDir, entry), { force: true });
}
console.log(`Copied ${entries.length} MediaPipe WASM files to public/mediapipe/wasm/`);
