import { NodeSDK } from "@opentelemetry/sdk-node";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-http";

/** OpenTelemetry：把 BFF 的 trace 导到 OTel Collector（再到 Grafana 栈）。需在 Nest 之前初始化。 */
const endpoint = process.env.OTEL_EXPORTER_OTLP_ENDPOINT ?? "http://localhost:4318";

const sdk = new NodeSDK({
  serviceName: process.env.OTEL_SERVICE_NAME ?? "platform-bff",
  traceExporter: new OTLPTraceExporter({ url: `${endpoint}/v1/traces` }),
});

try {
  sdk.start();
  // eslint-disable-next-line no-console
  console.log(`📈 OTel tracing -> ${endpoint}`);
} catch (e) {
  // eslint-disable-next-line no-console
  console.error("[otel] 启动失败：", (e as Error).message);
}
