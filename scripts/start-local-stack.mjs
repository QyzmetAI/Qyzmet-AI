#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createWriteStream, existsSync } from 'node:fs';
import { mkdir, chmod, writeFile, rm, readFile } from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';
import net from 'node:net';
import path from 'node:path';
import process from 'node:process';
import https from 'node:https';

import EmbeddedPostgres from 'embedded-postgres';
import { RedisMemoryServer } from 'redis-memory-server';

const projectRoot = process.cwd();
const runtimeDir = path.join(projectRoot, '.devstack');
const postgresDir = path.join(runtimeDir, 'postgres');
const minioDir = path.join(runtimeDir, 'minio');
const minioDataDir = path.join(minioDir, 'data');
const binDir = path.join(runtimeDir, 'bin');

const MINIO_DOWNLOAD_URL = 'https://dl.min.io/server/minio/release/linux-amd64/minio';
const MINIO_BIN_PATH = path.join(minioDir, 'minio');
const MINIO_ROOT_USER = process.env.MINIO_ROOT_USER || 'admin';
const MINIO_ROOT_PASSWORD = process.env.MINIO_ROOT_PASSWORD || 'admin123456';
const DEFAULT_MINIO_PORT = 9000;
const DEFAULT_MINIO_CONSOLE_PORT = 9001;
let MINIO_SERVER_ADDRESS = process.env.MINIO_SERVER_ADDRESS || `127.0.0.1:${DEFAULT_MINIO_PORT}`;
let MINIO_CONSOLE_ADDRESS = process.env.MINIO_CONSOLE_ADDRESS || `127.0.0.1:${DEFAULT_MINIO_CONSOLE_PORT}`;

const POSTGRES_PORT = Number(process.env.POSTGRES_PORT || 5432);
const POSTGRES_USER = process.env.POSTGRES_USER || 'qyzmet';
const POSTGRES_PASSWORD = process.env.POSTGRES_PASSWORD || 'changeme';
const POSTGRES_DATABASE = process.env.POSTGRES_DB || 'qyzmet';
const REDIS_PORT = Number(process.env.REDIS_PORT || 6379);
const REDIS_HOST = process.env.REDIS_HOST || '127.0.0.1';

const processes = [];
const cleanupCallbacks = [];
const runtimeInfo = {
  minio: {
    host: '127.0.0.1',
    port: DEFAULT_MINIO_PORT,
    consoleHost: '127.0.0.1',
    consolePort: DEFAULT_MINIO_CONSOLE_PORT,
  },
  redis: {
    host: REDIS_HOST,
    port: REDIS_PORT,
  },
};

const isProcessAlive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    if (error && error.code === 'ESRCH') {
      return false;
    }
    throw error;
  }
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const parseAddress = (value, defaultPort) => {
  const trimmed = String(value).trim();
  if (!trimmed) {
    return { host: '127.0.0.1', port: defaultPort };
  }

  const bracketMatch = trimmed.match(/^\[(.+)]:(\d+)$/);
  if (bracketMatch) {
    return { host: bracketMatch[1], port: Number.parseInt(bracketMatch[2], 10) || defaultPort };
  }

  const parts = trimmed.split(':');
  if (parts.length >= 2) {
    const port = Number.parseInt(parts.pop() ?? '', 10);
    return { host: parts.join(':'), port: Number.isFinite(port) ? port : defaultPort };
  }

  return { host: trimmed, port: defaultPort };
};

const isPortFree = (host, port) =>
  new Promise((resolve) => {
    const server = net.createServer();
    server.once('error', (error) => {
      if (error.code === 'EADDRINUSE' || error.code === 'EACCES') {
        resolve(false);
      } else {
        resolve(false);
      }
    });

    server.once('listening', () => {
      server.close(() => resolve(true));
    });

    server.listen({ host, port });
  });

const findAvailablePort = async (host, preferredPort, forbidden = new Set()) => {
  const start = Math.max(1, preferredPort);
  const maxAttempts = 50;

  for (let offset = 0; offset < maxAttempts; offset += 1) {
    const candidate = start + offset;
    if (forbidden.has(candidate)) {
      continue;
    }
    // eslint-disable-next-line no-await-in-loop
    if (await isPortFree(host, candidate)) {
      return candidate;
    }
  }

  throw new Error(`Не удалось найти свободный порт начиная с ${preferredPort}`);
};

function log(section, message) {
  const timestamp = new Date().toISOString();
  console.log(`[${timestamp}] [${section}] ${message}`);
}

async function ensureRuntimeDirs() {
  await mkdir(runtimeDir, { recursive: true });
  await mkdir(binDir, { recursive: true });
  await mkdir(postgresDir, { recursive: true });
  await mkdir(minioDir, { recursive: true });
  await mkdir(minioDataDir, { recursive: true });
}

