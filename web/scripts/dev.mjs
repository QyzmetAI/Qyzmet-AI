#!/usr/bin/env node
import { spawn } from 'node:child_process';
import net from 'node:net';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const projectRoot = join(__dirname, '..');
const nodeModulesBin = join(projectRoot, 'node_modules', '.bin');
const isWindows = process.platform === 'win32';
const nextBin = join(nodeModulesBin, isWindows ? 'next.cmd' : 'next');

const parsePort = (value) => {
  const parsed = Number.parseInt(String(value), 10);
  if (Number.isFinite(parsed) && parsed > 0 && parsed <= 65535) {
    return parsed;
  }
  return 3001;
};

const isPortFree = (port) =>
  new Promise((resolve) => {
    const server = net.createServer();
    server.on('error', () => {
      server.close(() => resolve(false));
    });
    server.listen({ port, host: '127.0.0.1' }, () => {
      server.close(() => resolve(true));
    });
  });

const findAvailablePort = async (preferred) => {
  const maxAttempts = 20;
  for (let offset = 0; offset < maxAttempts; offset += 1) {
    const candidate = preferred + offset;
    // eslint-disable-next-line no-await-in-loop
    if (await isPortFree(candidate)) {
      return candidate;
    }
  }
  throw new Error(`Cannot find free port starting from ${preferred}`);
};

const resolveApiBaseUrl = async () => {
  if (process.env.NEXT_PUBLIC_API_BASE_URL) {
    return;
  }

  const directPort = process.env.API_PORT ?? process.env.NEXT_PUBLIC_API_PORT;
  const apiHostEnv = process.env.API_HOST ?? process.env.NEXT_PUBLIC_API_HOST ?? '127.0.0.1';
  if (directPort && Number.isFinite(Number(directPort))) {
    const base = `http://${apiHostEnv}:${directPort}`;
    process.env.NEXT_PUBLIC_API_BASE_URL = base;
    process.env.NEXT_PUBLIC_API_INTERNAL_URL = base;
    return;
  }

  const runtimePath = join(projectRoot, '..', '.devstack', 'runtime.json');

  try {
    const raw = await readFile(runtimePath, 'utf8');
    const parsed = JSON.parse(raw);
    const apiHost = parsed?.api?.host ?? '127.0.0.1';
    const apiPort = parsed?.api?.port;

    if (apiPort && Number.isFinite(Number(apiPort))) {
      const base = `http://${apiHost}:${apiPort}`;
      process.env.NEXT_PUBLIC_API_BASE_URL = base;
      process.env.NEXT_PUBLIC_API_INTERNAL_URL = base;
    }
  } catch (error) {
    // нет файла — оставляем стандартные значения
    if (process.env.DEBUG) {
      console.warn('Не удалось прочитать .devstack/runtime.json:', error);
    }
  }
};

const main = async () => {
  await resolveApiBaseUrl();

  const preferred = parsePort(process.env.PORT ?? '3001');
  const portNumber = await findAvailablePort(preferred);
  const port = String(portNumber);

  if (portNumber !== preferred) {
    console.warn(`⚠️  Port ${preferred} is busy, starting Next.js on ${port}`);
  }

  const env = { ...process.env, PORT: port };

  const child = spawn(nextBin, ['dev', '-p', port], {
    cwd: projectRoot,
    env,
    stdio: 'inherit',
    shell: false,
  });

  child.on('exit', (code, signal) => {
    if (signal) {
      process.kill(process.pid, signal);
      return;
    }
    process.exit(code ?? 0);
  });
};

main().catch((error) => {
  console.error('Failed to start Next.js dev server:', error);
  process.exit(1);
});
