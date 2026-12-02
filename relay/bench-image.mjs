import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import './register.mjs';

const { checkUrl, githubStub, stubLimiter } = await import('./test-support.mjs');
const { default: worker } = await import('./worker.js');

// Time the same worker.fetch boundary as the earlier local benchmark.
// The Node harness also includes the fake upstream and the in-process DO.
const [path, decoder = 'fallback', mode = 'warm'] = process.argv.slice(2);
assert.ok(path, 'Usage: node relay/bench-image.mjs JPEG [fallback|native|native-proxy] [legacy|warm|cold]');
assert.ok(['fallback', 'native', 'native-proxy'].includes(decoder));
assert.ok(['legacy', 'warm', 'cold', 'first'].includes(mode));
if (decoder === 'native-proxy') {
  // Timing proxy for native decoding. Use only a known-valid fixture here.
  Uint8Array.fromBase64 = encoded => Buffer.from(encoded, 'base64');
} else if (decoder === 'fallback') {
  delete Uint8Array.fromBase64;
} else {
  assert.equal(typeof Uint8Array.fromBase64, 'function', 'Enable native decoding with node --js-base-64');
}

const jpeg = readFileSync(path);
assert.ok(jpeg.length >= 2 && jpeg.length <= 262144, 'Supply a JPEG within the relay byte cap');
const cap = Buffer.concat([jpeg.subarray(0, -2),
  Buffer.alloc(262144 - jpeg.length, 0xff), jpeg.subarray(-2)]);

async function sample(jpeg, index) {
  const github = githubStub();
  globalThis.fetch = async (url, options) => url === checkUrl
    ? Response.json({ success: true, hostname: 'jefepapi.github.io' }) : github(url, options);
  const env = { GITHUB_TOKEN: 'sample-issue-key', TURNSTILE_SECRET: 'sample-check-key' };
  env.LIMITER = stubLimiter(env);
  const request = new Request('https://sample.workers.dev/feedback', {
    method: 'POST',
    headers: {
      Origin: 'https://jefepapi.github.io', 'Content-Type': 'application/json; screenshot=jpeg',
      'CF-Connecting-IP': `192.0.2.${index + 1}`,
    },
    body: JSON.stringify({ type: 'feedback', message: 'Sample check',
      turnstileToken: 'sample-check', id: 'a'.repeat(32), screenshot: jpeg.toString('base64') }),
  });
  const start = process.cpuUsage();
  const result = await worker.fetch(request, env);
  const { user, system } = process.cpuUsage(start);
  assert.equal(result.status, 201);
  assert.equal((await result.json()).screenshot, 'attached');
  return (user + system) / 1000;
}

function stats(samples) {
  const sorted = samples.slice().sort((a, b) => a - b);
  const nth = p => sorted[Math.ceil(sorted.length * p) - 1];
  const median = (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.floor(sorted.length / 2)]) / 2;
  return { count: sorted.length, medianMs: median, p95Ms: nth(0.95),
    p99Ms: nth(0.99), maxMs: sorted.at(-1) };
}

if (mode === 'first') {
  console.log(await sample(cap, 0));
} else if (mode === 'cold') {
  const samples = [];
  for (let i = 0; i < 50; i++) {
    const child = spawnSync(process.execPath, ['--disable-warning=MODULE_TYPELESS_PACKAGE_JSON',
      ...(decoder === 'native' ? ['--js-base-64'] : []), fileURLToPath(import.meta.url), path, decoder, 'first'], { encoding: 'utf8' });
    assert.equal(child.status, 0, child.stderr || child.error?.message);
    samples.push(Number(child.stdout));
  }
  console.log(JSON.stringify({ decoder, bytes: cap.length, cold: stats(samples) }));
} else {
  const count = mode === 'legacy' ? 40 : 310;
  for (const [index, file] of [jpeg, cap].entries()) {
    const samples = [];
    for (let i = 0; i < count; i++) samples.push(await sample(file, index * count + i));
    console.log(JSON.stringify({ decoder, bytes: file.length, firstMs: samples[0],
      mode, warm: stats(samples.slice(10)) }));
  }
}
