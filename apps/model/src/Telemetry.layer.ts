/**
 * Where the model's Worker sends its own spans, logs and metrics (host-05): the library's (`Domain.send`,
 * `Domain.decide`, `Domain.view`, `domain.commands` and the rest, `@alchemy.run/domain/src/Telemetry.layer.ts`) and the
 * session's, through Alchemy's one OTLP exporter (`layerOtlp` of `alchemy/Telemetry`), which the runtime builds into each
 * event's scope and flushes under `waitUntil` once the answer is sent. Nothing is exported by hand.
 *
 * Which stages, and where to: the same rule and the same collector as Cloudflare's own traces and logs of the site
 * (Benjamin, 2026-11-26, "Same rule, same collector"): staging and production when their environment names a
 * collector, nothing on a preview, a test stage or a personal one. The site Worker's OTLP exporter uses the same
 * collector selection. The stack reads that rule (`telemetryFor`,
 * `packages/infra/src/StagePlan.rules.ts`) and hands this Worker the collector's base address and its header, never
 * the variables' names, as it hands its bindings (`Bindings.rules.ts`). With none, no exporter is bound and nothing waits on
 * a collector.
 *
 * The one thing not to break: a span says whose call it was by ids only. The session middleware puts the member's ids
 * and role on the call's span and on every span inside it (`Session.layer.ts`), never a name or an email; the library adds
 * the instance's id (`domain.id`, `domain.stream`), which for the usage model is the organization's id.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import type * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"

import { layerOtlp } from "alchemy/Telemetry"

import * as Logging from "@beep/observability/Logging"

/**
 * The stage's collector as the stack hands it to this Worker: its base address, to which each signal's OTLP path is
 * added (`/v1/traces`, `/v1/logs`, `/v1/metrics`), and the `authorization` header it asks for, when it asks for one.
 *
 * @category schemas
 */
export class Collector extends S.Opaque<Collector, { readonly brand: unique symbol }>()(
  S.Struct({
    url: S.String.pipe(S.annotateKey({ description: "The collector's base OTLP/HTTP address, https" })),
    authorization: S.String.pipe(
      S.Redacted,
      S.Option,
      S.annotateKey({ description: "The authorization header the collector asks for, a secret, when it asks for one" })
    )
  }).annotate({ description: "Where the model's Worker sends its own telemetry" })
) {}

/**
 * `Collector` as it is written: the same base address, and the header still a secret.
 *
 * @category models
 */
export declare namespace Collector {
  export interface Encoded {
    readonly url: string
    readonly authorization: O.Option<Redacted.Redacted<string>>
  }
}

/**
 * The collector the stack gives the model's Worker: none unless the stage's plan names one and its environment sets
 * the address, as `telemetryFor` says.
 *
 * @category references
 */
export const ModelWorkerCollector = Context.Reference<O.Option<Collector>>(
  "@inventory/model-app/Telemetry/ModelWorkerCollector",
  { defaultValue: O.none }
)

/**
 * The Worker's exporter for `collector`: Alchemy's OTLP exporter to its base address with its header, or nothing at
 * all. Built while the Worker is put together, where it binds the address and the header onto the Worker (the header
 * as a secret); a running Worker reads them back on each event.
 *
 * **Example** (A stage with no collector)
 *
 * ```ts
 * exporterFor(O.none()) // Layer.empty: no exporter is bound
 * ```
 *
 * @category layers
 */
export const exporterFor = (collector: O.Option<Collector>): Layer.Layer<never> =>
  O.match(collector, {
    onNone: () => Layer.empty,
    onSome: ({ url, authorization }) => layerOtlp({ url, headers: R.getSomes({ authorization }) })
  })

/**
 * The model Worker's exporter, for the collector the stack gave it (`ModelWorkerCollector`).
 *
 * @category layers
 */
export const ModelTelemetry = Layer.unwrap(Effect.map(ModelWorkerCollector, exporterFor))

/**
 * The model Worker's logging and error reporting: the one layer the site's Worker installs too
 * (`@beep/observability/Logging`), so it honours `LOG_LEVEL` and `LOG_FORMAT`, writes the trace and span ids on every
 * line, and reports a defect as one line with its stack and a refusal as one line without. JSON unless `LOG_FORMAT`
 * says otherwise: a deployed Worker's lines are read by Workers Logs.
 *
 * @category layers
 */
export const ModelLogging = Logging.layer({ production: true })

/**
 * What the model's Worker installs beside its models: its exporter and its logging.
 *
 * @category layers
 */
export const ModelObservability = Layer.merge(ModelTelemetry, ModelLogging)
