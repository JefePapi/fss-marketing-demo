import assert from 'node:assert/strict';
import { RateLimiter } from './worker.js';

export const repo = 'https://api.github.com/repos/JefePapi/fss-demo-feedback';
export const releaseTag = `${repo}/releases/tags/feedback-screenshots`;
export const releaseAssets = `${repo}/releases/42/assets?per_page=1&page=1000`;
export const checkUrl = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
export const uploadUrl = number => `https://uploads.github.com/repos/JefePapi/fss-demo-feedback/releases/42/assets?name=issue-${number}.jpg`;
export const privateLink = number => `https://github.com/JefePapi/fss-demo-feedback/releases/download/feedback-screenshots/issue-${number}.jpg`;

export function stubLimiter(env, hit = async () => true) {
  const objects = new Map();
  const stores = new Map();
  return {
    idFromName: name => name,
    get(name) {
      if (!name.startsWith('submission:')) return { hit: (...args) => hit(name, ...args) };
      if (!objects.has(name)) {
        if (!stores.has(name)) stores.set(name, new Map());
        const data = stores.get(name);
        const storage = {
          async get(key) { return structuredClone(data.get(key)); },
          async put(key, value) { data.set(key, structuredClone(value)); },
          async delete(key) { data.delete(key); },
        };
        objects.set(name, new RateLimiter({ storage }, env));
      }
      return objects.get(name);
    },
    restart() { objects.clear(); },
    receipt(id) { return structuredClone(stores.get(`submission:${id}`)?.get('receipt')); },
  };
}

export function githubStub(firstNumber = 7, respond) {
  const issues = new Map();
  const issueUrl = `${repo}/issues`;
  const fallback = async (url, options) => {
    options.signal?.throwIfAborted();
    if (url === issueUrl && options.method === 'POST') {
      const number = firstNumber + issues.size;
      const issue = { number, body: JSON.parse(options.body).body };
      issues.set(number, issue);
      return Response.json(issue, { status: 201 });
    }
    if (url.startsWith(`${issueUrl}?`) && !options.method) {
      const params = new URL(url).searchParams;
      assert.equal(params.get('state'), 'all');
      assert.equal(params.get('sort'), 'created');
      assert.equal(params.get('direction'), 'asc');
      assert.ok(Number.isFinite(Date.parse(params.get('since'))));
      const perPage = Number(params.get('per_page'));
      const offset = (Number(params.get('page')) - 1) * perPage;
      return Response.json([...issues.values()].slice(offset, offset + perPage));
    }
    if (url === repo && !options.method) return Response.json({ private: true, visibility: 'private' });
    if (url === releaseTag && !options.method)
      return Response.json({ id: 42, tag_name: 'feedback-screenshots', draft: false, immutable: false });
    if (url === releaseAssets && !options.method) return Response.json([]);
    const number = Number(url.match(/(\d+)(?:\.jpg)?$/)?.[1]);
    if (issues.has(number) && url === uploadUrl(number) && options.method === 'POST') return Response.json({
      id: 123, name: `issue-${number}.jpg`, state: 'uploaded', content_type: 'image/jpeg',
      size: options.body.byteLength, browser_download_url: privateLink(number),
    }, { status: 201 });
    if (issues.has(number) && url === `${issueUrl}/${number}` && options.method === 'PATCH') {
      const issue = { number, body: JSON.parse(options.body).body };
      issues.set(number, issue);
      return Response.json(issue);
    }
    assert.fail(`Unexpected GitHub request: ${options.method || 'GET'} ${url}`);
  };
  const github = async (url, options = {}) => {
    options.signal?.throwIfAborted();
    return (await respond?.(url, options, fallback)) ?? fallback(url, options);
  };
  return Object.assign(github, { issues });
}

// Enforce the API shape used by the submission DO, independently of whether
// the simulated Workers runtime lets the request reach GitHub.
export function strictGithubStub(token, { workersRules = false } = {}) {
  const calls = [];
  const rejectedRedirects = [];
  const github = githubStub(7, (url, options) => {
    assert.equal(options.signal instanceof AbortSignal, true);
    const method = options.method ?? 'GET';
    const upload = url === uploadUrl(7);
    assert.deepEqual(options.headers, {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'fss-demo-feedback-relay',
      'Content-Type': upload ? 'image/jpeg' : 'application/json',
    });
    if (method === 'GET') assert.equal(options.body, undefined);
    if (upload) assert.ok(options.body instanceof Uint8Array);
    const create = url === `${repo}/issues` && method === 'POST';
    const patch = url === `${repo}/issues/7` && method === 'PATCH';
    const payload = (create || patch) ? JSON.parse(options.body) : undefined;
    calls.push({ url, method, payload });
    if (payload) {
      assert.deepEqual(Object.keys(payload).sort(), create ? ['body', 'labels', 'title'] : ['body']);
      if (typeof payload.body !== 'string' || payload.body.length > 65_536 ||
          (create && (typeof payload.title !== 'string' || !payload.title.trim() ||
            !Array.isArray(payload.labels) || !payload.labels.every(label => typeof label === 'string')))) {
        return Response.json({ message: 'Validation Failed' }, { status: 422 });
      }
    }
  });
  return Object.assign(async (url, options) => {
    if (workersRules && options.redirect === 'error') {
      rejectedRedirects.push(options.redirect);
      throw new TypeError('Invalid redirect value');
    }
    return github(url, options);
  }, { calls, rejectedRedirects });
}
