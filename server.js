import { createServer } from 'node:http';
import { access, readFile } from 'node:fs/promises';
import { dirname, extname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { validateCatalog } from './src/validator.js';
import { getValidationRun, listValidationRuns, openCatalogueDatabase, saveValidationRun } from './src/database.js';

const PROJECT_ROOT = dirname(fileURLToPath(import.meta.url));
export const MAX_BODY_BYTES = 1024 * 1024; // 1 MiB, measured as UTF-8 bytes.

// The samples are deliberately served as text without parsing them here.
// One of them contains the syntax error that the learner needs to demonstrate.
const SAMPLE_FILES = new Map([
  ['/samples/valid.json', 'valid.json'],
  ['/samples/syntax-error.json', 'syntax-error.json'],
  ['/samples/five-violations.json', 'five-violations.json'],
]);

const MIME_TYPES = new Map([
  ['.html', 'text/html; charset=utf-8'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.css', 'text/css; charset=utf-8'],
  ['.svg', 'image/svg+xml'],
  ['.json', 'application/json; charset=utf-8'],
  ['.png', 'image/png'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.webp', 'image/webp'],
  ['.gif', 'image/gif'],
  ['.ico', 'image/x-icon'],
  ['.woff', 'font/woff'],
  ['.woff2', 'font/woff2'],
]);

function securityHeaders(development = false) {
  return {
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Content-Security-Policy': [
      "default-src 'self'",
      // Vite's React refresh preamble and injected styles are development-only.
      development ? "script-src 'self' 'unsafe-inline'" : "script-src 'self'",
      development ? "style-src 'self' 'unsafe-inline'" : "style-src 'self'",
      "img-src 'self' data:",
      development ? "connect-src 'self' ws: wss:" : "connect-src 'self'",
      "object-src 'none'",
      "base-uri 'none'",
      "frame-ancestors 'none'",
      "form-action 'self'",
    ].join('; '),
  };
}

// Request errors concern the HTTP request, rather than product business rules.
class RequestError extends Error {
  constructor(statusCode, code, message) {
    super(message);
    this.name = 'RequestError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

function sendJson(request, response, statusCode, value, extraHeaders = {}) {
  const body = JSON.stringify(value);
  response.writeHead(statusCode, {
    ...securityHeaders(),
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  response.end(request.method === 'HEAD' ? undefined : body);
}

function methodNotAllowed(request, response, allowedMethods) {
  sendJson(request, response, 405, {
    error: {
      name: 'RequestError',
      code: 'METHOD_NOT_ALLOWED',
      message: `Use ${allowedMethods.join(' or ')} for this URL.`,
    },
  }, { Allow: allowedMethods.join(', ') });
  request.resume();
}

/** Read raw text so JSON.parse()'s exact error remains available to the report. */
function readRequestText(request) {
  return new Promise((resolveText, reject) => {
    let byteCount = 0;
    let tooLarge = false;
    const chunks = [];

    request.on('data', (chunk) => {
      if (tooLarge) return; // Drain a rejected upload without retaining it.
      byteCount += chunk.length;
      if (byteCount > MAX_BODY_BYTES) {
        tooLarge = true;
        chunks.length = 0;
        reject(new RequestError(413, 'PAYLOAD_TOO_LARGE', 'The catalogue must be 1 MiB or smaller.'));
        return;
      }
      chunks.push(chunk);
    });

    request.on('end', () => {
      if (!tooLarge) resolveText(Buffer.concat(chunks, byteCount).toString('utf8'));
    });
    request.on('error', reject);
    request.on('aborted', () => {
      reject(new RequestError(400, 'UPLOAD_INTERRUPTED', 'The catalogue upload was interrupted.'));
    });
  });
}

async function serveFile(request, response, path, { missingBuild = false } = {}) {
  if (!['GET', 'HEAD'].includes(request.method)) {
    methodNotAllowed(request, response, ['GET', 'HEAD']);
    return;
  }

  let bytes;
  try {
    bytes = await readFile(path);
  } catch (error) {
    if (error.code !== 'ENOENT' && error.code !== 'ENOTDIR') throw error;
    if (missingBuild) {
      throw new RequestError(503, 'FRONTEND_NOT_BUILT',
        'The React frontend has not been built. Run npm run build, then npm start. For development, use npm run dev.');
    }
    throw new RequestError(404, 'NOT_FOUND', 'This URL does not exist.');
  }

  response.writeHead(200, {
    ...securityHeaders(),
    'Content-Type': MIME_TYPES.get(extname(path)) ?? 'application/octet-stream',
    'Content-Length': bytes.length,
    'Cache-Control': 'no-store',
  });
  response.end(request.method === 'HEAD' ? undefined : bytes);
}

/**
 * Create a server without listening. Tests can supply a temporary built frontend.
 * Only the CLI's --dev mode supplies Vite middleware; production has no Vite
 * dependency at runtime and cannot expose the source tree through static routes.
 */
export function createAppServer({
  staticRoot = resolve(PROJECT_ROOT, 'dist'),
  devMiddleware = null,
  databasePath = resolve(PROJECT_ROOT, 'data', 'catalogcheck.sqlite'),
} = {}) {
  const database = openCatalogueDatabase(databasePath);
  const server = createServer({ requestTimeout: 30_000 }, async (request, response) => {
    try {
      const requestUrl = new URL(request.url, 'http://localhost');
      const pathname = requestUrl.pathname;

      if (pathname === '/api/health') {
        if (!['GET', 'HEAD'].includes(request.method)) {
          methodNotAllowed(request, response, ['GET', 'HEAD']);
          return;
        }
        sendJson(request, response, 200, { status: 'ok', service: 'catalogcheck' });
        return;
      }

      if (pathname === '/api/history') {
        if (!['GET', 'HEAD'].includes(request.method)) {
          methodNotAllowed(request, response, ['GET', 'HEAD']);
          return;
        }
        sendJson(request, response, 200, { runs: listValidationRuns(database) });
        return;
      }

      const historyMatch = pathname.match(/^\/api\/history\/(\d+)$/);
      if (historyMatch) {
        if (!['GET', 'HEAD'].includes(request.method)) {
          methodNotAllowed(request, response, ['GET', 'HEAD']);
          return;
        }
        const run = getValidationRun(database, Number(historyMatch[1]));
        if (!run) throw new RequestError(404, 'HISTORY_NOT_FOUND', 'That validation record does not exist.');
        sendJson(request, response, 200, run);
        return;
      }

      if (pathname === '/api/validate') {
        if (request.method !== 'POST') {
          methodNotAllowed(request, response, ['POST']);
          return;
        }

        const mediaType = (request.headers['content-type'] ?? '').split(';')[0].trim().toLowerCase();
        if (!['text/plain', 'application/json'].includes(mediaType)) {
          throw new RequestError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Send catalogue text as text/plain or application/json.');
        }
        if (Number(request.headers['content-length']) > MAX_BODY_BYTES) {
          throw new RequestError(413, 'PAYLOAD_TOO_LARGE', 'The catalogue must be 1 MiB or smaller.');
        }

        const catalogueText = await readRequestText(request);
        const report = validateCatalog(catalogueText);
        const historyId = saveValidationRun(database, catalogueText, report);
        report.historyId = historyId;
        const statusCode = ['syntax-error', 'structure-error'].includes(report.status) ? 400 : 200;
        sendJson(request, response, statusCode, report);
        return;
      }

      // Unknown API URLs must remain JSON 404 responses, even with Vite's SPA
      // fallback enabled. An HTML document is never an API validation report.
      if (pathname === '/api' || pathname.startsWith('/api/')) {
        throw new RequestError(404, 'NOT_FOUND', 'This URL does not exist.');
      }

      const sample = SAMPLE_FILES.get(pathname);
      // In development, imports such as samples/valid.json?raw are JavaScript
      // modules generated by Vite. Serving the raw JSON here would give those
      // imports the wrong MIME type and prevent React from mounting.
      const isDevModule = devMiddleware
        && ['raw', 'url', 'import'].some((key) => requestUrl.searchParams.has(key));
      if (sample && !isDevModule) {
        await serveFile(request, response, resolve(PROJECT_ROOT, 'samples', sample));
        return;
      }

      if (devMiddleware) {
        if (!['GET', 'HEAD'].includes(request.method)) {
          methodNotAllowed(request, response, ['GET', 'HEAD']);
          return;
        }
        for (const [header, value] of Object.entries(securityHeaders(true))) response.setHeader(header, value);
        await new Promise((resolveMiddleware, reject) => {
          response.once('finish', resolveMiddleware);
          response.once('close', resolveMiddleware);
          devMiddleware(request, response, (error) => {
            if (error) reject(error);
            else reject(new RequestError(404, 'NOT_FOUND', 'This URL does not exist.'));
          });
        });
        return;
      }

      if (pathname === '/' || pathname === '/index.html') {
        await serveFile(request, response, resolve(staticRoot, 'index.html'), { missingBuild: true });
        return;
      }
      if (pathname === '/favicon.svg') {
        await serveFile(request, response, resolve(staticRoot, 'favicon.svg'));
        return;
      }

      // Vite emits flat, hashed files in dist/assets. This allowlist rejects
      // encoded separators, dot directories, source maps and arbitrary files.
      if (/^\/assets\/[A-Za-z0-9][A-Za-z0-9_.-]*\.(?:js|css|svg|png|jpe?g|webp|gif|ico|woff2?)$/.test(pathname)) {
        await serveFile(request, response, resolve(staticRoot, `.${pathname}`));
        return;
      }

      throw new RequestError(404, 'NOT_FOUND', 'This URL does not exist.');
    } catch (error) {
      request.resume();
      if (response.destroyed || response.headersSent) return;

      if (error instanceof RequestError) {
        sendJson(request, response, error.statusCode, {
          error: { name: error.name, code: error.code, message: error.message },
        });
      } else {
        // Unexpected implementation errors must not expose input or stack traces.
        console.error('Unexpected server error:', error.name);
        sendJson(request, response, 500, {
          error: {
            name: 'ServerError',
            code: 'INTERNAL_ERROR',
            message: 'The catalogue could not be checked. Please try again.',
          },
        });
      }
    }
  });
  server.once('close', () => database.close());
  return server;
}

async function startFromCommandLine() {
  const { values } = parseArgs({
    options: {
      dev: { type: 'boolean', default: false },
      host: { type: 'string' },
      port: { type: 'string' },
      strictPort: { type: 'boolean' }, // We always fail instead of changing ports.
    },
  });
  const portText = values.port ?? process.env.PORT ?? '3000';
  const port = Number(portText);
  const host = values.host ?? process.env.HOST ?? '127.0.0.1';

  if (!/^\d+$/.test(portText) || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be a whole number between 1 and 65535.');
  }
  if (!values.dev) {
    try {
      await access(resolve(PROJECT_ROOT, 'dist/index.html'));
    } catch {
      throw new Error('The React frontend has not been built. Run npm run build first, or use npm run dev.');
    }
  }

  let vite;
  const server = createAppServer({
    devMiddleware: values.dev ? (...args) => vite.middlewares(...args) : null,
  });

  if (values.dev) {
    const { createServer: createViteServer } = await import('vite');
    vite = await createViteServer({
      root: PROJECT_ROOT,
      appType: 'spa',
      server: { middlewareMode: true, hmr: { server }, host },
    });
  }

  const close = async () => {
    await vite?.close();
    server.closeAllConnections();
    await new Promise((resolveClose) => server.close(resolveClose));
  };

  try {
    await new Promise((resolveListen, reject) => {
      server.once('error', reject);
      server.listen(port, host, resolveListen);
    });
  } catch (error) {
    await close();
    if (error.code === 'EADDRINUSE') {
      throw new Error(`Port ${port} is already in use. Stop the other server or choose another PORT.`);
    }
    throw error;
  }

  let stopping = false;
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.on(signal, async () => {
      if (stopping) return;
      stopping = true;
      await close();
      process.exitCode = 0;
    });
  }

  const displayHost = host === '127.0.0.1' ? 'localhost' : host;
  console.log(`CATALOGCHECK React is running at http://${displayHost}:${port}`);
  console.log(values.dev ? 'Development mode: React Fast Refresh is enabled.' : 'Serving the production React build.');
  console.log('Press Ctrl+C to stop the server.');
}

// Importing this file from tests never starts a server or imports Vite.
const isMainModule = process.argv[1]
  && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;

if (isMainModule) {
  startFromCommandLine().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
