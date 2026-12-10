const { spawn } = require('child_process');
const os = require('os');
const path = require('path');

const files = process.argv.slice(2);
const workers = Math.max(1, os.cpus().length);
let next = 0, failed = [];

function runOne(file) {
  return new Promise(resolve => {
    const start = Date.now();
    const child = spawn(process.execPath, [file], { cwd: path.resolve(__dirname, '..') });
    let out = '';
    child.stdout.on('data', d => out += d);
    child.stderr.on('data', d => out += d);
    child.on('close', code => {
      const secs = ((Date.now() - start) / 1000).toFixed(1);
      process.stdout.write(`\n=== ${file} (${secs}s) ${code === 0 ? 'ok' : 'FAILED'}\n${out}`);
      if (code !== 0) failed.push(file);
      resolve();
    });
  });
}

async function worker() {
  while (next < files.length) await runOne(files[next++]);
}

Promise.all(Array.from({ length: workers }, worker)).then(() => {
  if (failed.length) { console.error(`\nFailed: ${failed.join(', ')}`); process.exit(1); }
  console.log(`\nAll ${files.length} test files passed.`);
});
