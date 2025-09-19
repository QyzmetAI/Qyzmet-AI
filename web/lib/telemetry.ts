// Клиентская телеметрия (браузер). Без падений, если пакеты не установлены.

export async function initWebTelemetry(): Promise<void> {
  if (typeof window === 'undefined') return; // только в браузере

  try {
    const [{ WebTracerProvider }, { BatchSpanProcessor }, { OTLPTraceExporter }, { Resource }, { SemanticResourceAttributes }, { FetchInstrumentation }, { XMLHttpRequestInstrumentation }, api] = await Promise.all([
      import('@opentelemetry/sdk-trace-web'),
      import('@opentelemetry/sdk-trace-base'),
      import('@opentelemetry/exporter-trace-otlp-http'),
      import('@opentelemetry/resources'),
      import('@opentelemetry/semantic-conventions'),
      import('@opentelemetry/instrumentation-fetch'),
      import('@opentelemetry/instrumentation-xml-http-request'),
      import('@opentelemetry/api'),
    ]);

    const serviceName = process.env.NEXT_PUBLIC_OTEL_SERVICE_NAME || 'qyzmet-web';
    const endpoint = (process.env.NEXT_PUBLIC_OTEL_EXPORTER_OTLP_ENDPOINT || '').replace(/\/$/, '');
    const url = endpoint ? `${endpoint}/v1/traces` : '';

    const provider = new WebTracerProvider({
      resource: new Resource({ [SemanticResourceAttributes.SERVICE_NAME]: serviceName }),
    });

    if (url) {
      const exporter = new OTLPTraceExporter({ url });
      provider.addSpanProcessor(new BatchSpanProcessor(exporter));
    }

    provider.register();

    // Базовые инструментации браузера
    new FetchInstrumentation({ propagateTraceHeaderCorsUrls: /.*/ });
    new XMLHttpRequestInstrumentation();

    // Пример кастомного спана (микро‑инициализация)
    const tracer = api.trace.getTracer('qyzmet-web');
    const span = tracer.startSpan('web_init');
    span.end();
  } catch {
    // Пакеты OTEL не установлены — тихо выходим
  }
}

