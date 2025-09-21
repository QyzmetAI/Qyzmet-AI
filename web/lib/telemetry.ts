// Клиентская телеметрия (браузер). Без падений, если пакеты не установлены.

export async function initWebTelemetry(): Promise<void> {
  if (typeof window === 'undefined') return; // только в браузере
  // Явное включение по флагу, чтобы не тащить зависимости без надобности
  if (process.env.NEXT_PUBLIC_OTEL_ENABLE !== '1') return;

  try {
    const otelWeb: any = await import('@opentelemetry/sdk-trace-web');
    const otelBase: any = await import('@opentelemetry/sdk-trace-base');
    const otlpHttp: any = await import('@opentelemetry/exporter-trace-otlp-http');
    const resourcesMod: any = await import('@opentelemetry/resources');
    const semconv: any = await import('@opentelemetry/semantic-conventions');
    const api: any = await import('@opentelemetry/api');

    const serviceName = process.env.NEXT_PUBLIC_OTEL_SERVICE_NAME || 'qyzmet-web';
    const endpoint = (process.env.NEXT_PUBLIC_OTEL_EXPORTER_OTLP_ENDPOINT || '').replace(/\/$/, '');
    const url = endpoint ? `${endpoint}/v1/traces` : '';

    const provider = new otelWeb.WebTracerProvider({
      resource: new resourcesMod.Resource({ [semconv.SemanticResourceAttributes.SERVICE_NAME]: serviceName }),
    });

    if (url) {
      const exporter = new otlpHttp.OTLPTraceExporter({ url });
      provider.addSpanProcessor(new otelBase.BatchSpanProcessor(exporter));
    }

    provider.register();

    // Кастомный спан инициализации — без авто‑инструментаций, чтобы избежать предупреждений бандлера
    const tracer = api.trace.getTracer('qyzmet-web');
    const span = tracer.startSpan('web_init');
    span.end();
  } catch {
    // Пакеты OTEL не установлены — тихо выходим
  }
}
