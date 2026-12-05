/**
 * Private Durable Object RPC for an explicitly deployed snapshot rehearsal. The source overlay extends the generated
 * model classes. Independent destination classes use the same storage protocol without starting the model runtime.
 * Each RPC is one Effect, run as the Promise the Durable Object runtime awaits.
 *
 * @packageDocumentation
 */

import { DurableObject } from "cloudflare:workers"

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"

import { $I } from "./identity.ts"
import type { RehearsalBinding, RehearsalModel, RehearsalRun, RehearsalScope } from "./rehearsalEnvelope.ts"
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

/** What a caller of the RPC learns: refused or failed, and never why. */
class RehearsalEntrypointRefused extends S.TaggedError<RehearsalEntrypointRefused, { readonly brand: unique symbol }>(
  $I.id("RehearsalEntrypointRefused")
)(
  "RehearsalEntrypointRefused",
  { message: S.String.annotateKey({ description: "Refused or failed, naming no permit, key or stored data." }) },
  { description: "A rehearsal RPC was refused or failed." }
) {}

const refusal = (message: string) => Effect.fail(RehearsalEntrypointRefused.make({ message }))

const expiryPattern = /^[1-9][0-9]{12}$/
const encryptionSecretPattern = /^[A-Za-z0-9_-]{42}[AEIMQUYcgkosw048]$/

/** An expiry is epoch milliseconds written as thirteen digits. */
const isExpiry = (expiry: string | undefined): expiry is string => P.isString(expiry) && expiryPattern.test(expiry)

/** The encryption secret is a 256-bit base64url key, never the authorization key. */
const isEncryptionSecret: {
  (authorizationSecret: string): (secret: string) => boolean
  (secret: string, authorizationSecret: string): boolean
} = dual(
  2,
  (secret: string, authorizationSecret: string): boolean =>
    secret !== authorizationSecret && encryptionSecretPattern.test(secret)
)

const configuredRun = (env: RehearsalBindings): O.Option<RehearsalRun> => {
  const {
    REHEARSAL_AUTHORIZATION_SECRET: authorizationSecret,
    REHEARSAL_ENCRYPTION_SECRET: secret,
    REHEARSAL_EXPIRES_AT: expiry,
    REHEARSAL_RUN_ID: runId
  } = env
  if (
    !P.isString(runId) ||
    !isExpiry(expiry) ||
    !P.isString(authorizationSecret) ||
    !P.isString(secret) ||
    !isEncryptionSecret(secret, authorizationSecret)
  ) {
    return O.none()
  }
  return O.some({ authorizationSecret, expiresAt: Number(expiry), runId, secret })
}

interface AuthorizationInput {
  readonly role: "source" | "destination"
  readonly model: RehearsalModel
  readonly scope: RehearsalScope
  readonly ctx: DurableObjectState
  readonly env: RehearsalBindings
}

/** The deployment, the permit's scope and the object it reached all name this run's object. */
const scopeMatches: {
  (run: RehearsalRun): (input: AuthorizationInput) => boolean
  (input: AuthorizationInput, run: RehearsalRun): boolean
} = dual(2, (input: AuthorizationInput, run: RehearsalRun): boolean => {
  const { ctx, env, model, role, scope } = input
  return (
    env.REHEARSAL_ROLE === role &&
    scope?.model === model &&
    P.isString(ctx.id.name) &&
    ctx.id.name === scope.logicalName &&
    run.runId === scope.runId
  )
})

/** The account, Worker and object this deployment binds a permit to. */
const deployedBinding = (input: AuthorizationInput): O.Option<RehearsalBinding> => {
  const { REHEARSAL_ACCOUNT_ID: accountId, REHEARSAL_WORKER_NAME: workerName } = input.env
  return P.isString(accountId) && P.isString(workerName)
    ? O.some({ accountId, workerName, objectId: input.ctx.id.toString() })
    : O.none()
}

const authorization = (
  input: AuthorizationInput
): O.Option<{ readonly run: RehearsalRun; readonly binding: RehearsalBinding }> =>
  O.flatMap(configuredRun(input.env), (run) =>
    scopeMatches(input, run) ? O.map(deployedBinding(input), (binding) => ({ run, binding })) : O.none()
  )

type NativeModelClass = abstract new (
  ctx: DurableObjectState,
  env: RehearsalBindings
) => DurableObject<RehearsalBindings>

/** The capture RPC the source overlay adds to a generated model class. */
interface RehearsalCaptureSource {
  captureRehearsal(request: RehearsalCaptureRequest): Promise<RehearsalCaptureReceipt>
}

type CaptureClass<Base extends NativeModelClass> = Base &
  (new (ctx: DurableObjectState, env: RehearsalBindings) => InstanceType<Base> & RehearsalCaptureSource)

