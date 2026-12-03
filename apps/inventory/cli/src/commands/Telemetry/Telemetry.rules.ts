/**
 * What `telemetry up` and `telemetry down` say: the stack's addresses once it answers, and why it could not start.
 *
 * @packageDocumentation
 */

/** The stack's two ports, from GRAFANA_PORT and OTLP_HTTP_PORT. */
export interface TelemetryPorts {
  readonly grafana: number
  readonly otlp: number
}

/**
 * Docker is not there.
 *
 * @category constants
 */
export const noDocker = "The telemetry stack needs Docker, and `docker` was not found. The app runs without it."

/**
 * The stack started but did not answer in time.
 *
 * @category constants
 */
export const noAnswer =
  "The telemetry stack did not answer within two minutes: `docker logs inventory-telemetry` says why."

/**
 * The line after `telemetry down`.
 *
 * @category constants
 */
export const stopped = "Telemetry stack stopped and removed."

/**
 * Docker compose's own words before `up -d` or `down`: the stack's file.
 *
 * @category rules
 */
export const composeArgs = (file: string): ReadonlyArray<string> => ["compose", "-f", file]

/**
 * Where to look and how to point the app at the stack, once it answers.
 *
 * @category rules
 */
export const runningText = (ports: TelemetryPorts): string => `
Telemetry stack running.
  Grafana:   http://localhost:${ports.grafana}  (Explore: Tempo for traces, Loki for logs, Prometheus for metrics)
  Collector: http://localhost:${ports.otlp} (OTLP over HTTP)

To send the app's traces, metrics and logs there, add this line to .dev.vars and restart \`bun run dev\`:
  OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:${ports.otlp}
The browser's telemetry goes through the app's own /api/otlp, so nothing else changes.
Stop the stack with \`bun run beep app telemetry down\`.`
