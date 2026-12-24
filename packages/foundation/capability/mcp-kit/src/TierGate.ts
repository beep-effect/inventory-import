/**
 * Tier-gate dispatch wrapper.
 *
 * **Details**
 *
 * `McpSchema.EnabledWhen` filters `tools/list` only — `tools/call` dispatch
 * never re-checks it (the server's list filter is shared by every MCP list
 * endpoint, and dispatch does not consult it). A client that already knows a
 * tool's name can call it even if that tool was filtered out of its tool
 * list. This module's dispatch wrapper is the real security boundary: a
 * refusal-as-value, fail-closed gate with error channel `never` that wraps
 * `tools/call` dispatch and produces a sanitized audit record, shaped for a
 * JSON metadata column (persistence wiring is consumer-side), for every
 * gated or refused call.
 *
 * The paired `withEnabledWhenApprovedTool` helper only ever affects
 * `tools/list` visibility; it must never be relied upon as the enforcement
 * point.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Context from "effect/Context"
import * as Data from "effect/Data"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import { dual } from "effect/Function"
import type * as O from "effect/Option"
import type * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as McpSchema from "effect/ai/McpSchema"
import * as Tool from "effect/ai/Tool"

import { LiteralKit } from "@beep/schema/LiteralKit"

import type { AnnotatedTool } from "./ToolAnnotations.ts"
import { $I } from "./internal/identity.ts"

/**
 * Bounded settlement of an approved dispatch: Completed, Failed, or Interrupted.
 *
 * **Details**
 *
 * Deliberately a closed literal domain rather than an `Exit`: a settlement
 * can never carry a failure payload, so nothing the wrapped effect produced
 * can leak into whatever record a gate implementation keeps.
 *
 * **Example** (Check a completed settlement)
 *
 * ```ts
 * import { TierGateSettlement } from "@beep/mcp-kit/TierGate"
 *
 * TierGateSettlement.is.Completed(TierGateSettlement.Enum.Completed) // => true
 * ```
 *
 * @see {@link TierGateSettlement.Encoded} for the input alternatives including `"Completed"` and `"Failed"`
 * @category models
 */
export const TierGateSettlement = LiteralKit(["Completed", "Failed", "Interrupted"]).pipe(
  $I.annotate("TierGateSettlement", {
    description: "Bounded settlement of an approved dispatch: Completed, Failed, or Interrupted."
  })
)

export type TierGateSettlement = typeof TierGateSettlement.Type

export declare namespace TierGateSettlement {
  /**
   * Encoded string literal for {@link TierGateSettlement}.
   *
   * @see {@link TierGateSettlement} for the schema that distinguishes the cases including `"Completed"` and `"Failed"`
   * @category models
   */
  export type Encoded = "Completed" | "Failed" | "Interrupted"
}

/**
 * Outcome discriminant carried by TierGateAuditRecord: approved or refused.
 *
 * **Details**
 *
 * Mirrors {@link TierGateVerdict}'s own tag so a persisted audit record is
 * self-describing independent of the verdict it was extracted from.
 *
 * **Example** (Check an approved outcome)
 *
 * ```ts
 * import { TierGateOutcome } from "@beep/mcp-kit/TierGate"
 *
 * TierGateOutcome.is.approved(TierGateOutcome.Enum.approved) // => true
 * ```
 *
 * @see {@link TierGateOutcome.Encoded} for the input alternatives `"approved"` and `"refused"`
 * @see {@link TierGateAuditRecord} for the decision recorded for an audit
 * @category models
 */
// literal-case: the outcome is a word of the persisted audit record.
export const TierGateOutcome = LiteralKit(["approved", "refused"]).pipe(
  $I.annotate("TierGateOutcome", {
    description: "Outcome discriminant carried by TierGateAuditRecord: approved or refused."
  })
)

export type TierGateOutcome = typeof TierGateOutcome.Type

export declare namespace TierGateOutcome {
  /**
   * Encoded string literal for {@link TierGateOutcome}.
   *
   * @see {@link TierGateOutcome} for the schema that distinguishes the cases `"approved"` and `"refused"`
   * @category models
   */
  export type Encoded = "approved" | "refused"
}

