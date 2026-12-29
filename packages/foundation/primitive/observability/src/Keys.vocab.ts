/**
 * The one registry of what a span, a log line and a metric of ours may say: every attribute key, the values a key
 * may hold, the keys allowed as metric labels, and the four words for how work ended.
 * The one thing a reader must not break: no key here names row content, search text, a name, an email or a secret.
 *
 * @packageDocumentation
 */

import type * as R from "effect/Record"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "./internal/identity.ts"

/**
 * An attribute key a span may carry: an id, a count, a size or a word from a fixed set, never content
 *
 * **Details**
 *
 * Use OpenTelemetry's name where one exists (`db.*`, `gen_ai.*`, `http.*`, `error.type`), the domain library's own where our span names what its
 * spans already say (`domain.correlation_id`), and `import.`, `upload.`, `items.`, `auth.` and `app.` otherwise. Row counts use the five outcome words the screens count by: `import.rows.ready`, `.needs_a_decision`,
 * `.cannot_import`, `.left_out` and `.already_there`; a confirm's write counts what it stores, `.created`, `.updated`,
 * `.already_there` and `.not_imported`. A key holds an id, a count, a size or a word from a fixed set,
 * never what a person typed or loaded.
 * decision: 2026-11-29-span-vocabulary
 *
 * @see {@link SpanKey.Encoded} for the accepted span key values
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
  "import.change",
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
  "import.take_back.kept",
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
  // A text-processing run: the workflow and the step a span ran, a cache lookup's result and whether a backend fell
  // back, each a word from a fixed set, never the text.
  "app.nlp.workflow",
  "app.nlp.operation",
  "app.nlp.cache",
  "app.nlp.fallback",
  // A file read as a stream of lines: the length of its path, how many lines or records it gave and its size in bytes,
  // each a number, never the path or the text.
  "app.stream.path_length",
  "app.stream.count",
  "app.stream.size_bytes",
  // An attributed operation run: its activity id, the operation term it ran, how many entities it used and
  // generated, and how it ended.
  "app.activity.id",
  "app.activity.operation",
  "app.activity.used",
  "app.activity.generated",
  "app.activity.outcome",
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

export type SpanKey = typeof SpanKey.Type

export declare namespace SpanKey {
  /**
   * The registered dotted attribute names as written into spans.
   *
   * @see {@link SpanKey} for the schema that checks the accepted span key values
   * @category models
   */
  export type Encoded = SpanKey
}

/**
 * Every key a log line may carry
 *
 * **Details**
 *
 * A log can carry {@link SpanKey} values and its own diagnostic keys. Provider detail is reserved for development logs.
 *
 * @see {@link LogKey.Encoded} for the accepted log key values
 * @category models
 */
// literal-case: log keys are protocol labels, written as indexed by the logger
export const LogKey = LiteralKit([
  ...SpanKey.literals,
  "error.kind",
  "reference",
  "app.step",
  // A saga's run: the saga's name and the run's id, never what it carries.
  "app.saga",
  "app.saga.run",
  "app.storage.during",
  // A pass that brings the copy of the inventory up to date: how many organizations it went over, and how many of them
  // it could not finish, never which.
  "app.copy.organizations",
  "app.copy.stopped",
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
   * @see {@link LogKey} for the schema that checks the accepted log key values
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
 * @see {@link SpanValue.Encoded} for the input alternatives including `string` and `number`
 * @category models
 */
export const SpanValue = S.Union([S.String, S.Finite, S.Boolean]).pipe(
  $I.annotate("SpanValue", { description: "An attribute value: a string, a finite number or a boolean" }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

export type SpanValue = typeof SpanValue.Type

export declare namespace SpanValue {
  /**
   * An OTLP attribute stored as text, a finite number or a boolean.
   *
   * @see {@link SpanValue} for the schema that distinguishes the cases including `string` and `number`
   * @category models
   */
  export type Encoded = string | number | boolean
}

/**
 * The attributes one call may write: any of the registry's keys, each with a typed value. A key outside the
 * registry is a type error.
 *
 * @category models
 */
export type SpanAttributes = Partial<R.ReadonlyRecord<SpanKey, SpanValue>>

/**
 * Registered log annotations and their values.
 *
 * @category models
 */
export type LogAttributes = Partial<R.ReadonlyRecord<LogKey, SpanValue>>

/**
 * A span key that may label a metric: a bounded set of words, never an id
 *
 * **Details**
 *
 * Metric labels use bounded sets of words,
 * so the series in an isolate stay few. An organization, an import or a member id is on a span and never here: a
 * test holds that every label is a {@link SpanKey} and that none ends `.id`.
 *
 * decision: 2026-11-29-metrics-four-groups
 *
 * @see {@link MetricLabel.Encoded} for the accepted metric label values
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

export type MetricLabel = typeof MetricLabel.Type

export declare namespace MetricLabel {
  /**
   * The bounded label names accepted on a metric.
   *
   * @see {@link MetricLabel} for the schema that checks the accepted metric label values
   * @category models
   */
  export type Encoded = MetricLabel
}

/**
 * The labels one metric may carry: any of the allowed keys, each a word.
 *
 * @category models
 */
export type MetricLabels = Partial<R.ReadonlyRecord<MetricLabel, string>>

/**
 * The kind of a span: internal, server, client, producer or consumer
 *
 * **Details**
 *
 * The kind of a span, as Effect's tracer writes it (`Tracer.SpanKind`): `server` is the span that serves a request.
 *
 * @see {@link SpanKind.Encoded} for the input alternatives including `"internal"` and `"server"`
 * @category models
 */
// literal-case: Effect's Tracer.SpanKind (OpenTelemetry's span kinds), which it must equal
export const SpanKind = LiteralKit(["internal", "server", "client", "producer", "consumer"]).pipe(
  $I.annotate("SpanKind", { description: "The kind of a span: internal, server, client, producer or consumer" })
)

export type SpanKind = typeof SpanKind.Type

export declare namespace SpanKind {
  // literal-case: Effect's Tracer.SpanKind, which it must equal
  /**
   * The span-kind literals sent with traced work.
   *
   * @see {@link SpanKind} for the schema that distinguishes the cases including `"internal"` and `"server"`
   * @category models
   */
  export type Encoded = "internal" | "server" | "client" | "producer" | "consumer"
}

/**
 * How a span's work ended: Ok, Refused, Defect or Interrupted
 *
 * **Details**
 *
 * The recorded outcome is `Ok`; `Refused`, a typed failure
 * or an answer the caller counts as one; `Defect`, a bug on our side; `Interrupted`, the caller left.
 *
 * decision: 2026-11-29-outcome-attribute
 *
 * @see {@link Outcome.Encoded} for the input alternatives including `"Ok"` and `"Refused"`
 * @category models
 */
export const Outcome = LiteralKit(["Ok", "Refused", "Defect", "Interrupted"]).pipe(
  $I.annotate("Outcome", {
    description: "How a span's work ended: Ok, Refused, Defect or Interrupted",
    examples: ["Refused"]
  })
)

export type Outcome = typeof Outcome.Type

export declare namespace Outcome {
  /**
   * The recorded outcome labels for a completed span.
   *
   * @see {@link Outcome} for the schema that distinguishes the cases including `"Ok"` and `"Refused"`
   * @category models
   */
  export type Encoded = "Ok" | "Refused" | "Defect" | "Interrupted"
}
