/**
 * Account-local operator Workflows for the staging rehearsal. The Cloudflare management API is their only caller.
 * Each deployment exports one role and binds its two model namespaces. Workflow results identify encrypted capsules held in each account’s private transfer buffer.
 *
 * @packageDocumentation
 */

import { WorkflowEntrypoint } from "cloudflare:workers"
import type { WorkflowEvent, WorkflowStep } from "cloudflare:workers"
import { NonRetryableError } from "cloudflare:workflows"

import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { D1Database } from "@cloudflare/workers-types"

import * as Utf8 from "@beep/text/Utf8"

import { $I } from "./identity.ts"
import { readCapsule, storeCapsule } from "./rehearsalCapsules.ts"
import type { RehearsalCaptureReceipt, RehearsalRestoreReceipt } from "./rehearsalEntrypoints.ts"
import type { RehearsalAuthorizationRun, RehearsalBinding, RehearsalScope } from "./rehearsalEnvelope.ts"
import { RehearsalModel, signRehearsalRequest } from "./rehearsalEnvelope.ts"

const logicalNameLimit = ByteSize.kibibytes(1)
const logicalName = S.NonEmptyString.check(
  S.makeFilter((value) => ByteSize.isLessThanOrEqualTo(Utf8.size(value), logicalNameLimit))
)
const digest = S.String.check(S.isPattern(/^[a-f0-9]{64}$/))
const common = { runId: S.NonEmptyString, model: RehearsalModel }
class Capture extends S.Opaque<Capture, { readonly brand: unique symbol }>()(
  S.Struct({
    ...common,
    logicalName,
    // literal-case: the operation word the operator writes by hand in the Workflow payload, as the runbook gives it
    operation: S.Literal("capture"),
    sourceObjectId: digest
  }).pipe($I.annotate("Capture", { description: "A request to capture one inventoried object" }))
) {
  static readonly is = S.is(this)
}
class Restore extends S.Opaque<Restore, { readonly brand: unique symbol }>()(
  S.Struct({
    ...common,
    logicalName,
    // literal-case: the operation word the operator writes by hand in the Workflow payload, as the runbook gives it
    operation: S.Literal("restore"),
    schemaSha256: digest,
    capsuleSha256: digest
  }).pipe($I.annotate("Restore", { description: "A request to restore one authenticated capsule" }))
) {
  static readonly is = S.is(this)
}
class Identify extends S.Opaque<Identify, { readonly brand: unique symbol }>()(
  S.Struct({
    ...common,
    // literal-case: the operation word the operator writes by hand in the Workflow payload, as the runbook gives it
    operation: S.Literal("identify"),
    names: S.Array(logicalName).check(S.isMinLength(1), S.isMaxLength(128))
  }).pipe($I.annotate("Identify", { description: "A request to identify inventoried objects by name" }))
) {
  static readonly is = S.is(this)
}

interface SnapshotObject {
  captureRehearsal(request: {
    readonly scope: RehearsalScope
    readonly token: string
  }): Promise<RehearsalCaptureReceipt>
  restoreRehearsal(request: {
    readonly scope: RehearsalScope
    readonly token: string
    readonly envelope: string
    readonly schemaSha256: string
  }): Promise<RehearsalRestoreReceipt>
}

interface ModelNamespace {
  idFromName(name: string): { toString(): string }
  getByName(name: string): SnapshotObject
}

interface OperatorBindings {
  readonly REHEARSAL_CAPSULES: D1Database
  readonly Catalog: ModelNamespace
  readonly Usage: ModelNamespace
  readonly REHEARSAL_ROLE: "source" | "destination"
  readonly REHEARSAL_ACCOUNT_ID: string
  readonly REHEARSAL_WORKER_NAME: string
  readonly REHEARSAL_RUN_ID: string
  readonly REHEARSAL_EXPIRES_AT: string
  readonly REHEARSAL_AUTHORIZATION_SECRET: string
}

