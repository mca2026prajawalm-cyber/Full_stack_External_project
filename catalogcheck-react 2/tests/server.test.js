import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { request as httpRequest } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createAppServer, MAX_BODY_BYTES } from '../server.js';

let server;
let baseUrl;
let staticRoot;
let databasePath;

const fixtureHtml = '<!doctype html><html><div id="root"></div><script type="module" src="/assets/index-test.js"></script></html>';
const fixtureScript = 'console.log("React build fixture");';

before(async () => {
  // These fixtures make HTTP tests independent of an npm run build step.
  staticRoot = await mkdtemp(join(tmpdir(), 'catalogcheck-http-'));
  await mkdir(join(staticRoot, 'assets'));
  await Promise.all([
    writeFile(join(staticRoot, 'index.html'), fixtureHtml),
    writeFile(join(staticRoot, 'assets/index-test.js'), fixtureScript),
    writeFile(join(staticRoot, 'assets/index-test.css'), 'body { color: #14372d; }'),
    writeFile(join(staticRoot, 'favicon.svg'), '<svg xmlns="http://www.w3.org/2000/svg"/>'),
    writeFile(join(staticRoot, 'assets/index-test.js.map'), '{"sources":["private.js"]}'),
  ]);
  databasePath = join(staticRoot, 'test.sqlite');
  server = createAppServer({ staticRoot, databasePath });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  if (staticRoot) await rm(staticRoot, { recursive: true, force: true });
});

async function fixture(name) {
  return readFile(new URL(`../samples/${name}`, import.meta.url), 'utf8');
}

function validate(body, contentType = 'text/plain; charset=utf-8') {
  return fetch(`${baseUrl}/api/validate`, {
    method: 'POST',
    headers: { 'Content-Type': contentType },
    body,
  });
}

test('health endpoint confirms that the backend is running', async () => {
  const response = await fetch(`${baseUrl}/api/health`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: 'ok', service: 'catalogcheck' });
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
});

test('valid sample returns four valid products over HTTP', async () => {
  const response = await validate(await fixture('valid.json'));
  const report = await response.json();
  assert.equal(response.status, 200);
  assert.equal(report.status, 'valid');
  assert.deepEqual(report.summary, { total: 4, valid: 4, invalid: 0, issues: 0 });
  assert.equal(report.validProducts.length, 4);
});

test('the faulty sample reports exactly five field problems', async () => {
  const response = await validate(await fixture('five-violations.json'), 'application/json');
  const report = await response.json();
  assert.equal(response.status, 200);
  assert.equal(report.status, 'invalid');
  assert.deepEqual(report.summary, { total: 3, valid: 1, invalid: 2, issues: 5 });
  assert.equal(report.validProducts.length, 1);
});

test('invalid JSON returns 400 and the original parser message', async () => {
  const text = await fixture('syntax-error.json');
  let parserMessage;
  try {
    JSON.parse(text);
  } catch (error) {
    parserMessage = error.message;
  }
  const response = await validate(text);
  const report = await response.json();
  assert.equal(response.status, 400);
  assert.equal(report.status, 'syntax-error');
  assert.equal(report.error.name, 'SyntaxError');
  assert.equal(report.error.message, parserMessage);
  assert.deepEqual(report.rows, []);
  assert.deepEqual(report.validProducts, []);
});

test('a JSON object is a structure error, and empty input remains a syntax error', async () => {
  const structureResponse = await validate('{}');
  assert.equal(structureResponse.status, 400);
  const structureReport = await structureResponse.json();
  assert.equal(structureReport.status, 'structure-error');
  assert.equal(structureReport.error.name, 'ValidationError');

  const emptyResponse = await validate('');
  assert.equal(emptyResponse.status, 400);
  assert.equal((await emptyResponse.json()).status, 'syntax-error');
});

test('the body limit accepts exactly 1 MiB and rejects a larger upload', async () => {
  const atLimit = `[${' '.repeat(MAX_BODY_BYTES - 2)}]`;
  assert.equal(Buffer.byteLength(atLimit), MAX_BODY_BYTES);
  const accepted = await validate(atLimit);
  assert.equal(accepted.status, 200);
  assert.equal((await accepted.json()).status, 'valid');

  const tooLarge = await validate(`${atLimit} `);
  assert.equal(tooLarge.status, 413);
  assert.equal((await tooLarge.json()).error.code, 'PAYLOAD_TOO_LARGE');
});

