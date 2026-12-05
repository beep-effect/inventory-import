/**
 * Account-local operator Workflows for the staging rehearsal. The Cloudflare management API is their only caller.
 * Each deployment exports one role and binds its two model namespaces. Workflow results identify encrypted capsules held in each account’s private transfer buffer.
 *
 * @packageDocumentation
 */

import { WorkflowEntrypoint } from "cloudflare:workers"
import type { WorkflowEvent, WorkflowStep } from "cloudflare:workers"

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { D1Database } from "@cloudflare/workers-types"

import { $I } from "./identity.ts"
import { readCapsule, storeCapsule } from "./rehearsalCapsules.ts"
import type { RehearsalCaptureReceipt, RehearsalRestoreReceipt } from "./rehearsalEntrypoints.ts"
import type { RehearsalScope } from "./rehearsalEnvelope.ts"
import { RehearsalModel, signRehearsalRequest } from "./rehearsalEnvelope.ts"

const logicalName = S.NonEmptyString.check(S.makeFilter((value) => new TextEncoder().encode(value).length <= 1024))
const digest = S.String.check(S.isPattern(/^[a-f0-9]{64}$/))
const common = { runId: S.NonEmptyString, model: RehearsalModel }
const isCapture = S.is(S.Struct({ ...common, logicalName, operation: S.Literal("capture"), sourceObjectId: digest }))
const isRestore = S.is(
  S.Struct({ ...common, logicalName, operation: S.Literal("restore"), schemaSha256: digest, capsuleSha256: digest })
)
const isIdentify = S.is(
  S.Struct({
    ...common,
    operation: S.Literal("identify"),
    names: S.Array(logicalName).check(S.isMinLength(1), S.isMaxLength(128))
  })
)

interface SnapshotObject {
  captureRehearsal(request: { scope: RehearsalScope; token: string }): Promise<RehearsalCaptureReceipt>
  restoreRehearsal(request: {
    scope: RehearsalScope
    token: string
    envelope: string
    schemaSha256: string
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

class WorkflowRefused extends S.TaggedError<WorkflowRefused, { readonly brand: unique symbol }>(
  $I.id("RehearsalWorkflowRefused")
)(
  "RehearsalWorkflowRefused",
  { message: S.String.annotateKey({ description: "A refusal that names no object data." }) },
  { description: "The operator Workflow refused a request outside the active rehearsal run." }
) {}

const refused = (message: string) => WorkflowRefused.make({ message }).pipe(Effect.fail, Effect.runPromise)

const activeRun = (env: OperatorBindings, role: OperatorBindings["REHEARSAL_ROLE"], runId: string) =>
  env.REHEARSAL_ROLE === role &&
  env.REHEARSAL_RUN_ID === runId &&
  DateTime.toEpochMillis(DateTime.nowUnsafe()) < Number(env.REHEARSAL_EXPIRES_AT) &&
  Number.isSafeInteger(Number(env.REHEARSAL_EXPIRES_AT))

const address = (env: OperatorBindings, request: RehearsalScope) => {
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
}

/** Reads one inventoried, named source object. Only its ciphertext and verification metadata leave the object. */
export class CaptureStagingObject extends WorkflowEntrypoint<OperatorBindings, unknown> {
  override run(event: Readonly<WorkflowEvent<unknown>>, step: WorkflowStep) {
    // idFromName derives the provider ID without opening, creating, or waking the object.
    // Resolve candidates privately, then reconcile them against the paginated source inventory.
    const request = event.payload
    if (isIdentify(request) && activeRun(this.env, "source", request.runId)) {
      const namespace = this.env[request.model]
      return Promise.resolve({ ids: A.map(request.names, (name) => namespace.idFromName(name).toString()) })
    }
    if (!isCapture(request) || !activeRun(this.env, "source", request.runId)) {
      return refused("Source operation requires a valid inventory request for the active run.")
    }
    const target = address(this.env, request)
    if (target.binding.objectId !== request.sourceObjectId) {
      return refused("The source name must derive the inventoried physical object ID in this run.")
    }
    const capsules = this.env.REHEARSAL_CAPSULES
    return step.do("Capture inventoried object", () =>
      Effect.runPromise(
        Effect.gen(function* () {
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
  }
}

/** Restores one authenticated capsule into the isolated namespace, after independent schema approval. */
export class RestoreStagingObject extends WorkflowEntrypoint<DestinationBindings, unknown> {
  override run(event: Readonly<WorkflowEvent<unknown>>, step: WorkflowStep): Promise<RehearsalRestoreReceipt> {
    const request = event.payload
    if (!isRestore(request) || !activeRun(this.env, "destination", request.runId)) {
      return refused("Restore requires a valid isolated operation for the active run.")
    }
    const target = address(this.env, request)
    const approved =
      this.env[request.model === "Catalog" ? "CATALOG_REVIEWED_SCHEMA_DIGESTS" : "USAGE_REVIEWED_SCHEMA_DIGESTS"]
    if (!A.contains(Str.split(approved, ","), request.schemaSha256)) {
      return refused("The schema digest needs independent approval.")
    }
    const capsules = this.env.REHEARSAL_CAPSULES
    return step.do<RehearsalRestoreReceipt>("Restore and verify isolated object", () =>
      Effect.runPromise(
        Effect.gen(function* () {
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
  }
}
