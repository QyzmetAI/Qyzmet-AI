"""
Лёгкая телеметрия для FastAPI:
- OTEL трассировка (OTLP при наличии ENV)
- /metrics для Prometheus
"""
from __future__ import annotations

from typing import Any

def setup(app: Any) -> None:
    # OTEL (без падений при отсутствии пакетов)
    try:
        from opentelemetry import trace
        from opentelemetry.sdk.resources import Resource
        from opentelemetry.sdk.trace import TracerProvider
        from opentelemetry.sdk.trace.export import BatchSpanProcessor
        from opentelemetry.exporter.otlp.proto.http.trace_exporter import OTLPSpanExporter
        from opentelemetry.instrumentation.fastapi import FastAPIInstrumentor
        import os

        service_name = os.getenv("OTEL_SERVICE_NAME", "qyzmet-model")
        endpoint = os.getenv("OTEL_EXPORTER_OTLP_ENDPOINT", "").rstrip("/")
        url = f"{endpoint}/v1/traces" if endpoint else ""

        provider = TracerProvider(resource=Resource.create({"service.name": service_name}))
        if url:
            exporter = OTLPSpanExporter(endpoint=url)
            provider.add_span_processor(BatchSpanProcessor(exporter))
        trace.set_tracer_provider(provider)
        FastAPIInstrumentor.instrument_app(app)  # HTTP трассы
    except Exception:
        # Телеметрия не активна — пропускаем
        pass

    # Prometheus /metrics (без падений при отсутствии пакетов)
    try:
        from prometheus_client import CONTENT_TYPE_LATEST, REGISTRY, generate_latest

        @app.get("/metrics")
        async def metrics() -> Any:  # type: ignore
            data = generate_latest(REGISTRY)
            return app.response_class(content=data, media_type=CONTENT_TYPE_LATEST)  # type: ignore
    except Exception:
        # Нет prometheus_client — без метрик
        pass