interface DestinationBindings extends OperatorBindings {
  readonly CATALOG_REVIEWED_SCHEMA_DIGESTS: string
  readonly USAGE_REVIEWED_SCHEMA_DIGESTS: string
}

class RehearsalWorkflowRefused extends S.TaggedError<RehearsalWorkflowRefused, { readonly brand: unique symbol }>(
  $I.id("RehearsalWorkflowRefused")
)(
  "RehearsalWorkflowRefused",
  { message: S.String.annotateKey({ description: "A refusal that names no object data." }) },
  { description: "The operator Workflow refused a request outside the active rehearsal run." }
) {}

const refused = (message: string) => RehearsalWorkflowRefused.make({ message })

const activeRun: {
  (role: OperatorBindings["REHEARSAL_ROLE"], runId: string): (env: OperatorBindings) => Effect.Effect<boolean>
  (env: OperatorBindings, role: OperatorBindings["REHEARSAL_ROLE"], runId: string): Effect.Effect<boolean>
} = dual(
  3,
  Effect.fnUntraced(function* (
    env: OperatorBindings,
    role: OperatorBindings["REHEARSAL_ROLE"],
    runId: string
  ): Effect.fn.Return<boolean> {
    const now = yield* DateTime.now
    return (
      env.REHEARSAL_ROLE === role &&
      env.REHEARSAL_RUN_ID === runId &&
      DateTime.toEpochMillis(now) < Number(env.REHEARSAL_EXPIRES_AT) &&
      Number.isSafeInteger(Number(env.REHEARSAL_EXPIRES_AT))
    )
  })
)

// A capture or restore reads no clock before its step: a Workflow replays `run()` after an interruption and returns
// the step's saved result, which an expired clock would turn into a refusal. Work not yet done still stops at expiry,
// since the object verifies its permit's window inside the step.
// The expiry as the model Worker's own configuration reads it: epoch milliseconds, thirteen digits.
const expiryPattern = /^[1-9][0-9]{12}$/

const ownRun: {
  (role: OperatorBindings["REHEARSAL_ROLE"], runId: string): (env: OperatorBindings) => boolean
  (env: OperatorBindings, role: OperatorBindings["REHEARSAL_ROLE"], runId: string): boolean
} = dual(
  3,
  (env: OperatorBindings, role: OperatorBindings["REHEARSAL_ROLE"], runId: string): boolean =>
    env.REHEARSAL_ROLE === role && env.REHEARSAL_RUN_ID === runId && expiryPattern.test(env.REHEARSAL_EXPIRES_AT)
)

// The first thing a step does that has not run yet: an expired run stops at once, with no read, and the Workflow does
// not retry the step. A step that already finished never gets here on a replay: its saved result is returned.
const beforeExpiry = Effect.fnUntraced(function* (env: OperatorBindings): Effect.fn.Return<void> {
  const now = yield* DateTime.now
  if (DateTime.toEpochMillis(now) >= Number(env.REHEARSAL_EXPIRES_AT)) {
    return yield* Effect.die(
      new NonRetryableError("The rehearsal run has expired. Start a new run with a new expiry.", "RehearsalRunExpired")
    )
  }
})

const address: {
  (request: RehearsalScope): (env: OperatorBindings) => {
    readonly scope: RehearsalScope
    readonly run: RehearsalAuthorizationRun
    readonly binding: RehearsalBinding
    readonly namespace: ModelNamespace
  }
  (
    env: OperatorBindings,
    request: RehearsalScope
  ): {
    readonly scope: RehearsalScope
    readonly run: RehearsalAuthorizationRun
    readonly binding: RehearsalBinding
    readonly namespace: ModelNamespace
  }
} = dual(2, (env: OperatorBindings, request: RehearsalScope) => {
  const namespace = env[request.model]
  const scope = { model: request.model, logicalName: request.logicalName, runId: request.runId }
  const run = {
    runId: env.REHEARSAL_RUN_ID,
    expiresAt: Number(env.REHEARSAL_EXPIRES_AT),
    authorizationSecret: env.REHEARSAL_AUTHORIZATION_SECRET
  }
  const binding = {
    accountId: env.REHEARSAL_ACCOUNT_ID,
    workerName: env.REHEARSAL_WORKER_NAME,
    objectId: namespace.idFromName(request.logicalName).toString()
  }
  return { scope, run, binding, namespace }
})

