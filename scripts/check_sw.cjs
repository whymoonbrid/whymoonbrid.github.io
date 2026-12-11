// Run against generated SW: SITE_OUTPUT=public node --test scripts/check_sw.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');

const origin = 'https://whymoonbrid.github.io';
const output = process.env.SITE_OUTPUT || 'public';
const script = fs.readFileSync(path.join(output, 'sw.js'), 'utf8');
const urlOf = (request) => new URL(typeof request === 'string' ? request : request.url, origin).href;
const response = (text, status = 200, redirected = false) => {
  const value = new Response(text, { status });
  if (redirected) Object.defineProperty(value, 'redirected', { value: true });
  return value;
};

function worker() {
  const listeners = new Map();
  const stores = new Map();
  const requests = [];
  let skipped = false;
  let claimed = false;
  let fetcher = () => { throw new Error('offline'); };
  const caches = {
    async open(name) {
      if (!stores.has(name)) stores.set(name, new Map());
      const data = stores.get(name);
      return {
        async addAll(paths) {
          for (const asset of paths) {
            assert.equal(new URL(asset, origin).origin, origin, 'precache stays same-origin');
            const pathname = decodeURIComponent(new URL(asset, origin).pathname);
            const file = path.join(output, pathname, pathname.endsWith('/') ? 'index.html' : '');
            assert.ok(fs.statSync(file).isFile(), 'precache entry must be built: ' + asset);
            data.set(urlOf(asset), response(asset));
          }
        },
        async put(req, res) { data.set(urlOf(req), res.clone()); },
        async match(req) { return data.get(urlOf(req))?.clone(); },
        async keys() { return [...data.keys()]; },
        async delete(req) { return data.delete(urlOf(req)); },
      };
    },
    async match(req) {
      for (const data of stores.values()) {
        if (data.has(urlOf(req))) return data.get(urlOf(req)).clone();
      }
    },
    async keys() { return [...stores.keys()]; },
    async delete(name) { return stores.delete(name); },
  };

  vm.runInNewContext(script, {
    caches, URL, Response, console,
    self: {
      location: { origin },
      addEventListener(type, listener) { listeners.set(type, listener); },
      async skipWaiting() { skipped = true; },
      clients: { async claim() { claimed = true; } },
    },
    async fetch(req) {
      requests.push(urlOf(req));
      return fetcher(req);
    },
  }, { filename: 'sw.js' });

  async function lifecycle(type) {
    let pending;
    listeners.get(type)({ waitUntil(promise) { pending = promise; } });
    assert.ok(pending, type + ' must extend event lifetime');
    await pending;
  }

  return {
    caches, requests,
    get skipped() { return skipped; },
    get claimed() { return claimed; },
    network(fn) { fetcher = fn; },
    install: () => lifecycle('install'),
    activate: () => lifecycle('activate'),
    async request(url, { mode = 'navigate', method = 'GET', headers } = {}) {
      let pending;
      const wait = [];
      listeners.get('fetch')({
        request: { url: urlOf(url), mode, method, headers: new Headers(headers) },
        respondWith(promise) { pending = promise; },
        waitUntil(promise) { wait.push(promise); },
      });
      const result = await pending;
      await Promise.all(wait);
      return result;
    },
  };
}

async function body(result) {
  assert.ok(result, 'expected the service worker to respond');
  return result.text();
}

test('precache ships real files; activation removes old site cache only', async () => {
  const sw = worker();
  await sw.caches.open('whymoonbrid-v11');
  await sw.caches.open('unrelated-app-v1');
  await sw.install();
  assert.equal(sw.skipped, true);
  assert.equal(await body(await sw.caches.match('/offline/')), '/offline/');
  await sw.activate();
  assert.equal(sw.claimed, true);
  assert.ok((await sw.caches.keys()).includes('unrelated-app-v1'));
  assert.ok(!(await sw.caches.keys()).includes('whymoonbrid-v11'));
  assert.equal(await body(await sw.caches.match('/offline/')), '/offline/');
});

test('navigation prefers network, caches only complete 200 and falls back when offline', async () => {
  const sw = worker();
  await sw.install();
  const article = '/posts/visited/';
  sw.network(() => response('visited v1'));
  assert.equal(await body(await sw.request(article)), 'visited v1');
  sw.network(() => response('visited v2'));
  assert.equal(await body(await sw.request(article)), 'visited v2');
  for (const [status, redirected] of [[404, false], [503, false], [206, false], [200, true]]) {
    sw.network(() => response('must not be cached', status, redirected));
    assert.equal((await sw.request(article)).status, status);
  }
  sw.network(() => { throw new Error('offline'); });
  assert.equal(await body(await sw.request(article)), 'visited v2');
  assert.equal(await body(await sw.request('/posts/never-visited/')), '/offline/');
});

test('fingerprinted bundles are cache-first; stable resources stay fresh', async () => {
  const sw = worker();
  await sw.install();
  const hashed = ['/assets/site.' + 'a'.repeat(64) + '.css',
    '/js/site/footer.min.' + 'b'.repeat(96) + '.js'];
  const stable = '/index.json';
  sw.network(() => response('v1'));
  for (const bundle of hashed) assert.equal(await body(await sw.request(bundle, { mode: 'same-origin' })), 'v1');
  assert.equal(await body(await sw.request(stable, { mode: 'same-origin' })), 'v1');
  sw.network(() => response('v2'));
  for (const bundle of hashed) assert.equal(await body(await sw.request(bundle, { mode: 'same-origin' })), 'v1');
  assert.equal(await body(await sw.request(stable, { mode: 'same-origin' })), 'v2');
  for (const bundle of hashed) assert.equal(sw.requests.filter((url) => url === urlOf(bundle)).length, 1);
  sw.network(() => { throw new Error('offline'); });
  assert.equal(await body(await sw.request(stable, { mode: 'same-origin' })), 'v2');
});

test('external, non-GET, ranged, music and document requests bypass caches', async () => {
  const sw = worker();
  for (const [url, options] of [
    ['https://example.org/style.css', {}],
    ['/index.json', { method: 'POST' }],
    ['/icon-512.png', { headers: { range: 'bytes=0-10' } }],
    ['/music/江河日上.mp3', {}],
    ['/docs/article.pdf', {}],
  ]) {
    assert.equal(await sw.request(url, options), undefined);
  }
  assert.deepEqual(sw.requests, []);
});
