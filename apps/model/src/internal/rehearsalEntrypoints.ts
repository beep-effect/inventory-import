/**
 * Private Durable Object RPC for an explicitly deployed snapshot rehearsal. The source overlay extends the generated
 * model classes. Independent destination classes use the same storage protocol without starting the model runtime.
 * @packageDocumentation
 */

import type { DurableObject } from "cloudflare:workers"

import * as Effect from "effect/Effect"

import type { RehearsalBinding, RehearsalRun, RehearsalScope } from "./rehearsalEnvelope.ts"
import { openRehearsalSnapshot, sealRehearsalSnapshot, verifyRehearsalRequest } from "./rehearsalEnvelope.ts"
import { capture, restore, schemaSha256, storageCounts } from "./rehearsalStorage.ts"

/** Deployment-local settings for one expiring rehearsal. The authorization key is different on each side.
 * @category models
 */
export interface RehearsalBindings {
  readonly REHEARSAL_ROLE?: string
  readonly REHEARSAL_ACCOUNT_ID?: string
  readonly REHEARSAL_WORKER_NAME?: string
  readonly REHEARSAL_RUN_ID?: string
  readonly REHEARSAL_EXPIRES_AT?: string
  readonly REHEARSAL_ENCRYPTION_SECRET?: string
  readonly REHEARSAL_AUTHORIZATION_SECRET?: string
}

/** The operator's permit for one source object.
 * @category models
 */
export type RehearsalCaptureRequest = {
  readonly scope: RehearsalScope
  readonly token: string
}

/** The operator's permit for one destination object, encrypted artifact, and independently reviewed schema.
 * @category models
 */
export type RehearsalRestoreRequest = RehearsalCaptureRequest & {
  readonly envelope: string
  readonly schemaSha256: string
}

/** Metadata about a capture, alongside the encrypted object contents.
 * @category models
 */
export type RehearsalCaptureReceipt = {
  readonly envelope: string
  readonly bookmark: string
  readonly schemaSha256: string
  readonly nativeAlarmMs: number | null
  readonly counts: ReturnType<typeof storageCounts>
}

/** The result of verifying what was written into the isolated destination.
 * @category models
 */
export type RehearsalRestoreReceipt = Effect.Success<ReturnType<typeof restore>> & {
  readonly readback: "verified"
  readonly targetNativeAlarmMs: null
}

const configuredRun = (env: RehearsalBindings): RehearsalRun | undefined => {
  const {
    REHEARSAL_AUTHORIZATION_SECRET: authorizationSecret,
    REHEARSAL_ENCRYPTION_SECRET: secret,
    REHEARSAL_EXPIRES_AT: expiry,
    REHEARSAL_RUN_ID: runId
  } = env
  if (
    typeof runId !== "string" ||
    typeof expiry !== "string" ||
    !/^[1-9][0-9]{12}$/.test(expiry) ||
    typeof authorizationSecret !== "string" ||
    typeof secret !== "string" ||
    secret === authorizationSecret ||
    !/^[A-Za-z0-9_-]{42}[AEIMQUYcgkosw048]$/.test(secret)
  ) {
    return undefined
  }
  return { authorizationSecret, expiresAt: Number(expiry), runId, secret }
}

const authorization = (input: {
  readonly role: "source" | "destination"
  readonly model: RehearsalScope["model"]
  readonly scope: RehearsalScope
  readonly ctx: DurableObjectState
  readonly env: RehearsalBindings
}): { readonly run: RehearsalRun; readonly binding: RehearsalBinding } | undefined => {
  const { ctx, env, model, role, scope } = input
  const { REHEARSAL_ACCOUNT_ID: accountId, REHEARSAL_WORKER_NAME: workerName } = env
  const run = configuredRun(env)
  if (
    run === undefined ||
    env.REHEARSAL_ROLE !== role ||
    scope?.model !== model ||
    typeof ctx.id.name !== "string" ||
    ctx.id.name !== scope.logicalName ||
    run.runId !== scope.runId ||
    typeof accountId !== "string" ||
    typeof workerName !== "string"
  ) {
    return undefined
  }
  return { run, binding: { accountId, workerName, objectId: ctx.id.toString() } }
}