/**
 * Sanitized audit record written for every gated tools/call dispatch, approved or refused.
 *
 * **Details**
 *
 * Every gated call is audited. Shaped as a plain JSON-serializable record so
 * it can be stored directly in a JSON metadata column; persistence wiring
 * belongs to the consumer.
 *
 * **Example** (Make a refused audit record)
 *
 * ```ts
 * import * as O from "effect/Option"
 *
 * import { TierGateAuditRecord } from "@beep/mcp-kit/TierGate"
 *
 * const audit = TierGateAuditRecord.make({
 *   tool: "delete_document",
 *   outcome: "refused",
 *   reason: "Tool is destructive and not present in the approved-tools policy.",
 *   destructive: true,
 *   toolCallId: O.none(),
 *   occurredAt: "2026-07-01T00:00:00.000Z"
 * })
 * audit.tool // => "delete_document"
 * ```
 *
 * @see {@link TierGateAuditRecord.Encoded} for fields such as `tool` and `outcome`
 * @category models
 */
export class TierGateAuditRecord extends S.Opaque<TierGateAuditRecord, { readonly brand: unique symbol }>()(
  S.Struct({
    tool: S.NonEmptyString.pipe(
      S.annotateKey({
        description: "Name of the dispatched or refused tool."
      })
    ),
    outcome: TierGateOutcome.pipe(
      S.annotateKey({
        description: "Whether this gated call was approved or refused."
      })
    ),
    reason: S.NonEmptyString.pipe(
      S.annotateKey({
        description: "Human-readable reason for the outcome."
      })
    ),
    destructive: S.Boolean.pipe(
      S.annotateKey({
        description: "Whether the tool is annotated as destructive."
      })
    ),
    toolCallId: S.OptionFromNullOr(S.NonEmptyString).pipe(
      S.annotateKey({
        description: "Caller-supplied tool call identifier, when available."
      }),
      S.withConstructorDefault(Effect.succeedNone)
    ),
    occurredAt: S.NonEmptyString.pipe(
      S.annotateKey({
        description: "ISO-8601 timestamp at which the outcome was decided."
      })
    )
  }).pipe(
    $I.annotate("TierGateAuditRecord", {
      description: "Sanitized audit record written for every gated tools/call dispatch, approved or refused."
    })
  )
) {
  static readonly is = S.is(TierGateAuditRecord)
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(TierGateAuditRecord)
}

export declare namespace TierGateAuditRecord {
  /**
   * Encoded representation of {@link TierGateAuditRecord}.
   *
   * @see {@link TierGateAuditRecord} for the schema that checks fields such as `tool` and `outcome`
   * @category models
   */
  export interface Encoded {
    readonly tool: string
    readonly outcome: TierGateOutcome.Encoded
    readonly reason: string
    readonly destructive: boolean
    readonly toolCallId: string | null
    readonly occurredAt: string
  }
}

/**
 * Typed approved/refused verdict returned by the tier gate; both cases carry an audit record.
 *
 * **Details**
 *
 * Discriminated on `verdict`. Both `approved` and `refused` verdicts carry a
 * {@link TierGateAuditRecord}: every gated call is audited, not only
 * refusals.
 *
 * **Example** (Make an approved verdict)
 *
 * ```ts
 * import * as O from "effect/Option"
 *
 * import { TierGateAuditRecord, TierGateVerdict } from "@beep/mcp-kit/TierGate"
 *
 * const verdict = TierGateVerdict.cases.approved.make({
 *   audit: TierGateAuditRecord.make({
 *     tool: "search_documents",
 *     outcome: "approved",
 *     reason: "Tool is read-only and non-destructive; no approval required.",
 *     destructive: false,
 *     toolCallId: O.none(),
 *     occurredAt: "2026-07-01T00:00:00.000Z"
 *   })
 * })
 * TierGateVerdict.guards.approved(verdict) // => true
 * ```
 *
 * @see {@link TierGateVerdict.Encoded} for input fields such as `verdict` and `audit`
 * @category models
 */