async function ensureMinioBinary() {
  if (existsSync(MINIO_BIN_PATH)) {
    return;
  }

  log('minio', `Загружаю MinIO из ${MINIO_DOWNLOAD_URL}`);

  await new Promise((resolve, reject) => {
    https.get(MINIO_DOWNLOAD_URL, (response) => {
      if (response.statusCode && response.statusCode >= 400) {
        reject(new Error(`Не удалось скачать MinIO, статус: ${response.statusCode}`));
        response.resume();
        return;
      }

      const fileStream = createWriteStream(MINIO_BIN_PATH);
      pipeline(response, fileStream)
        .then(() => resolve())
        .catch(reject);
    }).on('error', reject);
  });

  await chmod(MINIO_BIN_PATH, 0o755);
  log('minio', 'MinIO бинарник скачан и готов');
}

async function ensureClamdscanStub() {
  const clamdscanPath = path.join(binDir, 'clamdscan');
  if (existsSync(clamdscanPath)) {
    return clamdscanPath;
  }

  const content = `#!/usr/bin/env bash\n\n# Mock clamdscan для локальной разработки без ClamAV\necho "stream: OK"\nexit 0\n`;
  await writeFile(clamdscanPath, content, { encoding: 'utf8', mode: 0o755 });
  log('clamav', `Создан мок-скрипт clamdscan по пути ${clamdscanPath}`);
  return clamdscanPath;
}

async function startPostgres() {
  log('postgres', 'Запускаю embedded PostgreSQL...');
  const pg = new EmbeddedPostgres({
    databaseDir: postgresDir,
    port: POSTGRES_PORT,
    user: POSTGRES_USER,
    password: POSTGRES_PASSWORD,
    persistent: true,
    onLog: (message) => log('postgres', String(message).trim()),
    onError: (message) => log('postgres', String(message).trim()),
  });

  const pgVersionPath = path.join(postgresDir, 'PG_VERSION');
  const postmasterPidPath = path.join(postgresDir, 'postmaster.pid');

  if (existsSync(postmasterPidPath)) {
    try {
      const pidContent = await readFile(postmasterPidPath, { encoding: 'utf8' });
      const pid = Number.parseInt(pidContent.split('\n')[0] ?? '', 10);

      if (Number.isInteger(pid)) {
        if (isProcessAlive(pid)) {
          log('postgres', `Обнаружен запущенный процесс PostgreSQL (PID ${pid}), отправляю SIGTERM`);
          try {
            process.kill(pid, 'SIGTERM');
          } catch (error) {
            log('postgres', `Не удалось отправить SIGTERM процессу ${pid}: ${error}`);
          }

          const deadline = Date.now() + 5000;
          while (Date.now() < deadline && isProcessAlive(pid)) {
            await sleep(200);
          }

          if (isProcessAlive(pid)) {
            log('postgres', `Процесс ${pid} не завершился, отправляю SIGKILL`);
            try {
              process.kill(pid, 'SIGKILL');
            } catch (error) {
              log('postgres', `Не удалось отправить SIGKILL процессу ${pid}: ${error}`);
            }

            const killDeadline = Date.now() + 2000;
            while (Date.now() < killDeadline && isProcessAlive(pid)) {
              await sleep(100);
            }

            if (isProcessAlive(pid)) {
              throw new Error(`Процесс PostgreSQL ${pid} не завершился`);
            }
          }
        }
      }
    } catch (error) {
      log('postgres', `Не удалось обработать postmaster.pid: ${error}`);
    }

    log('postgres', 'Удаляю устаревший postmaster.pid');
    await rm(postmasterPidPath, { force: true }).catch(() => undefined);
  }

  if (!existsSync(pgVersionPath)) {
    await pg.initialise();
  } else {
    log('postgres', 'Данные уже инициализированы, пропускаю initialise()');
  }

  await pg.start();
  await pg.createDatabase(POSTGRES_DATABASE).catch((error) => {
    if (!String(error?.message ?? '').includes('already exists')) {
      throw error;
    }
  });

  cleanupCallbacks.push(async () => {
    log('postgres', 'Останавливаю embedded PostgreSQL...');
    await pg.stop();
  });

  log('postgres', `PostgreSQL слушает на 127.0.0.1:${POSTGRES_PORT} (user=${POSTGRES_USER}, db=${POSTGRES_DATABASE})`);
}

async function startRedis() {
  log('redis', 'Запускаю redis-memory-server...');
  const redisServer = new RedisMemoryServer({
    instance: {
      ip: REDIS_HOST,
      port: REDIS_PORT,
    },
  });

  await redisServer.start();
  cleanupCallbacks.push(async () => {
    log('redis', 'Останавливаю redis-memory-server...');
    await redisServer.stop();
  });

  const host = await redisServer.getHost();
  const port = await redisServer.getPort();
  if (port !== REDIS_PORT) {
    log('redis', `Порт ${REDIS_PORT} занят, используется ${port}`);
  }
  runtimeInfo.redis.host = host;
  runtimeInfo.redis.port = port;
  process.env.REDIS_PORT = String(port);
  process.env.REDIS_URL = `redis://${host}:${port}`;
  log('redis', `Redis слушает на ${host}:${port}`);
}

