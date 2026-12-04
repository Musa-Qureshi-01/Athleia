"""Bounded OpenTelemetry export and safe names for the Axios service paths."""

from contextlib import nullcontext
import os


def start(service):
    if not os.getenv("OTEL_EXPORTER_OTLP_TRACES_ENDPOINT"):
        return None
    from opentelemetry import trace
    from opentelemetry.exporter.otlp.proto.http.trace_exporter import OTLPSpanExporter
    from opentelemetry.sdk.resources import Resource
    from opentelemetry.sdk.trace import TracerProvider
    from opentelemetry.sdk.trace.export import BatchSpanProcessor
    from opentelemetry.sdk.trace.sampling import ParentBased, TraceIdRatioBased

    provider = TracerProvider(
        resource=Resource.create({"service.name": service}),
        sampler=ParentBased(TraceIdRatioBased(float(os.getenv("AXIOS_TRACE_SAMPLE_RATE", "0.05")))),
        shutdown_on_exit=False,
    )
    provider.add_span_processor(BatchSpanProcessor(OTLPSpanExporter(timeout=3), max_queue_size=1024))
    trace.set_tracer_provider(provider)
    return provider


def span(name, headers=None):
    if not os.getenv("OTEL_EXPORTER_OTLP_TRACES_ENDPOINT"):
        return nullcontext()
    from opentelemetry import trace
    from opentelemetry.trace.propagation.tracecontext import TraceContextTextMapPropagator

    parent = TraceContextTextMapPropagator().extract(headers) if headers else None
    return trace.get_tracer("axios").start_as_current_span(
        name, context=parent, record_exception=False, set_status_on_exception=False,
    )


def outbound(headers):
    if os.getenv("OTEL_EXPORTER_OTLP_TRACES_ENDPOINT"):
        from opentelemetry.trace.propagation.tracecontext import TraceContextTextMapPropagator

        TraceContextTextMapPropagator().inject(headers)
    return headers