export const TierGateVerdict = TierGateOutcome.toTaggedUnion("verdict")({
  approved: { audit: TierGateAuditRecord },
  refused: { audit: TierGateAuditRecord }
}).pipe(
  $I.annotate("TierGateVerdict", {
    description: "Typed approved/refused verdict returned by the tier gate; both cases carry an audit record."
  })
)

export type TierGateVerdict = typeof TierGateVerdict.Type

export declare namespace TierGateVerdict {
  /**
   * Encoded representation of {@link TierGateVerdict}.
   *
   * @see {@link TierGateVerdict} for the schema that checks input fields such as `verdict` and `audit`
   * @category models
   */
  export type Encoded =
    | {
        readonly verdict: "approved"
        readonly audit: TierGateAuditRecord.Encoded
      }
    | {
        readonly verdict: "refused"
        readonly audit: TierGateAuditRecord.Encoded
      }
}

/**
 * The minimal description of a `tools/call` dispatch the gate needs to
 * decide: the tool being invoked (carrying its `Tool.Destructive` and other
 * annotations) and an optional caller-supplied tool call identifier.
 *
 * **Example** (Build a tool call request)
 *
 * ```ts
 * import * as Tool from "effect/ai/Tool"
 * import * as O from "effect/Option"
 *
 * import type { ToolCallRequest } from "@beep/mcp-kit/TierGate"
 *
 * const request: ToolCallRequest = {
 *   tool: Tool.make("search_documents"),
 *   toolCallId: O.none()
 * }
 * request.tool.name // => "search_documents"
 * ```
 *
 * @category models
 */
export interface ToolCallRequest {
  readonly tool: Tool.Any
  readonly toolCallId: O.Option<string>
}

/**
 * Service shape for the tier gate: evaluate a `tools/call` dispatch request
 * and return a typed approved/refused verdict.
 *
 * **Details**
 *
 * Refusal is a value ({@link TierGateVerdict}), never an error.
 * `recordOutcome` is the settlement half: {@link dispatchWithTierGate} calls
 * it in the same call frame once an approved dispatch's wrapped effect has
 * settled, with a bounded {@link TierGateSettlement} rather than an `Exit`, so
 * no failure payload can reach a gate implementation by construction. A
 * refused dispatch never settles — the wrapped effect never ran. Both methods
 * are total: an outcome write must never fail the dispatch, because the
 * effect has already happened.
 *
 * **Example** (Stub evaluate and recordOutcome)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { dual } from "effect/Function"
 * import * as O from "effect/Option"
 *
 * import type { TierGateSettlement, TierGateShape, ToolCallRequest } from "@beep/mcp-kit/TierGate"
 * import { TierGateAuditRecord, TierGateVerdict } from "@beep/mcp-kit/TierGate"
 *
 * const approvedAudit = TierGateAuditRecord.make({
 *   tool: "search_documents",
 *   outcome: "approved",
 *   reason: "Tool is read-only and non-destructive; no approval required.",
 *   destructive: false,
 *   toolCallId: O.none(),
 *   occurredAt: "2026-07-01T00:00:00.000Z"
 * })
 *
 * const evaluate: TierGateShape["evaluate"] = () =>
 *   Effect.succeed(TierGateVerdict.cases.approved.make({ audit: approvedAudit }))
 * const recordOutcome: TierGateShape["recordOutcome"] = dual(
 *   2,
 *   (_self: ToolCallRequest, _settlement: TierGateSettlement): Effect.Effect<void> => Effect.void
 * )
 * const shape: TierGateShape = { evaluate, recordOutcome }
 *
 * typeof shape.recordOutcome // => "function"
 * ```
 *
 * @category services
 */
