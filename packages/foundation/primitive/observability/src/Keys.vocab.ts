/**
 * The one registry of what a span, a log line and a metric of ours may say: every attribute key, the values a key
 * may hold, the keys allowed as metric labels, and the four words for how work ended.
 * The one thing a reader must not break: no key here names row content, search text, a name, an email or a secret.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./internal/identity.ts"

/**
 * An attribute key a span may carry: an id, a count, a size or a word from a fixed set, never content
 *
 * **Details**
 *
 * Every attribute key a span of ours may carry (Benjamin, 2026-11-29, "span vocabulary"): OpenTelemetry's name where
 * one exists (`db.*`, `gen_ai.*`, `http.*`, `error.type`), the domain library's own where our span names what its
 * spans already say (`domain.correlation_id`), and `import.`, `upload.`, `items.`, `auth.` and `app.` otherwise. Row counts use the five outcome words the screens count by: `import.rows.ready`, `.needs_a_decision`,
 * `.cannot_import`, `.left_out` and `.already_there`; a confirm's write counts what it stores, `.created`, `.updated`,
 * `.already_there` and `.not_imported`. A key holds an id, a count, a size or a word from a fixed set,
 * never what a person typed or loaded.
 *
 * @category models
 */
// literal-case: OpenTelemetry attribute keys (its semantic conventions, and ours in its dotted snake_case), exported as written
export const SpanKey = LiteralKit([
  // Who: ids and the role, never a name or an email.
  "organization.id",
  "actor.id",
  "actor.role",
  // An agent acting for the member: its fixed name and the role it is held below.
  "agent.name",
  "agent.max_role",
  // One local view of the rebuilt agent record.
  "agent.session.id",
  "agent.session.harness",
  "agent.turn.index",
  "agent.turn.role",
  "agent.tool.result",
  "gen_ai.tool.name",
  // An import: its ids, how it ended, and its rows by outcome.
  "import.id",
  "import.revision",
  "import.result",
  "import.rows",
  "import.rows.ready",
  "import.rows.needs_a_decision",
  "import.rows.cannot_import",
  "import.rows.left_out",
  "import.rows.already_there",
  "import.rows.created",
  "import.rows.updated",
  "import.rows.not_imported",
  "import.row.outcome",
  "import.take_back.confirms",
  "import.review.fixed_cells",
  // An upload: sizes only.
  "upload.seq",
  "upload.rows",
  "upload.chunks",
  "upload.chars",
  "upload.bytes",
  // The flow a command started, in the domain library's own key (`@alchemy.run/domain`, Telemetry.ts and Model.ts),
  // which it writes on every span of the flow: the request that sent the command says it too, so one search finds both.
  "domain.correlation_id",
  // How the work ended.
  "app.outcome",
  "app.retry.left",
  "error.type",
  // The database.
  "db.operation.batch.size",
  "db.query.summary",
  "db.response.returned_rows",
  // A model call.
  "gen_ai.request.model",
  "gen_ai.response.model",
  "gen_ai.usage.input_tokens",
  "gen_ai.usage.output_tokens",
  "gen_ai.token.type",
  "app.ai.purpose",
  "app.ai.prompt",
  "app.ai.answered_by",
  "app.ai.fallback",
  "app.ai.cost_micro_usd",
  // The Items list: counts of filters and words, never the words.
  "items.filters",
  "items.sorts",
  "items.page",
  "items.per_page",
  "items.total",
  "items.search.words",
  "items.search.close",
  // Sign-in and HTTP.
  "auth.endpoint",
  "auth.signed_in",
  "http.request.method",
  "http.response.status_code",
  "http.response.status_class",
  "http.route"
]).pipe(
  $I.annotate("SpanKey", {
    description: "An attribute key a span may carry: an id, a count, a size or a word from a fixed set, never content",
    examples: ["import.rows.ready"]
  })
)

/**
 * One of the registry's keys.
 *
 * @category models
 */
export type SpanKey = typeof SpanKey.Type

/**
 * `SpanKey` as it is written: the same word.
 *
 * @category models
 */
export declare namespace SpanKey {
  export type Encoded = SpanKey
}

/**
 * Every key a log line may carry
 *
 * **Details**
 *
 * A log can carry span keys and its own diagnostic keys. Provider detail is reserved for development logs.
 *
 * @category models
 */
// literal-case: log keys are protocol labels, written as indexed by the logger
export const LogKey = LiteralKit([
  ...SpanKey.literals,
  "error.kind",
  "reference",
  "app.step",
  "app.storage.during",
  "app.not_signed_in.cause",
  "ai.detail",
  "http.origin",
  "http.sec_fetch_site"
]).pipe($I.annotate("LogKey", { description: "Every key a log line may carry" }))

