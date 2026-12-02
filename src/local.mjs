import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { readFile, mkdir, readdir, stat } from 'node:fs/promises';
import { dirname, extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { DatabaseSync } from 'node:sqlite';
import { readGitHubTrends } from '../scripts/github-trends.mjs';
import { readVideoGuides } from '../scripts/video-guides.mjs';
import worker from './worker.mjs';
import { refresh } from './refresh.mjs';
import { refreshTips } from './tips.mjs';

const projectPath = fileURLToPath(new URL('../', import.meta.url));
const assetPath = resolve(projectPath, 'public');
const contentTypes = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.webp': 'image/webp', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.ico': 'image/x-icon',
  '.mp4': 'video/mp4',
  '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json',
};

export async function localDatabase(path = ':memory:') {
  if (path !== ':memory:') await mkdir(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 2500;');
  const migrationPath = resolve(projectPath, 'migrations');
  for (const migration of (await readdir(migrationPath)).filter(file => file.endsWith('.sql')).sort()) {
    db.exec(await readFile(resolve(migrationPath, migration), 'utf8'));
  }

  function prepare(sql) {
    const statement = db.prepare(sql);
    return {
      bind(...args) {
        const execute = () => ({ meta: { changes: statement.run(...args).changes } });
        return {
          async first() { return statement.get(...args) ?? null; },
          async all() { return { results: statement.all(...args) }; },
          run: async () => execute(),
          runInBatch: execute,
        };
      },
    };
  }

  return {
    prepare,
    async batch(statements) {
      db.exec('BEGIN IMMEDIATE');
      try {
        const results = statements.map(statement => statement.runInBatch());
        db.exec('COMMIT');
        return results;
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    },
    close: () => db.close(),
  };
}

const publicEditions = new Map([
  ['/data/github-trends.json', readGitHubTrends],
  ['/data/video-guides.json', readVideoGuides],
]);

async function videoAsset(request, path) {
  const file = await stat(path);
  if (!file.isFile()) return new Response('Not found', { status: 404 });
  const headers = { 'Content-Type': contentTypes['.mp4'], 'Accept-Ranges': 'bytes' };
  const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('Range') || '');
  if (request.method === 'GET' && range && (range[1] || range[2])) {
    const start = range[1] ? Number(range[1]) : Math.max(0, file.size - Number(range[2]));
    const end = range[1] && range[2] ? Math.min(file.size - 1, Number(range[2])) : file.size - 1;
    if (start > end || !file.size) {
      return new Response(null, { status: 416, headers: { ...headers, 'Content-Range': `bytes */${file.size}` } });
    }
    return new Response(Readable.toWeb(createReadStream(path, { start, end })), {
      status: 206,
      headers: { ...headers, 'Content-Length': String(end - start + 1), 'Content-Range': `bytes ${start}-${end}/${file.size}` },
    });
  }
  const body = request.method === 'HEAD' ? null : Readable.toWeb(createReadStream(path));
  return new Response(body, { headers: { ...headers, 'Content-Length': String(file.size) } });
}

const assets = {
  async fetch(request) {
    if (!['GET', 'HEAD'].includes(request.method)) return new Response('Method not allowed', { status: 405 });
    let pathname;
    try { pathname = decodeURIComponent(new URL(request.url).pathname); } catch { return new Response('Invalid path', { status: 400 }); }
    const readEdition = publicEditions.get(pathname);
    if (readEdition) {
      const body = request.method === 'HEAD' ? null : JSON.stringify(await readEdition());
      return new Response(body, {
        headers: { 'Content-Type': contentTypes['.json'], 'Cache-Control': 'no-cache' },
      });
    }
    const path = resolve(assetPath, `.${pathname === '/' ? '/index.html' : pathname}`);
    if (!path.startsWith(`${assetPath}${sep}`) || !contentTypes[extname(path)]) return new Response('Not found', { status: 404 });
    try {
      if (extname(path) === '.mp4') return await videoAsset(request, path);
      const file = await readFile(path);
      return new Response(request.method === 'HEAD' ? null : file, {
        headers: { 'Content-Type': contentTypes[extname(path)], 'Content-Length': String(file.byteLength) },
      });
    } catch (error) {
      if (['ENOENT', 'EISDIR', 'ENOTDIR'].includes(error.code)) return new Response('Not found', { status: 404 });
      throw error;
    }
  },
};

function localAI(config) {
  const { CLOUDFLARE_ACCOUNT_ID: account, CLOUDFLARE_API_TOKEN: token } = config;
  if (!account || !token) return undefined;
  if (!/^[a-f0-9]{32}$/i.test(account)) throw new Error('CLOUDFLARE_ACCOUNT_ID musí být platné ID účtu.');
  return {
    async run(model, payload) {
      if (!/^@cf\/[a-z0-9-]+\/[a-z0-9.\-]+$/i.test(model)) throw new Error('Neplatné označení modelu.');
      const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/ai/run/${model}`, {
        method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        redirect: 'error', body: JSON.stringify(payload), signal: AbortSignal.timeout(27_000),
      });
      if (!response.ok) throw new Error(`Workers AI – HTTP ${response.status}`);
      const envelope = await response.json();
      if (!envelope.success) throw new Error('Workers AI odmítlo požadavek.');
      return envelope.result;
    },
  };
}

export async function createLocalEnv(config = process.env) {
  const AI = localAI(config);
  const DB = await localDatabase(config.LOCAL_DB === ':memory:' ? ':memory:' : resolve(projectPath, config.LOCAL_DB || '.data/pulse.sqlite'));
  let privacy = config.APP_PRIVACY_KEY || config.APP_ADMIN_TOKEN;
  if (!privacy) {
    await DB.prepare('CREATE TABLE IF NOT EXISTS local_settings (name TEXT PRIMARY KEY, value TEXT NOT NULL)').bind().run();
    await DB.prepare("INSERT OR IGNORE INTO local_settings (name,value) VALUES ('privacy',?)").bind(crypto.randomUUID()).run();
    privacy = (await DB.prepare("SELECT value FROM local_settings WHERE name='privacy'").bind().first()).value;
  }
  return {
    ...config, AI, DB, ASSETS: assets, LOCAL_MANUAL_REFRESH: 'true', SCHEDULE_ENABLED: 'false', APP_PRIVACY_KEY: privacy,
  };
}

async function main() {
  const env = await createLocalEnv();
  const tipsOnly = process.argv.includes('--refresh-tips');
  if (tipsOnly || process.argv.includes('--refresh')) {
    try {
      const stats = tipsOnly ? await refreshTips(env) : await refresh(env, { reason: 'cli' });
      if (!tipsOnly && env.TIP_REFRESH_ENABLED !== 'false') stats.tips = await refreshTips(env);
      console.log(JSON.stringify(stats, null, 2));
      process.exitCode = stats.status === 'error' ? 1 : 0;
    } finally { env.DB.close(); }
    return;
  }

  const port = Number(process.env.PORT ?? 8787);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT musí být celé číslo od 1 do 65535.');
  const origin = `http://127.0.0.1:${port}`;
  const server = createServer(async (req, res) => {
    const host = req.headers.host;
    if (host !== `localhost:${port}` && host !== `127.0.0.1:${port}`) {
      res.writeHead(400).end('Invalid host');
      return;
    }
    try {
      const url = new URL(req.url, `http://${host}`);
      if (url.host !== host) {
        res.writeHead(400).end('Invalid request URL');
        return;
      }
      const init = { method: req.method, headers: req.headers };
      if (!['HEAD', 'GET'].includes(req.method)) {
        init.body = Readable.toWeb(req);
        init.duplex = 'half';
      }
      const request = new Request(url, init);
      const response = await worker.fetch(request, env, {
        waitUntil: promise => promise.catch(error => console.error('Background refresh failed', error?.name)),
      });
      res.writeHead(response.status, Object.fromEntries(response.headers));
      if (response.body) await pipeline(Readable.fromWeb(response.body), res);
      else res.end();
    } catch (error) {
      if (!res.headersSent) res.writeHead(500).end('Internal server error');
      else res.destroy(error);
    }
  });
  server.listen(port, '127.0.0.1', () => console.log(`O klik míň běží na ${origin}`));
}

if (resolve(process.argv[1] || '.') === fileURLToPath(import.meta.url)) await main();