export interface TierGateShape {
  readonly evaluate: (request: ToolCallRequest) => Effect.Effect<TierGateVerdict>
  /** Records how an approved dispatch settled; total, so it never fails the dispatch. */
  readonly recordOutcome: {
    /**
     * Data-last: fix the settlement, then name the request.
     *
     * **Example** (Record a completed dispatch in a pipe)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import type { TierGateShape, ToolCallRequest } from "@beep/mcp-kit/TierGate"
     *
     * const settle = (gate: TierGateShape, request: ToolCallRequest) =>
     *   Effect.succeed(request).pipe(Effect.flatMap(gate.recordOutcome("Completed")))
     * typeof settle // => "function"
     * ```
     */
    (settlement: TierGateSettlement): (self: ToolCallRequest) => Effect.Effect<void>
    /**
     * Data-first: the request and its settlement.
     *
     * **Example** (Record a failed dispatch)
     *
     * ```ts
     * import type { TierGateShape, ToolCallRequest } from "@beep/mcp-kit/TierGate"
     *
     * const settle = (gate: TierGateShape, request: ToolCallRequest) => gate.recordOutcome(request, "Failed")
     * typeof settle // => "function"
     * ```
     */
    (self: ToolCallRequest, settlement: TierGateSettlement): Effect.Effect<void>
  }
}

/**
 * Tier gate service key.
 *
 * **Example** (Provide the tier gate service)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { fromApprovedToolsPolicy, TierGate, TierGatePolicy } from "@beep/mcp-kit/TierGate"
 *
 * const policy = TierGatePolicy.make({ approvedTools: [] })
 * const gate = TierGate.of(fromApprovedToolsPolicy(policy))
 * const program = Effect.gen(function* () {
 *   const service = yield* TierGate
 *   return typeof service.evaluate
 * }).pipe(Effect.provideService(TierGate, gate))
 *
 * Effect.runSync(program) // => "function"
 * ```
 *
 * @category services
 */
export class TierGate extends Context.Service<TierGate, TierGateShape>()($I.id("TierGate")) {}

/**
 * Policy consulted by fromApprovedToolsPolicy: tool names explicitly approved to dispatch.
 *
 * **Example** (Make an approved-tools policy)
 *
 * ```ts
 * import { TierGatePolicy } from "@beep/mcp-kit/TierGate"
 *
 * const policy = TierGatePolicy.make({ approvedTools: ["delete_document"] })
 * policy.approvedTools // => ["delete_document"]
 * ```
 *
 * @see {@link TierGatePolicy.Encoded} for the `approvedTools` field
 * @category models
 */
export class TierGatePolicy extends S.Opaque<TierGatePolicy, { readonly brand: unique symbol }>()(
  S.Struct({
    approvedTools: S.Array(S.NonEmptyString).pipe(
      S.annotateKey({
        description: "Tool names explicitly approved to dispatch regardless of their destructive annotation."
      })
    )
  }).pipe(
    $I.annotate("TierGatePolicy", {
      description: "Policy consulted by fromApprovedToolsPolicy: tool names explicitly approved to dispatch."
    })
  )
) {}

export declare namespace TierGatePolicy {
  /**
   * Encoded representation of {@link TierGatePolicy}.
   *
   * @see {@link TierGatePolicy} for the schema that checks the `approvedTools` field
   * @category models
   */
  export interface Encoded {
    readonly approvedTools: ReadonlyArray<string>
  }
}

const isDestructive = (tool: Tool.Any): boolean => Context.get(tool.annotations, Tool.Destructive)

const isReadOnly = (tool: Tool.Any): boolean => Context.get(tool.annotations, Tool.Readonly)

const isPolicyApproved = (check: { readonly policy: TierGatePolicy; readonly tool: Tool.Any }): boolean =>
  (isReadOnly(check.tool) && !isDestructive(check.tool)) || A.contains(check.policy.approvedTools, check.tool.name)

const refusalReason = (destructive: boolean): string =>
  destructive
    ? "Tool is destructive and not present in the approved-tools policy."
    : "Tool is not marked read-only; approval required."

const approvalReason = (facts: { readonly destructive: boolean; readonly readOnly: boolean }): string => {
  if (facts.destructive) {
    return "Destructive tool explicitly approved by policy."
  }
  return facts.readOnly
    ? "Tool is read-only and non-destructive; no approval required."
    : "Tool explicitly approved by policy."
}

