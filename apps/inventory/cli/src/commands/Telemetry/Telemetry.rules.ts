/**
 * What `telemetry up` and `telemetry down` say: the stack's addresses once it answers, and why it could not start.
 *
 * @packageDocumentation
 */

/** The stack's two ports, from GRAFANA_PORT and OTLP_HTTP_PORT. */
export interface TelemetryPorts {
  readonly grafana: number
  readonly grpc: number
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
  "The telemetry stack did not answer within two minutes. Check the logs for this checkout’s Compose project."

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
export const composeArgs = ({
  file,
  project
}: {
  readonly file: string
  readonly project: string
}): ReadonlyArray<string> => ["compose", "-p", project, "-f", file]

/** The URLs and native endpoints for this checkout alone. */
export const runningText = ({
  grafana,
  ports,
  project
}: {
  readonly grafana: string
  readonly ports: TelemetryPorts
  readonly project: string
}): string => `
Telemetry stack running.
  Grafana: ${grafana}
  OTLP/HTTP: http://127.0.0.1:${ports.otlp}
  OTLP/gRPC: 127.0.0.1:${ports.grpc}
  Logs: docker compose -p ${project} -f apps/inventory/telemetry/compose.yaml logs lgtm

The local Inventory dev stack picks up this collector automatically.
Stop this checkout's stack with bun run beep app telemetry down.`
