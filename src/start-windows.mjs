import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';

const configuredPort = Number(process.env.PORT ?? 8787);
const ports = process.env.PORT === undefined ? [configuredPort, 8790] : [configuredPort];

async function appIsReady(url) {
  try {
    const response = await fetch(`${url}/api/digest`, {
      redirect: 'error', signal: AbortSignal.timeout(600),
    });
    if (!response.ok) return false;
    const digest = await response.json();
    return Array.isArray(digest?.items) && typeof digest.mode === 'string' && typeof digest.scheduleEnabled === 'boolean';
  } catch {
    return false;
  }
}

function showApp(url) {
  console.log(`O klik míň je připravený na ${url}`);
  const command = join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'cmd.exe');
  const browser = spawn(command, ['/d', '/c', `start "" ${url}`], {
    stdio: 'ignore', windowsHide: true, windowsVerbatimArguments: true,
  });
  browser.on('error', () => console.log(`Otevřete v prohlížeči ${url}`));
  browser.unref();
}

function portInUse(port) {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once('error', (error) => {
      if (error.code === 'EADDRINUSE') resolve(true);
      else reject(error);
    });
    probe.listen(port, '127.0.0.1', () => probe.close((error) => {
      if (error) reject(error);
      else resolve(false);
    }));
  });
}

async function startServer(port, url) {
  console.log('Spouštím O klik míň. Toto okno nechte při používání otevřené.');
  const server = spawn(process.execPath, ['src/local.mjs'], {
    stdio: 'inherit', env: { ...process.env, PORT: String(port) },
  });
  let spawnFailed = false;
  const finished = new Promise(resolve => {
    server.once('exit', code => resolve(code ?? 1));
    server.once('error', () => {
      spawnFailed = true;
      resolve(1);
    });
  });

  const deadline = Date.now() + 12000;
  while (Date.now() < deadline) {
    if (await appIsReady(url)) {
      showApp(url);
      return finished;
    }
    if (spawnFailed || server.exitCode !== null || server.signalCode !== null) break;
    await wait(250);
  }

  console.error(`O klik míň na ${url} neodpověděl. Podrobnost o chybě může být výše v tomto okně.`);
  if (!spawnFailed && server.exitCode === null && server.signalCode === null) server.kill();
  return 1;
}

async function start() {
  if (!Number.isInteger(configuredPort) || configuredPort < 1 || configuredPort > 65535) {
    console.error('Port musí být celé číslo od 1 do 65535. Zkontrolujte hodnotu PORT v .env.local.');
    return 1;
  }
  for (const port of ports) {
    const url = `http://127.0.0.1:${port}`;
    if (await appIsReady(url)) {
      showApp(url);
      return 0;
    }
    if (!await portInUse(port)) return startServer(port, url);
    console.log(`Místní port ${port} je obsazený.`);
  }
  console.error('Pro O klik míň nastavte volný port pomocí hodnoty PORT v .env.local.');
  return 1;
}

process.exitCode = await start();