/** Seal one source object's storage for a verified capture permit. */
const captureObject = Effect.fn("Rehearsal.captureObject")(function* (input: {
  readonly model: RehearsalModel
  readonly request: RehearsalCaptureRequest
  readonly ctx: DurableObjectState
  readonly env: RehearsalBindings
}): Effect.fn.Return<RehearsalCaptureReceipt, RehearsalEntrypointRefused> {
  const { ctx, env, model, request } = input
  const scope = request?.scope
  const { run, binding } = yield* Effect.fromOption(authorization({ role: "source", model, scope, ctx, env }), () =>
    RehearsalEntrypointRefused.make({ message: "Rehearsal capture refused" })
  )
  yield* verifyRehearsalRequest(run, scope, { operation: "capture", binding }, request.token).pipe(
    Effect.catchCause(() => refusal("Rehearsal capture refused"))
  )
  const snapshot = yield* capture(ctx.storage).pipe(Effect.catchCause(() => refusal("Rehearsal capture failed")))
  const [envelope, digest] = yield* Effect.all(
    [sealRehearsalSnapshot(run, scope, snapshot), schemaSha256(snapshot.schema)],
    { concurrency: "unbounded" }
  ).pipe(Effect.catchCause(() => refusal("Rehearsal capture failed")))
  return {
    envelope,
    bookmark: snapshot.bookmark,
    schemaSha256: digest,
    nativeAlarmMs: snapshot.nativeAlarmMs,
    counts: storageCounts(snapshot)
  }
})

/** Adds a native capture RPC to one generated model export. The base bridge still dispatches model methods and events.
 * @category constructors
 */
export function withRehearsalCapture<Base extends NativeModelClass>(input: {
  readonly base: Base
  readonly model: RehearsalModel
}): CaptureClass<Base>
export function withRehearsalCapture(input: {
  readonly base: NativeModelClass
  readonly model: RehearsalModel
}): NativeModelClass {
  const { base, model } = input
  class RehearsalSource extends base implements RehearsalCaptureSource {
    captureRehearsal(request: RehearsalCaptureRequest): Promise<RehearsalCaptureReceipt> {
      return Effect.runPromise(captureObject({ model, request, ctx: this.ctx, env: this.env }))
    }
  }
  return RehearsalSource
}

/** Verify the exact restore permit before decoding the ciphertext, then import into the inert object. */
const restoreObject = Effect.fn("Rehearsal.restoreObject")(function* (input: {
  readonly model: RehearsalModel
  readonly request: RehearsalRestoreRequest
  readonly ctx: DurableObjectState
  readonly env: RehearsalBindings
}): Effect.fn.Return<RehearsalRestoreReceipt, RehearsalEntrypointRefused> {
  const { ctx, env, model, request } = input
  const scope = request?.scope
  const { run, binding } = yield* Effect.fromOption(
    authorization({ role: "destination", model, scope, ctx, env }),
    () => RehearsalEntrypointRefused.make({ message: "Rehearsal restore refused" })
  )
  const snapshot = yield* verifyRehearsalRequest(
    run,
    scope,
    { operation: "restore", binding, envelope: request.envelope, schemaSha256: request.schemaSha256 },
    request.token
  ).pipe(
    Effect.flatMap(() => openRehearsalSnapshot(run, scope, request.envelope)),
    Effect.catchCause(() => refusal("Rehearsal restore refused"))
  )
  // The callback always settles normally: a rejection there would reset the object.
  const services = yield* Effect.context<never>()
  const outcome = yield* Effect.promise(() =>
    ctx.blockConcurrencyWhile(() =>
      Effect.runPromiseExitWith(services)(restore(ctx.storage, snapshot, request.schemaSha256))
    )
  )
  const receipt = yield* outcome.pipe(Effect.catchCause(() => refusal("Rehearsal restore failed")))
  const alarm = yield* Effect.promise(() => ctx.storage.getAlarm())
  if (P.isNotNull(alarm)) return yield* refusal("Rehearsal restore failed")
  const verified: RehearsalRestoreReceipt = { ...receipt, readback: "verified", targetNativeAlarmMs: null }
  return verified
})

/** The isolated catalog restore object.
 * @category services
 */
export class CatalogRehearsalTarget extends DurableObject<RehearsalBindings> {
  restoreRehearsal(request: RehearsalRestoreRequest): Promise<RehearsalRestoreReceipt> {
    return Effect.runPromise(restoreObject({ model: "Catalog", request, ctx: this.ctx, env: this.env }))
  }
}

/** The isolated usage restore object.
 * @category services
 */
export class UsageRehearsalTarget extends DurableObject<RehearsalBindings> {
  restoreRehearsal(request: RehearsalRestoreRequest): Promise<RehearsalRestoreReceipt> {
    return Effect.runPromise(restoreObject({ model: "Usage", request, ctx: this.ctx, env: this.env }))
  }
}