type NativeModelClass = abstract new (
  ctx: DurableObjectState,
  env: RehearsalBindings
) => DurableObject<RehearsalBindings>
type CaptureClass<Base extends NativeModelClass, Source extends DurableObject<RehearsalBindings>> = Base &
  (new (ctx: DurableObjectState, env: RehearsalBindings) => InstanceType<Base> & Source)

/** Adds a native capture RPC to one generated model export. The base bridge still dispatches model methods and events.
 * @category constructors
 */
export const withRehearsalCapture = <Base extends NativeModelClass>(input: {
  readonly base: Base
  readonly model: RehearsalScope["model"]
}) => {
  const { model } = input
  const base: NativeModelClass = input.base
  class RehearsalSource extends base {
    captureRehearsal(request: RehearsalCaptureRequest): Promise<RehearsalCaptureReceipt> {
      const scope = request?.scope
      const access = authorization({ role: "source", model, scope, ctx: this.ctx, env: this.env })
      if (access === undefined) return Promise.reject(new Error("Rehearsal capture refused"))
      const { run, binding } = access
      return Effect.runPromise(verifyRehearsalRequest(run, scope, { operation: "capture", binding }, request.token))
        .catch(() => Promise.reject(new Error("Rehearsal capture refused")))
        .then(() => Effect.runPromise(capture(this.ctx.storage)).catch(() => undefined))
        .then((snapshot) =>
          snapshot === undefined
            ? Promise.reject(new Error("Rehearsal capture failed"))
            : Promise.all([
                Effect.runPromise(sealRehearsalSnapshot(run, scope, snapshot)),
                Effect.runPromise(schemaSha256(snapshot.schema))
              ])
                .then(([envelope, digest]) => ({
                  envelope,
                  bookmark: snapshot.bookmark,
                  schemaSha256: digest,
                  nativeAlarmMs: snapshot.nativeAlarmMs,
                  counts: storageCounts(snapshot)
                }))
                .catch(() => Promise.reject(new Error("Rehearsal capture failed")))
        )
    }
  }
  return RehearsalSource as CaptureClass<Base, RehearsalSource>
}

/** Verifies the exact restore permit before decoding the ciphertext, then imports into the inert object.
 * @category programs
 */
export const restoreRehearsalObject = (input: {
  readonly model: RehearsalScope["model"]
  readonly request: RehearsalRestoreRequest
  readonly ctx: DurableObjectState
  readonly env: RehearsalBindings
}): Promise<RehearsalRestoreReceipt> => {
  const { ctx, env, model, request } = input
  const scope = request?.scope
  const access = authorization({ role: "destination", model, scope, ctx, env })
  if (access === undefined) return Promise.reject(new Error("Rehearsal restore refused"))
  const { run, binding } = access
  return Effect.runPromise(
    verifyRehearsalRequest(
      run,
      scope,
      { operation: "restore", binding, envelope: request.envelope, schemaSha256: request.schemaSha256 },
      request.token
    )
  )
    .then(() => Effect.runPromise(openRehearsalSnapshot(run, scope, request.envelope)))
    .catch(() => Promise.reject(new Error("Rehearsal restore refused")))
    .then((snapshot) =>
      ctx.blockConcurrencyWhile(() =>
        Effect.runPromise(restore(ctx.storage, snapshot, request.schemaSha256)).catch(() => undefined)
      )
    )
    .then((receipt): Promise<RehearsalRestoreReceipt> => {
      if (receipt === undefined) return Promise.reject(new Error("Rehearsal restore failed"))
      return ctx.storage
        .getAlarm()
        .then<RehearsalRestoreReceipt>((alarm) =>
          alarm === null
            ? { ...receipt, readback: "verified", targetNativeAlarmMs: null }
            : Promise.reject(new Error("Rehearsal restore failed"))
        )
    })
}