async function startMinio() {
  await ensureMinioBinary();

  const serverConfig = parseAddress(MINIO_SERVER_ADDRESS, DEFAULT_MINIO_PORT);
  const consoleConfig = parseAddress(MINIO_CONSOLE_ADDRESS, DEFAULT_MINIO_CONSOLE_PORT);

  const serverPort = await findAvailablePort(serverConfig.host, serverConfig.port).catch((error) => {
    throw new Error(`MinIO: не удалось подобрать порт для ${serverConfig.host}:${serverConfig.port}: ${error.message}`);
  });

  if (serverPort !== serverConfig.port) {
    log('minio', `Порт ${serverConfig.port} занят, использую ${serverPort}`);
  }

  const forbiddenPorts = new Set([serverPort]);
  const consolePreferred = consoleConfig.port === serverPort ? consoleConfig.port + 1 : consoleConfig.port;
  const consolePort = await findAvailablePort(consoleConfig.host, consolePreferred, forbiddenPorts).catch((error) => {
    throw new Error(`MinIO: не удалось подобрать порт для консоли ${consoleConfig.host}:${consoleConfig.port}: ${error.message}`);
  });

  if (consolePort !== consolePreferred) {
    log('minio', `Порт консоли ${consoleConfig.port} занят, использую ${consolePort}`);
  }

  runtimeInfo.minio.host = serverConfig.host;
  runtimeInfo.minio.port = serverPort;
  runtimeInfo.minio.consoleHost = consoleConfig.host;
  runtimeInfo.minio.consolePort = consolePort;

  MINIO_SERVER_ADDRESS = `${serverConfig.host}:${serverPort}`;
  MINIO_CONSOLE_ADDRESS = `${consoleConfig.host}:${consolePort}`;
  process.env.MINIO_SERVER_ADDRESS = MINIO_SERVER_ADDRESS;
  process.env.MINIO_CONSOLE_ADDRESS = MINIO_CONSOLE_ADDRESS;
  process.env.MINIO_PORT = String(serverPort);
  process.env.MINIO_CONSOLE_PORT = String(consolePort);

  log('minio', `Запускаю MinIO на ${MINIO_SERVER_ADDRESS} (консоль: ${MINIO_CONSOLE_ADDRESS})`);

  const minioProcess = spawn(MINIO_BIN_PATH, ['server', minioDataDir, '--address', MINIO_SERVER_ADDRESS, '--console-address', MINIO_CONSOLE_ADDRESS], {
    env: {
      ...process.env,
      MINIO_ROOT_USER,
      MINIO_ROOT_PASSWORD,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  processes.push(minioProcess);

  minioProcess.stdout?.on('data', (chunk) => {
    log('minio', chunk.toString().trim());
  });

  minioProcess.stderr?.on('data', (chunk) => {
    log('minio', chunk.toString().trim());
  });

  cleanupCallbacks.push(async () => {
    log('minio', 'Останавливаю MinIO...');
    minioProcess.kill('SIGINT');
    await once(minioProcess, 'close').catch(() => undefined);
  });
}

async function main() {
  if (process.cwd() !== projectRoot) {
    log('warn', 'Рекомендуется запускать скрипт из корня репозитория.');
  }

  await ensureRuntimeDirs();
  await ensureClamdscanStub();

  await startPostgres();
  await startRedis();
  await startMinio();

  log('ready', 'Локальные сервисы подняты. Настройте переменные окружения:');
  log('ready', `DATABASE_URL=postgresql://${POSTGRES_USER}:${POSTGRES_PASSWORD}@127.0.0.1:${POSTGRES_PORT}/${POSTGRES_DATABASE}`);
  log('ready', `REDIS_URL=redis://${runtimeInfo.redis.host}:${runtimeInfo.redis.port}`);
  if (runtimeInfo.redis.port !== REDIS_PORT) {
    log('ready', 'Обновите REDIS_URL/REDIS_PORT в api/.env на фактическое значение выше.');
  }
  log('ready', `MINIO_ENDPOINT=${runtimeInfo.minio.host} (MINIO_PORT=${runtimeInfo.minio.port}, MINIO_ROOT_USER=${MINIO_ROOT_USER})`);
  log('ready', `MINIO_CONSOLE=http://${runtimeInfo.minio.consoleHost}:${runtimeInfo.minio.consolePort}`);
  if (runtimeInfo.minio.port !== DEFAULT_MINIO_PORT) {
    log('ready', 'Обновите MINIO_PORT в api/.env и web/.env.local на фактическое значение выше.');
  }
  log('ready', `Добавьте ${binDir} в PATH, чтобы мок для clamdscan был доступен.`);
  log('ready', 'Нажмите Ctrl+C для остановки всех сервисов.');

  const handleShutdown = async (signal) => {
    log('system', `Получен сигнал ${signal}, завершаю работу...`);
    for (const fn of cleanupCallbacks.reverse()) {
      try {
        await fn();
      } catch (error) {
        log('cleanup', `Ошибка при остановке сервиса: ${error}`);
      }
    }
    process.exit(0);
  };

  process.on('SIGINT', () => handleShutdown('SIGINT'));
  process.on('SIGTERM', () => handleShutdown('SIGTERM'));

  await new Promise(() => {});
}

main().catch((error) => {
  console.error('Не удалось запустить локальные сервисы:', error);
  process.exit(1);
});