const auditReason = (facts: {
  readonly approved: boolean
  readonly destructive: boolean
  readonly readOnly: boolean
}): string => (facts.approved ? approvalReason(facts) : refusalReason(facts.destructive))

const verdictFor = (decision: {
  readonly policy: TierGatePolicy
  readonly request: ToolCallRequest
  readonly now: DateTime.Utc
}): TierGateVerdict => {
  const { now, policy, request } = decision
  const destructive = isDestructive(request.tool)
  const readOnly = isReadOnly(request.tool)
  const approved = isPolicyApproved({ policy, tool: request.tool })
  const audit = TierGateAuditRecord.make({
    tool: request.tool.name,
    outcome: approved ? TierGateOutcome.Enum.approved : TierGateOutcome.Enum.refused,
    reason: auditReason({ approved, destructive, readOnly }),
    destructive,
    toolCallId: request.toolCallId,
    occurredAt: DateTime.formatIso(now)
  })
  return approved ? TierGateVerdict.cases.approved.make({ audit }) : TierGateVerdict.cases.refused.make({ audit })
}

/**
 * Builds a fail-closed {@link TierGateShape} from an approved-tools policy.
 *
 * **Details**
 *
 * Tools pass without explicit approval only when they are marked both
 * `Tool.Readonly: true` and `Tool.Destructive: false`. Destructive tools,
 * unannotated tools, and non-read-only writes pass only when explicitly named
 * in `policy.approvedTools`. Every call produces a
 * {@link TierGateAuditRecord}, approved or refused. This policy gate keeps no
 * post-execution record, so its `recordOutcome` is a no-op; a ledger-backed
 * gate implements it for real.
 *
 * **Example** (Refuse an unapproved destructive tool)
 *
 * ```ts
 * import * as Tool from "effect/ai/Tool"
 * import * as Effect from "effect/Effect"
 * import * as O from "effect/Option"
 *
 * import { fromApprovedToolsPolicy, TierGatePolicy, TierGateVerdict } from "@beep/mcp-kit/TierGate"
 *
 * const writeTool = Tool.make("delete_document").annotate(Tool.Destructive, true)
 * const gate = fromApprovedToolsPolicy(TierGatePolicy.make({ approvedTools: [] }))
 *
 * TierGateVerdict.guards.refused(Effect.runSync(gate.evaluate({ tool: writeTool, toolCallId: O.none() }))) // => true
 * ```
 *
 * @category constructors
 */
export const fromApprovedToolsPolicy = (policy: TierGatePolicy): TierGateShape => {
  const evaluate: TierGateShape["evaluate"] = (request) =>
    DateTime.now.pipe(Effect.map((now) => verdictFor({ policy, request, now })))
  const recordOutcome: TierGateShape["recordOutcome"] = dual(
    2,
    (_self: ToolCallRequest, _settlement: TierGateSettlement): Effect.Effect<void> => Effect.void
  )
  return { evaluate, recordOutcome }
}

export type TierGateDispatchResult<A> = Data.TaggedEnum<{
  readonly Dispatched: { readonly value: A; readonly audit: TierGateAuditRecord }
  readonly Refused: { readonly audit: TierGateAuditRecord }
}>

interface TierGateDispatchResultDefinition extends Data.TaggedEnum.WithGenerics<1> {
  readonly taggedEnum: TierGateDispatchResult<this["A"]>
}

