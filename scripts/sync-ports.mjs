#!/usr/bin/env node
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mkdir, writeFile } from 'node:fs/promises';

const __dirname = dirname(fileURLToPath(import.meta.url));
const projectRoot = join(__dirname, '..');

const runtimeDir = join(projectRoot, '.devstack');
const runtimeFile = join(runtimeDir, 'runtime.json');

const apiPort = process.env.API_PORT || process.env.NEXT_PUBLIC_API_PORT || '3000';
const apiHost = process.env.API_HOST || process.env.NEXT_PUBLIC_API_HOST || '127.0.0.1';

const webPort = process.env.PORT || process.env.WEB_PORT || '3001';
const webHost = process.env.WEB_HOST || '127.0.0.1';

const runtime = {
  api: {
    host: apiHost,
    desiredPort: Number(apiPort),
    port: Number(apiPort),
    updatedAt: new Date().toISOString(),
  },
  web: {
    host: webHost,
    desiredPort: Number(webPort),
    port: Number(webPort),
    updatedAt: new Date().toISOString(),
  },
};

const dotenvLines = [
  `API_HOST=${apiHost}`,
  `API_PORT=${apiPort}`,
  `WEB_HOST=${webHost}`,
  `WEB_PORT=${webPort}`,
  `NEXT_PUBLIC_API_HOST=${apiHost}`,
  `NEXT_PUBLIC_API_PORT=${apiPort}`,
  `NEXT_PUBLIC_API_BASE_URL=http://${apiHost}:${apiPort}`,
  `NEXT_PUBLIC_API_INTERNAL_URL=http://${apiHost}:${apiPort}`,
];

await mkdir(runtimeDir, { recursive: true });
await writeFile(runtimeFile, JSON.stringify(runtime, null, 2), 'utf8');
await writeFile(join(projectRoot, 'web', '.env.local'), `${dotenvLines.join('\n')}\n`, 'utf8');

console.log('Updated .devstack/runtime.json and web/.env.local');
