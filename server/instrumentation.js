import * as module from "node:module";

async function consoleExporters() {
  const { ConsoleSpanExporter, SimpleSpanProcessor } = await import(
    "@opentelemetry/sdk-trace-base"
  );

  return {
    spanProcessors: [new SimpleSpanProcessor(new ConsoleSpanExporter())],
    metricReaders: [],
    logRecordProcessors: [],
  };
}

async function otlpExporters() {
  const [
    { OTLPTraceExporter },
    { OTLPMetricExporter },
    { OTLPLogExporter },
    { PeriodicExportingMetricReader },
    { BatchLogRecordProcessor },
  ] = await Promise.all([
    import("@opentelemetry/exporter-trace-otlp-proto"),
    import("@opentelemetry/exporter-metrics-otlp-proto"),
    import("@opentelemetry/exporter-logs-otlp-proto"),
    import("@opentelemetry/sdk-metrics"),
    import("@opentelemetry/sdk-logs"),
  ]);

  // The exporters read endpoint and headers from the standard OTEL_* environment variables.
  return {
    traceExporter: new OTLPTraceExporter(),
    metricReaders: [new PeriodicExportingMetricReader({
      exporter: new OTLPMetricExporter(),
      exportIntervalMillis: 30_000,
    })],
    logRecordProcessors: [new BatchLogRecordProcessor(new OTLPLogExporter())],
  };
}

const consoleMode = process.env.OTEL_CONSOLE === "true";
const otlpMode = !consoleMode && Boolean(process.env.OTEL_EXPORTER_OTLP_ENDPOINT?.trim());

if (consoleMode || otlpMode) {
  module.register("@opentelemetry/instrumentation/hook.mjs", import.meta.url, {
    // OpenAI v4 uses live bindings to initialize its internal runtime shims once.
    data: { exclude: [/\/node_modules\/openai\/_shims\//] },
  });

  const [{ NodeSDK }, { getNodeAutoInstrumentations }, exporters] = await Promise.all([
    import("@opentelemetry/sdk-node"),
    import("@opentelemetry/auto-instrumentations-node"),
    consoleMode ? consoleExporters() : otlpExporters(),
  ]);

  const sdk = new NodeSDK({
    ...exporters,
    instrumentations: getNodeAutoInstrumentations({
      "@opentelemetry/instrumentation-fs": { enabled: false },
      "@opentelemetry/instrumentation-dns": { enabled: false },
      "@opentelemetry/instrumentation-net": { enabled: false },
      "@opentelemetry/instrumentation-http": {
        // Google's sign-in code and state are in this URL, and traces store the full URL.
        ignoreIncomingRequestHook: (request) => request.url?.startsWith("/api/offers/auth/callback"),
      },
    }),
  });
  sdk.start();
}

console.info(`[OpenTelemetry] Mode: ${consoleMode ? "console" : otlpMode ? "otlp" : "disabled"}`);