/**
 * The result of dispatching a `tools/call` request through the tier gate, with its constructors and matchers.
 *
 * **Details**
 *
 * `Dispatched` when the gate approved the call and the wrapped effect ran,
 * carrying both its result and the approval's {@link TierGateAuditRecord};
 * `Refused` when the gate refused fail-closed, carrying the refusal's audit
 * record. The wrapped effect never runs on the refused path. Every dispatch,
 * approved or refused, carries an audit record.
 *
 * **Example** (Type a dispatched result)
 *
 * ```ts
 * import * as O from "effect/Option"
 *
 * import { TierGateAuditRecord, TierGateDispatchResult } from "@beep/mcp-kit/TierGate"
 *
 * const audit = TierGateAuditRecord.make({
 *   tool: "search_documents",
 *   outcome: "approved",
 *   reason: "Tool is not destructive; no approval required.",
 *   destructive: false,
 *   toolCallId: O.none(),
 *   occurredAt: "2026-07-01T00:00:00.000Z"
 * })
 *
 * const result: TierGateDispatchResult<string> = TierGateDispatchResult.Dispatched({ value: "deleted", audit })
 * TierGateDispatchResult.$is("Dispatched")(result) // => true
 * ```
 *
 * **Example** (Construct a refused result)
 *
 * ```ts
 * import * as O from "effect/Option"
 *
 * import { TierGateAuditRecord, TierGateDispatchResult } from "@beep/mcp-kit/TierGate"
 *
 * const audit = TierGateAuditRecord.make({
 *   tool: "delete_document",
 *   outcome: "refused",
 *   reason: "Tool is destructive and not present in the approved-tools policy.",
 *   destructive: true,
 *   toolCallId: O.none(),
 *   occurredAt: "2026-07-01T00:00:00.000Z"
 * })
 *
 * TierGateDispatchResult.$is("Refused")(TierGateDispatchResult.Refused({ audit })) // => true
 * ```
 *
 * @category constructors
 */
export const TierGateDispatchResult = Data.taggedEnum<TierGateDispatchResultDefinition>()

const settlementOf = <A, E>(exit: Exit.Exit<A, E>): TierGateSettlement =>
  Exit.match(exit, {
    onSuccess: () => TierGateSettlement.Enum.Completed,
    onFailure: (cause) =>
      Cause.hasInterruptsOnly(cause) ? TierGateSettlement.Enum.Interrupted : TierGateSettlement.Enum.Failed
  })

/**
 * Wraps a `tools/call` dispatch effect with the tier gate.
 *
 * **Details**
 *
 * Evaluates the gate first; on `refused`, the wrapped effect never runs and
 * the refusal (with its audit record) is returned as a value. On `approved`,
 * the wrapped effect runs, its settlement is reported to the gate's
 * `recordOutcome` in the same call frame (as a bounded
 * {@link TierGateSettlement}, never an `Exit`), and both its result and the
 * approval's audit record are returned as a value. A refused dispatch
 * reports no settlement — there was no execution to settle. The gate's own
 * evaluation never fails and `recordOutcome` is total, so the wrapper's
 * error channel is exactly the wrapped effect's error channel.
 *
 * @category combinators
 */