export type LogKey = typeof LogKey.Type

export declare namespace LogKey {
  /**
   * A log key as it is encoded.
   *
   * @category models
   */
  export type Encoded = LogKey
}

/**
 * An attribute value: a string, a finite number or a boolean
 *
 * **Details**
 *
 * An attribute value OTLP keeps typed: a string, a finite number or a boolean.
 *
 * @category models
 */
export const SpanValue = S.Union([S.String, S.Finite, S.Boolean]).pipe(
  $I.annotate("SpanValue", { description: "An attribute value: a string, a finite number or a boolean" })
)

/**
 * A string, a finite number or a boolean.
 *
 * @category models
 */
export type SpanValue = typeof SpanValue.Type

/**
 * `SpanValue` as it is written: the same value.
 *
 * @category models
 */
export declare namespace SpanValue {
  export type Encoded = string | number | boolean
}

/**
 * The attributes one call may write: any of the registry's keys, each with a typed value. A key outside the
 * registry is a type error.
 *
 * @category models
 */
export type SpanAttributes = { readonly [K in SpanKey]?: SpanValue }

/**
 * Registered log annotations and their values.
 *
 * @category models
 */
export type LogAttributes = { readonly [K in LogKey]?: SpanValue }

/**
 * A span key that may label a metric: a bounded set of words, never an id
 *
 * **Details**
 *
 * The keys a metric may be labelled by (Benjamin, 2026-11-29, "metrics, four groups"): each a bounded set of words,
 * so the series in an isolate stay few. An organization, an import or a member id is on a span and never here: a
 * test holds that every label is one of `SpanKey` and that none ends `.id`.
 *
 * @category models
 */
// literal-case: OpenTelemetry attribute keys a metric is labelled by, a subset of SpanKey, exported as written
export const MetricLabel = LiteralKit([
  "app.outcome",
  "error.type",
  "app.ai.purpose",
  "app.ai.fallback",
  "gen_ai.request.model",
  "gen_ai.token.type",
  "import.result",
  "import.row.outcome",
  "http.request.method",
  "http.response.status_class",
  "http.route"
]).pipe(
  $I.annotate("MetricLabel", {
    description: "A span key that may label a metric: a bounded set of words, never an id",
    examples: ["app.outcome"]
  })
)

/**
 * One of the keys a metric may be labelled by.
 *
 * @category models
 */
export type MetricLabel = typeof MetricLabel.Type

/**
 * `MetricLabel` as it is written: the same word.
 *
 * @category models
 */
export declare namespace MetricLabel {
  export type Encoded = MetricLabel
}

/**
 * The labels one metric may carry: any of the allowed keys, each a word.
 *
 * @category models
 */
export type MetricLabels = { readonly [K in MetricLabel]?: string }

/**
 * The kind of a span: internal, server, client, producer or consumer
 *
 * **Details**
 *
 * The kind of a span, as Effect's tracer writes it (`Tracer.SpanKind`): `server` is the span that serves a request.
 *
 * @category models
 */
// literal-case: Effect's Tracer.SpanKind (OpenTelemetry's span kinds), which it must equal
export const SpanKind = LiteralKit(["internal", "server", "client", "producer", "consumer"]).pipe(
  $I.annotate("SpanKind", { description: "The kind of a span: internal, server, client, producer or consumer" })
)

/**
 * One of the five kinds.
 *
 * @category models
 */
export type SpanKind = typeof SpanKind.Type

/**
 * `SpanKind` as it is written: the same word.
 *
 * @category models
 */
export declare namespace SpanKind {
  // literal-case: Effect's Tracer.SpanKind, which it must equal
  export type Encoded = "internal" | "server" | "client" | "producer" | "consumer"
}

/**
 * How a span's work ended: Ok, Refused, Defect or Interrupted
 *
 * **Details**
 *
 * How a span's work ended, in one word (Benjamin, 2026-11-29, "outcome attribute"): `Ok`; `Refused`, a typed failure
 * or an answer the caller counts as one; `Defect`, a bug on our side; `Interrupted`, the caller left.
 *
 * @category models
 */
export const Outcome = LiteralKit(["Ok", "Refused", "Defect", "Interrupted"]).pipe(
  $I.annotate("Outcome", {
    description: "How a span's work ended: Ok, Refused, Defect or Interrupted",
    examples: ["Refused"]
  })
)

/**
 * One of the four endings.
 *
 * @category models
 */
export type Outcome = typeof Outcome.Type

/**
 * `Outcome` as it is written: the same word.
 *
 * @category models
 */
export declare namespace Outcome {
  export type Encoded = "Ok" | "Refused" | "Defect" | "Interrupted"
}
