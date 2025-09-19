// Экспоненциальный backoff с джиттером для повторов/реконнекта
export function calcReconnectDelay(
  attempt: number,
  baseMs = 1000,
  maxMs = 10_000,
  jitter = 0.2,
): number {
  const exp = Math.max(0, attempt - 1);
  const raw = Math.min(baseMs * 2 ** exp, maxMs);
  const spread = raw * jitter;
  const rnd = (Math.random() * 2 - 1) * spread;
  return Math.max(0, Math.floor(raw + rnd));
}

// Простой helper «подождать»
export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Универсальный повтор операции с backoff (ограниченный попытками)
export async function withBackoff<T>(
  operation: () => Promise<T>,
  attempts = 5,
  baseMs = 1000,
  maxMs = 10_000,
  jitter = 0.2,
): Promise<T> {
  let lastError: unknown;
  for (let i = 1; i <= attempts; i += 1) {
    try {
      return await operation();
    } catch (err) {
      lastError = err;
      if (i === attempts) break;
      await sleep(calcReconnectDelay(i + 1, baseMs, maxMs, jitter));
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Operation failed');
}