test('the size limit also applies to chunked uploads without Content-Length', async () => {
  const result = await new Promise((resolve, reject) => {
    const request = httpRequest(`${baseUrl}/api/validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
    }, (response) => {
      let body = '';
      response.setEncoding('utf8');
      response.on('data', (chunk) => { body += chunk; });
      response.on('end', () => resolve({ status: response.statusCode, body }));
      response.on('error', reject);
    });
    request.on('error', reject);
    request.write('[');
    request.write(' '.repeat(MAX_BODY_BYTES));
    request.end(']');
  });
  assert.equal(result.status, 413);
  assert.equal(JSON.parse(result.body).error.code, 'PAYLOAD_TOO_LARGE');
});

test('unsupported content types are rejected clearly', async () => {
  const response = await validate('[]', 'text/html');
  assert.equal(response.status, 415);
  assert.equal((await response.json()).error.code, 'UNSUPPORTED_MEDIA_TYPE');
});

test('wrong HTTP methods return 405 with an Allow header', async () => {
  const response = await fetch(`${baseUrl}/api/validate`);
  assert.equal(response.status, 405);
  assert.equal(response.headers.get('allow'), 'POST');
  await response.json();

  const healthResponse = await fetch(`${baseUrl}/api/health`, { method: 'POST' });
  assert.equal(healthResponse.status, 405);
  assert.equal(healthResponse.headers.get('allow'), 'GET, HEAD');
  await healthResponse.json();
});

test('only allowlisted public assets and samples can be downloaded', async () => {
  const response = await fetch(`${baseUrl}/samples/valid.json`);
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /^application\/json/);
  assert.deepEqual(await response.json(), JSON.parse(await fixture('valid.json')));

  for (const path of ['/server.js', '/src/validator.js', '/README.md', '/tests/server.test.js', '/../../server.js', '/%2e%2e%2fserver.js', '/assets/../../server.js', '/assets/%2e%2e%2fserver.js', '/assets/nested/index-test.js', '/assets/index-test.js.map', '/assets/missing.js']) {
    const privateResponse = await fetch(`${baseUrl}${path}`);
    assert.equal(privateResponse.status, 404, path);
    assert.equal((await privateResponse.json()).error.code, 'NOT_FOUND');
  }
});

test('HEAD returns headers without a response body', async () => {
  const response = await fetch(`${baseUrl}/samples/valid.json`, { method: 'HEAD' });
  assert.equal(response.status, 200);
  assert.ok(Number(response.headers.get('content-length')) > 0);
  assert.equal(await response.text(), '');
});

test('the intentionally broken sample is served as unchanged text', async () => {
  const response = await fetch(`${baseUrl}/samples/syntax-error.json`);
  assert.equal(response.status, 200);
  assert.equal(await response.text(), await fixture('syntax-error.json'));
});

test('the server still accepts good catalogues after bad requests', async () => {
  const bad = await validate('not JSON');
  assert.equal(bad.status, 400);
  await bad.json();

  const good = await validate('[]');
  assert.equal(good.status, 200);
  assert.deepEqual((await good.json()).summary, { total: 0, valid: 0, invalid: 0, issues: 0 });
});

test('production serves React HTML and built assets with correct MIME types and strict CSP', async () => {
  const html = await fetch(baseUrl);
  assert.equal(html.status, 200);
  assert.match(html.headers.get('content-type'), /^text\/html/);
  assert.equal(await html.text(), fixtureHtml);
  assert.match(html.headers.get('content-security-policy'), /script-src 'self'/);
  assert.doesNotMatch(html.headers.get('content-security-policy'), /unsafe-inline|ws:/);

  const script = await fetch(`${baseUrl}/assets/index-test.js?v=1`);
  assert.equal(script.status, 200);
  assert.match(script.headers.get('content-type'), /^text\/javascript/);
  assert.equal(await script.text(), fixtureScript);

  const style = await fetch(`${baseUrl}/assets/index-test.css`);
  assert.equal(style.status, 200);
  assert.match(style.headers.get('content-type'), /^text\/css/);
  await style.text();

  const favicon = await fetch(`${baseUrl}/favicon.svg`);
  assert.equal(favicon.status, 200);
  assert.equal(favicon.headers.get('content-type'), 'image/svg+xml');
  await favicon.text();
});

test('built assets support HEAD and reject upload methods', async () => {
  const head = await fetch(`${baseUrl}/assets/index-test.js`, { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(Number(head.headers.get('content-length')), Buffer.byteLength(fixtureScript));
  assert.equal(await head.text(), '');

  const post = await fetch(`${baseUrl}/`, { method: 'POST', body: 'not a catalogue endpoint' });
  assert.equal(post.status, 405);
  assert.equal(post.headers.get('allow'), 'GET, HEAD');
  await post.json();
});

test('the body limit counts UTF-8 bytes rather than JavaScript characters', async () => {
  const body = JSON.stringify([{ sku: 'UNICODE', name: 'é'.repeat(MAX_BODY_BYTES / 2), price: 1, stock: 0, category: 'pottery' }]);
  assert.ok(body.length < MAX_BODY_BYTES);
  assert.ok(Buffer.byteLength(body) > MAX_BODY_BYTES);
  const response = await validate(body);
  assert.equal(response.status, 413);
  assert.equal((await response.json()).error.code, 'PAYLOAD_TOO_LARGE');
});

test('missing production build gives an actionable error while the API remains usable', async () => {
  const unbuiltServer = createAppServer({ staticRoot: join(staticRoot, 'not-built'), databasePath: join(staticRoot, 'unbuilt.sqlite') });
  await new Promise((resolveListen) => unbuiltServer.listen(0, '127.0.0.1', resolveListen));
  const url = `http://127.0.0.1:${unbuiltServer.address().port}`;
  try {
    const html = await fetch(url);
    assert.equal(html.status, 503);
    const error = (await html.json()).error;
    assert.equal(error.code, 'FRONTEND_NOT_BUILT');
    assert.match(error.message, /npm run build/);
    const health = await fetch(`${url}/api/health`);
    assert.equal(health.status, 200);
    await health.json();
  } finally {
    await new Promise((resolveClose) => unbuiltServer.close(resolveClose));
  }
});

test('development middleware handles React raw imports while API and sample downloads keep their routes', async () => {
  let frontendRequests = 0;
  const devServer = createAppServer({
    devMiddleware: (_request, response) => {
      frontendRequests += 1;
      response.setHeader('Content-Type', 'text/html; charset=utf-8');
      response.end('<div id="root">development frontend</div>');
    },
  });
  await new Promise((resolveListen) => devServer.listen(0, '127.0.0.1', resolveListen));
  const url = `http://127.0.0.1:${devServer.address().port}`;
  try {
    const frontend = await fetch(url);
    assert.equal(frontend.status, 200);
    assert.match(frontend.headers.get('content-security-policy'), /unsafe-inline/);
    assert.match(frontend.headers.get('content-security-policy'), /connect-src 'self' ws: wss:/);
    assert.match(await frontend.text(), /development frontend/);

    const validated = await fetch(`${url}/api/validate`, {
      method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: '[]',
    });
    assert.equal(validated.status, 200);
    assert.equal((await validated.json()).status, 'valid');

    const sample = await fetch(`${url}/samples/syntax-error.json`);
    assert.equal(await sample.text(), await fixture('syntax-error.json'));

    // A sample imported through ?raw must reach Vite's module transformer.
    // Returning application/json here makes the entire React page fail to load.
    const rawImport = await fetch(`${url}/samples/syntax-error.json?import&raw`);
    assert.match(rawImport.headers.get('content-type'), /^text\/html/);
    assert.match(await rawImport.text(), /development frontend/);

    const missingApi = await fetch(`${url}/api/missing`);
    assert.equal(missingApi.status, 404);
    assert.equal((await missingApi.json()).error.code, 'NOT_FOUND');
    assert.equal(frontendRequests, 2);
  } finally {
    await new Promise((resolveClose) => devServer.close(resolveClose));
  }
});

test('development middleware fallthrough returns a JSON 404', async () => {
  const devServer = createAppServer({ databasePath: join(staticRoot, 'fallthrough.sqlite'), devMiddleware: (_request, _response, next) => next() });
  await new Promise((resolveListen) => devServer.listen(0, '127.0.0.1', resolveListen));
  try {
    const response = await fetch(`http://127.0.0.1:${devServer.address().port}/unknown`);
    assert.equal(response.status, 404);
    assert.equal((await response.json()).error.code, 'NOT_FOUND');
  } finally {
    await new Promise((resolveClose) => devServer.close(resolveClose));
  }
});

test('validation runs are saved to SQLite and can be listed and retrieved', async () => {
  const catalogue = await fixture('valid.json');
  const validationResponse = await validate(catalogue);
  const report = await validationResponse.json();
  assert.equal(validationResponse.status, 200);
  assert.ok(Number.isInteger(report.historyId));

  const historyResponse = await fetch(`${baseUrl}/api/history`);
  assert.equal(historyResponse.status, 200);
  const history = await historyResponse.json();
  assert.ok(history.runs.some((run) => run.id === report.historyId));

  const detailResponse = await fetch(`${baseUrl}/api/history/${report.historyId}`);
  assert.equal(detailResponse.status, 200);
  const detail = await detailResponse.json();
  assert.equal(detail.catalogue, catalogue);
  assert.equal(detail.report.status, 'valid');
  assert.equal(detail.total, 4);
});

test('unknown validation history records return 404', async () => {
  const response = await fetch(`${baseUrl}/api/history/999999`);
  assert.equal(response.status, 404);
  assert.equal((await response.json()).error.code, 'HISTORY_NOT_FOUND');
});
