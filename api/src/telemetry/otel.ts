/// <reference path="../types/opentelemetry.d.ts" />
// Инициализация OTEL (без сбоев при отсутствии зависимостей)
// Кратко: автозамер HTTP/WS, экспорт OTLP при наличии ENV.

/* eslint-disable @typescript-eslint/no-floating-promises */
(async () => {
  try {
    const [{ NodeSDK }, { getNodeAutoInstrumentations }, { Resource }, { SemanticResourceAttributes }, { OTLPTraceExporter }] = await Promise.all([
      import('@opentelemetry/sdk-node'),
      import('@opentelemetry/auto-instrumentations-node'),
      import('@opentelemetry/resources'),
      import('@opentelemetry/semantic-conventions'),
      import('@opentelemetry/exporter-trace-otlp-http'),
    ]);

    const serviceName = process.env.OTEL_SERVICE_NAME || 'qyzmet-api';
    const endpoint = process.env.OTEL_EXPORTER_OTLP_ENDPOINT || '';
    const url = endpoint ? endpoint.replace(/\/$/, '') + '/v1/traces' : '';

    const traceExporter = url ? new OTLPTraceExporter({ url }) : undefined;

    const sdk = new NodeSDK({
      resource: new Resource({
        [SemanticResourceAttributes.SERVICE_NAME]: serviceName,
      }),
      traceExporter,
      instrumentations: [getNodeAutoInstrumentations()],
    });

    await sdk.start();

    const shutdown = async () => {
      try {
        await sdk.shutdown();
      } catch {
        // игнорируем ошибки завершения
      }
    };
    process.on('SIGTERM', shutdown);
    process.on('beforeExit', shutdown);
  } catch {
    // Телеметрия отключена (нет пакетов/ENV) — не падаем
  }
})();

export {}; // модуль без экспортов