export const dispatchWithTierGate: {
  /**
   * Data-last: the wrapped effect first, giving a function over a request.
   *
   * **Example** (Refuse a gated dispatch in a pipe)
   *
   * ```ts
   * import * as Tool from "effect/ai/Tool"
   * import * as Effect from "effect/Effect"
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   *
   * import {
   *   dispatchWithTierGate,
   *   fromApprovedToolsPolicy,
   *   TierGate,
   *   TierGateDispatchResult,
   *   TierGatePolicy
   * } from "@beep/mcp-kit/TierGate"
   *
   * const writeTool = Tool.make("delete_document").annotate(Tool.Destructive, true)
   * const gate = fromApprovedToolsPolicy(TierGatePolicy.make({ approvedTools: [] }))
   *
   * const program = pipe(
   *   { tool: writeTool, toolCallId: O.none() },
   *   dispatchWithTierGate(Effect.succeed("deleted")),
   *   Effect.provideService(TierGate, TierGate.of(gate))
   * )
   *
   * TierGateDispatchResult.$is("Refused")(Effect.runSync(program)) // => true
   * ```
   */
  <A, E, R>(
    onApproved: Effect.Effect<A, E, R>
  ): (request: ToolCallRequest) => Effect.Effect<TierGateDispatchResult<A>, E, R | TierGate>
  /**
   * Data-first: the request and the wrapped effect in one call.
   *
   * **Example** (Refuse a gated dispatch)
   *
   * ```ts
   * import * as Tool from "effect/ai/Tool"
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   *
   * import {
   *   dispatchWithTierGate,
   *   fromApprovedToolsPolicy,
   *   TierGate,
   *   TierGateDispatchResult,
   *   TierGatePolicy
   * } from "@beep/mcp-kit/TierGate"
   *
   * const writeTool = Tool.make("delete_document").annotate(Tool.Destructive, true)
   * const gate = fromApprovedToolsPolicy(TierGatePolicy.make({ approvedTools: [] }))
   *
   * const program = dispatchWithTierGate({ tool: writeTool, toolCallId: O.none() }, Effect.succeed("deleted")).pipe(
   *   Effect.provideService(TierGate, TierGate.of(gate))
   * )
   *
   * TierGateDispatchResult.$is("Refused")(Effect.runSync(program)) // => true
   * ```
   */
  <A, E, R>(
    request: ToolCallRequest,
    onApproved: Effect.Effect<A, E, R>
  ): Effect.Effect<TierGateDispatchResult<A>, E, R | TierGate>
} = dual(
  2,
  Effect.fn("dispatchWithTierGate")(function* <A, E, R>(
    request: ToolCallRequest,
    onApproved: Effect.Effect<A, E, R>
  ): Effect.fn.Return<TierGateDispatchResult<A>, E, R | TierGate> {
    const gate = yield* TierGate
    const verdict = yield* gate.evaluate(request)
    return yield* TierGateVerdict.match(verdict, {
      approved: ({ audit }): Effect.Effect<TierGateDispatchResult<A>, E, R> =>
        onApproved.pipe(
          Effect.onExit((exit) => gate.recordOutcome(request, settlementOf(exit))),
          Effect.map((value) => TierGateDispatchResult.Dispatched({ value, audit }))
        ),
      refused: ({ audit }): Effect.Effect<TierGateDispatchResult<A>, E, R> =>
        Effect.succeed(TierGateDispatchResult.Refused({ audit }))
    })
  })
)

/**
 * Annotates a tool with `McpSchema.EnabledWhen`, hiding it from `tools/list`
 * when the approved-tools policy would refuse it.
 *
 * **Gotchas**
 *
 * **This affects list visibility only**: `tools/call` dispatch never
 * re-checks `EnabledWhen`. Always pair this with {@link dispatchWithTierGate},
 * which is the real enforcement boundary.
 *
 * @category combinators
 */
export const withEnabledWhenApprovedTool: {
  /**
   * Data-last: the policy first, giving a function over a tool.
   *
   * **Example** (Annotate list visibility in a pipe)
   *
   * ```ts
   * import * as Tool from "effect/ai/Tool"
   * import { pipe } from "effect/Function"
   *
   * import { TierGatePolicy, withEnabledWhenApprovedTool } from "@beep/mcp-kit/TierGate"
   *
   * const listed = pipe(
   *   Tool.make("delete_document"),
   *   withEnabledWhenApprovedTool(TierGatePolicy.make({ approvedTools: [] }))
   * )
   * listed.name // => "delete_document"
   * ```
   */
  (policy: TierGatePolicy): <T extends Tool.Any>(tool: T) => AnnotatedTool<T>
  /**
   * Data-first: the tool and the policy in one call.
   *
   * **Example** (Annotate list visibility only)
   *
   * ```ts
   * import * as Tool from "effect/ai/Tool"
   *
   * import { TierGatePolicy, withEnabledWhenApprovedTool } from "@beep/mcp-kit/TierGate"
   *
   * const writeTool = Tool.make("delete_document").annotate(Tool.Destructive, true)
   * withEnabledWhenApprovedTool(writeTool, TierGatePolicy.make({ approvedTools: [] })).name // => "delete_document"
   * ```
   */
  <T extends Tool.Any>(tool: T, policy: TierGatePolicy): AnnotatedTool<T>
} = dual(2, (tool: Tool.Any, policy: TierGatePolicy): Tool.Any => {
  const predicate: P.Predicate<unknown> = () => isPolicyApproved({ policy, tool })
  return tool.annotate(McpSchema.EnabledWhen, predicate)
})