/**
 * Reads one inventoried, named source object. Only its ciphertext and verification metadata leave the object.
 *
 * @category services
 */
export class CaptureStagingObject extends WorkflowEntrypoint<OperatorBindings, unknown> {
  override run(...[event, step]: [Readonly<WorkflowEvent<unknown>>, WorkflowStep]) {
    const env = this.env
    // idFromName derives the provider ID without opening, creating, or waking the object.
    // Resolve candidates privately, then reconcile them against the paginated source inventory.
    const request = event.payload
    return Effect.runPromise(
      Effect.gen(function* () {
        if (Identify.is(request) && (yield* activeRun(env, "source", request.runId))) {
          const namespace = env[request.model]
          return { ids: A.map(request.names, (name) => namespace.idFromName(name).toString()) }
        }
        if (!Capture.is(request) || !ownRun(env, "source", request.runId)) {
          return yield* refused("Source operation requires a valid inventory request for the active run.")
        }
        const target = address(env, request)
        if (target.binding.objectId !== request.sourceObjectId) {
          return yield* refused("The source name must derive the inventoried physical object ID in this run.")
        }
        const capsules = env.REHEARSAL_CAPSULES
        const services = yield* Effect.context<never>()
        return yield* Effect.promise(() =>
          step.do("Capture inventoried object", () =>
            Effect.runPromiseWith(services)(
              Effect.gen(function* () {
                yield* beforeExpiry(env)
                const token = yield* signRehearsalRequest(target.run, target.scope, {
                  operation: "capture",
                  binding: target.binding
                })
                const { envelope, ...receipt } = yield* Effect.promise(() =>
                  target.namespace.getByName(request.logicalName).captureRehearsal({ scope: target.scope, token })
                )
                const stored = yield* storeCapsule(capsules, envelope)
                return { ...receipt, ...stored }
              })
            )
          )
        )
      })
    )
  }
}

/**
 * Restores one authenticated capsule into the isolated namespace, after independent schema approval.
 *
 * @category services
 */
export class RestoreStagingObject extends WorkflowEntrypoint<DestinationBindings, unknown> {
  override run(...[event, step]: [Readonly<WorkflowEvent<unknown>>, WorkflowStep]): Promise<RehearsalRestoreReceipt> {
    const env = this.env
    const request = event.payload
    return Effect.runPromise(
      Effect.gen(function* () {
        if (!Restore.is(request) || !ownRun(env, "destination", request.runId)) {
          return yield* refused("Restore requires a valid isolated operation for the active run.")
        }
        const target = address(env, request)
        const approved =
          env[request.model === "Catalog" ? "CATALOG_REVIEWED_SCHEMA_DIGESTS" : "USAGE_REVIEWED_SCHEMA_DIGESTS"]
        if (!A.contains(Str.split(approved, ","), request.schemaSha256)) {
          return yield* refused("The schema digest needs independent approval.")
        }
        const capsules = env.REHEARSAL_CAPSULES
        const services = yield* Effect.context<never>()
        return yield* Effect.promise(() =>
          step.do<RehearsalRestoreReceipt>("Restore and verify isolated object", () =>
            Effect.runPromiseWith(services)(
              Effect.gen(function* () {
                yield* beforeExpiry(env)
                const envelope = yield* readCapsule(capsules, request.capsuleSha256)
                const token = yield* signRehearsalRequest(target.run, target.scope, {
                  operation: "restore",
                  binding: target.binding,
                  schemaSha256: request.schemaSha256,
                  envelope
                })
                return yield* Effect.promise(() =>
                  target.namespace.getByName(request.logicalName).restoreRehearsal({
                    scope: target.scope,
                    token,
                    schemaSha256: request.schemaSha256,
                    envelope
                  })
                )
              })
            )
          )
        )
      })
    )
  }
}
