import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const outDir = path.join(repoRoot, 'public', 'wasm');

function run(cmd, args) {
  console.log(`> ${cmd} ${args.join(' ')}`);
  execFileSync(cmd, args, { cwd: repoRoot, stdio: 'inherit' });
}

// 1. 编译纯 Rust pal-save-wasm -> wasm32-unknown-unknown release 产物
run('cargo', [
  'build',
  '-p',
  'pal-save-wasm',
  '--target',
  'wasm32-unknown-unknown',
  '--release',
]);

const targetDir = process.env.CARGO_TARGET_DIR
  ? path.resolve(process.env.CARGO_TARGET_DIR)
  : path.join(repoRoot, 'target');
const wasmPath = path.join(
  targetDir,
  'wasm32-unknown-unknown',
  'release',
  'pal_save_wasm.wasm'
);

if (!fs.existsSync(wasmPath)) {
  console.error(`未找到编译产物: ${wasmPath}`);
  process.exit(1);
}

fs.mkdirSync(outDir, { recursive: true });

// 2. 用 wasm-bindgen 生成浏览器 ES Module 胶水与 .wasm 文件到 public/wasm/
run('wasm-bindgen', [
  '--target',
  'web',
  '--no-typescript',
  '--out-dir',
  outDir,
  wasmPath,
]);

const bgWasm = path.join(outDir, 'pal_save_wasm_bg.wasm');
const jsGlue = path.join(outDir, 'pal_save_wasm.js');
const wasmSizeKb = (fs.statSync(bgWasm).size / 1024).toFixed(1);
const jsSizeKb = (fs.statSync(jsGlue).size / 1024).toFixed(1);
console.log(`WASM 构建完成: public/wasm/pal_save_wasm_bg.wasm (${wasmSizeKb} KB), pal_save_wasm.js (${jsSizeKb} KB)`);
