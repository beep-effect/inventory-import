/** Runs the operator's capture and restore Workflows in workerd, from the payload to its receipt or refusal. */

import { URL, fileURLToPath } from "node:url"

import { expect, it } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import type * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"

import type { D1Database, DurableObjectNamespace, Workflow } from "@cloudflare/workers-types"
import type { TestHarnessOptions, WorkerHandle } from "wrangler"
import { createTestHarness } from "wrangler"

import { readCapsule, storeCapsule } from "../src/internal/rehearsalCapsules.ts"
import type { CatalogRehearsalTarget } from "../src/internal/rehearsalEntrypoints.ts"
import type { "Catalog.Domain" as CatalogSource } from "../src/internal/rehearsalSource.ts"
import type { RehearsalSourceFixture } from "./fixtures/RehearsalSourceWorker.ts"

const sha256 = S.String.check(S.isPattern(/^[a-f0-9]{64}$/))

/** The digests a capture receipt hands the operator, which a restore request names. */
class CaptureReceipt extends S.Opaque<CaptureReceipt, { readonly brand: unique symbol }>()(
  S.Struct({
    schemaSha256: sha256.pipe(S.annotateKey({ description: "The schema fingerprint a reviewer approves" })),
    capsuleSha256: sha256.pipe(S.annotateKey({ description: "The ciphertext's digest in the source buffer" }))
  }).annotate({ description: "The digests of one capture receipt" })
) {}

type Introspector = Awaited<ReturnType<WorkerHandle["introspectWorkflowInstance"]>>
type WorkerInput = TestHarnessOptions["workers"][number]

const fixture = fileURLToPath(new URL("./fixtures/RehearsalWorkflowWorker.ts", import.meta.url))
const artifact = fileURLToPath(new URL("./fixtures/RehearsalSourceWorker.ts", import.meta.url))
const sourceRefusal = "Source operation requires a valid inventory request for the active run."
const restoreRefusal = "Restore requires a valid isolated operation for the active run."
const approvalRefusal = "The schema digest needs independent approval."
const capsuleTable =
  "CREATE TABLE rehearsal_capsule(digest TEXT NOT NULL, part INTEGER NOT NULL, payload TEXT NOT NULL, PRIMARY KEY(digest,part))"

/** One operator deployment: the fixture Worker with both Workflows, its two model objects and its transfer buffer. */
const operator = (input: {
  readonly name: string
  readonly databaseId: string
  readonly objects: readonly [catalog: string, usage: string]
  readonly vars: R.ReadonlyRecord<string, string>
}): WorkerInput => ({
  config: {
    name: input.name,
    main: fixture,
    compatibility_date: "2026-11-27",
    alias: { "./rehearsalSourceArtifact.ts": artifact },
    vars: { ...input.vars, REHEARSAL_WORKER_NAME: input.name },
    durable_objects: {
      bindings: [
        { name: "Catalog", class_name: input.objects[0] },
        { name: "Usage", class_name: input.objects[1] }
      ]
    },
    migrations: [{ tag: "fixture", new_sqlite_classes: [input.objects[0], input.objects[1]] }],
    d1_databases: [{ binding: "REHEARSAL_CAPSULES", database_name: input.name, database_id: input.databaseId }],
    workflows: [
      { binding: "CAPTURE", name: `${input.name}-capture`, class_name: "CaptureStagingObject" },
      { binding: "RESTORE", name: `${input.name}-restore`, class_name: "RestoreStagingObject" }
    ]
  }
})

/** Starts one instance under introspection, with any step retry undelayed, and hands back its introspector. */
const start = Effect.fnUntraced(function* ({
  id,
  introspect,
  params,
  workflow
}: {
  readonly introspect: (id: string) => ReturnType<WorkerHandle["introspectWorkflowInstance"]>
  readonly workflow: Workflow
  readonly id: string
  readonly params: unknown
}): Effect.fn.Return<Introspector> {
  const instance = yield* Effect.promise(() => introspect(id))
  yield* Effect.promise(() => instance.modify((modifier) => modifier.disableRetryDelays()))
  yield* Effect.promise(() => workflow.create({ id, params }))
  return instance
})

/** What the operator reads from a completed instance. */
const receipt = Effect.fnUntraced(function* (instance: Introspector): Effect.fn.Return<unknown> {
  yield* Effect.promise(() => instance.waitForStatus("complete"))
  return yield* Effect.promise(() => instance.getOutput())
})

/** The message the operator reads from an instance that errored. */
const refusal = Effect.fnUntraced(function* (instance: Introspector): Effect.fn.Return<string> {
  yield* Effect.promise(() => instance.waitForStatus("errored"))
  const error = yield* Effect.promise(() => instance.getError())
  return error.message
})

it.effect(
  "captures an inventoried object into the source buffer, restores it in the isolated account and refuses the rest",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const accountId = "0123456789abcdef0123456789abcdef"
    const runId = "rehearsal-0d1f5e2a"
    const expiresAt = DateTime.toEpochMillis(DateTime.nowUnsafe()) + 300_000
    const alarmMs = expiresAt + 30_000
    const logicalName = "CatalogFixture/key"
    const run = {
      REHEARSAL_ACCOUNT_ID: accountId,
      REHEARSAL_RUN_ID: runId,
      REHEARSAL_EXPIRES_AT: String(expiresAt),
      REHEARSAL_ENCRYPTION_SECRET: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"
    }
    const sourceVars = {
      ...run,
      REHEARSAL_ROLE: "source",
      REHEARSAL_AUTHORIZATION_SECRET: "AQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQE"
    }
    const sourceObjects = ["Catalog.Domain", "Usage.Domain"] as const
    const source = yield* Effect.acquireRelease(
      Effect.sync(() =>
        createTestHarness({
          workers: [
            operator({
              name: "rehearsal-source",
              databaseId: "5f0b8a54-61f2-4c1e-9a43-2d7c0f1e8b10",
              objects: sourceObjects,
              vars: sourceVars
            }),
            // The same deployment once its run has expired: thirteen digits, long past.
            operator({
              name: "rehearsal-expired",
              databaseId: "8c3e2d71-0b9a-4f56-8e21-7a4d6c9b0f32",
              objects: sourceObjects,
              vars: { ...sourceVars, REHEARSAL_EXPIRES_AT: "1000000000000" }
            })
          ]
        })
      ),
      (harness) => Effect.promise(() => harness.close())
    )
    yield* Effect.promise(() => source.listen())
    const sourceWorker = source.getWorker<{
      readonly Catalog: DurableObjectNamespace<InstanceType<typeof CatalogSource> & RehearsalSourceFixture>
      readonly REHEARSAL_CAPSULES: D1Database
      readonly CAPTURE: Workflow
      readonly RESTORE: Workflow
    }>("rehearsal-source")
    const sourceEnv = yield* Effect.promise(() => sourceWorker.getEnv())
    const sourceCapture = (id: string) => (params: unknown) =>
      start({
        introspect: (name) => sourceWorker.introspectWorkflowInstance("CAPTURE", name),
        workflow: sourceEnv.CAPTURE,
        id,
        params
      })
    yield* Effect.promise(() => sourceEnv.REHEARSAL_CAPSULES.exec(capsuleTable))
    const seeded = yield* Effect.promise(() => sourceEnv.Catalog.getByName(logicalName).seedFixture(alarmMs))
    expect(seeded).toBe("ready")
    const sourceObjectId = sourceEnv.Catalog.idFromName(logicalName).toString()
    const otherObjectId = sourceEnv.Catalog.idFromName("CatalogFixture/other").toString()
    const capture = { runId, model: "Catalog", logicalName, operation: "capture", sourceObjectId } as const

    // Identify resolves names to object IDs for the active run without waking either object.
    const identified = yield* sourceCapture("identify")({
      runId,
      model: "Catalog",
      operation: "identify",
      names: [logicalName, "CatalogFixture/other"]
    }).pipe(Effect.flatMap(receipt))
    expect(identified).toEqual({ ids: [sourceObjectId, otherObjectId] })

    // Each request outside the active run, or naming another object, is refused before any step.
    const identifyOtherRun = yield* sourceCapture("identify-other-run")({
      runId: "rehearsal-other",
      model: "Catalog",
      operation: "identify",
      names: [logicalName]
    }).pipe(Effect.flatMap(refusal))
    expect(identifyOtherRun).toContain(sourceRefusal)
    const malformed = yield* sourceCapture("malformed")({ ...capture, sourceObjectId: "not-a-digest" }).pipe(
      Effect.flatMap(refusal)
    )
    expect(malformed).toContain(sourceRefusal)
    const otherRun = yield* sourceCapture("capture-other-run")({ ...capture, runId: "rehearsal-other" }).pipe(
      Effect.flatMap(refusal)
    )
    expect(otherRun).toContain(sourceRefusal)
    const otherObject = yield* sourceCapture("capture-other-object")({
      ...capture,
      sourceObjectId: otherObjectId
    }).pipe(Effect.flatMap(refusal))
    expect(otherObject).toContain("The source name must derive the inventoried physical object ID in this run.")

    // The accepted capture returns the receipt without the ciphertext, which waits in the source buffer.
    const captured = yield* sourceCapture("capture")(capture).pipe(Effect.flatMap(receipt))
    expect(captured).toEqual({
      bookmark: "fixture-bookmark",
      schemaSha256: expect.stringMatching(/^[a-f0-9]{64}$/),
      nativeAlarmMs: alarmMs,
      counts: { kvEntries: 1, sqlRows: 1, sqlTables: 1 },
      capsuleSha256: expect.stringMatching(/^[a-f0-9]{64}$/),
      parts: 1
    })
    const { capsuleSha256, schemaSha256 } = yield* S.decodeUnknownEffect(CaptureReceipt)(captured).pipe(Effect.orDie)
    const envelope = yield* readCapsule(sourceEnv.REHEARSAL_CAPSULES, capsuleSha256).pipe(Effect.orDie)
    expect(envelope).not.toContain("portable")
    const restore = { runId, model: "Catalog", logicalName, operation: "restore", schemaSha256, capsuleSha256 } as const

    // The source deployment refuses a restore: its role is not the destination.
    const restoreAtSource = yield* start({
      introspect: (name) => sourceWorker.introspectWorkflowInstance("RESTORE", name),
      workflow: sourceEnv.RESTORE,
      id: "restore-at-source",
      params: restore
    }).pipe(Effect.flatMap(refusal))
    expect(restoreAtSource).toContain(restoreRefusal)

    // An expired run identifies nothing, and its capture stops inside the step before reading or storing anything.
    const expiredWorker = source.getWorker<{
      readonly Catalog: DurableObjectNamespace<InstanceType<typeof CatalogSource> & RehearsalSourceFixture>
      readonly REHEARSAL_CAPSULES: D1Database
      readonly CAPTURE: Workflow
    }>("rehearsal-expired")
    const expiredEnv = yield* Effect.promise(() => expiredWorker.getEnv())
    const expiredCapture = (id: string) => (params: unknown) =>
      start({
        introspect: (name) => expiredWorker.introspectWorkflowInstance("CAPTURE", name),
        workflow: expiredEnv.CAPTURE,
        id,
        params
      })
    yield* Effect.promise(() => expiredEnv.REHEARSAL_CAPSULES.exec(capsuleTable))
    const expiredIdentify = yield* expiredCapture("identify")({
      runId,
      model: "Catalog",
      operation: "identify",
      names: [logicalName]
    }).pipe(Effect.flatMap(refusal))
    expect(expiredIdentify).toContain(sourceRefusal)
    const expiredObjectId = expiredEnv.Catalog.idFromName(logicalName).toString()
    yield* expiredCapture("capture")({ ...capture, sourceObjectId: expiredObjectId }).pipe(Effect.flatMap(refusal))
    const expiredParts = yield* Effect.promise(() =>
      expiredEnv.REHEARSAL_CAPSULES.prepare("SELECT COUNT(*) AS parts FROM rehearsal_capsule").first<number>("parts")
    )
    expect(expiredParts).toBe(0)

    // The isolated account: its own authorization key and buffer, and an independently approved Catalog schema.
    const target = yield* Effect.acquireRelease(
      Effect.sync(() =>
        createTestHarness({
          workers: [
            operator({
              name: "rehearsal-target",
              databaseId: "1e7a9c40-3b85-4d2f-a6c1-9f0e4b2d7a58",
              objects: ["CatalogRehearsalTarget", "UsageRehearsalTarget"],
              vars: {
                ...run,
                REHEARSAL_ROLE: "destination",
                REHEARSAL_AUTHORIZATION_SECRET: "AgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgI",
                CATALOG_REVIEWED_SCHEMA_DIGESTS: `${Str.repeat("0", 64)},${schemaSha256}`,
                USAGE_REVIEWED_SCHEMA_DIGESTS: Str.repeat("0", 64)
              }
            })
          ]
        })
      ),
      (harness) => Effect.promise(() => harness.close())
    )
    yield* Effect.promise(() => target.listen())
    const targetWorker = target.getWorker<{
      readonly Catalog: DurableObjectNamespace<CatalogRehearsalTarget>
      readonly REHEARSAL_CAPSULES: D1Database
      readonly CAPTURE: Workflow
      readonly RESTORE: Workflow
    }>("rehearsal-target")
    const targetEnv = yield* Effect.promise(() => targetWorker.getEnv())
    const targetRestore = (id: string) => (params: unknown) =>
      start({
        introspect: (name) => targetWorker.introspectWorkflowInstance("RESTORE", name),
        workflow: targetEnv.RESTORE,
        id,
        params
      })
    // The operator carries the ciphertext between the two accounts' buffers.
    yield* Effect.promise(() => targetEnv.REHEARSAL_CAPSULES.exec(capsuleTable))
    const carried = yield* storeCapsule(targetEnv.REHEARSAL_CAPSULES, envelope).pipe(Effect.orDie)
    expect(carried.capsuleSha256).toBe(capsuleSha256)

    // The destination deployment refuses a capture: its role is not the source.
    const captureAtTarget = yield* start({
      introspect: (name) => targetWorker.introspectWorkflowInstance("CAPTURE", name),
      workflow: targetEnv.CAPTURE,
      id: "capture-at-target",
      params: { ...capture, sourceObjectId: targetEnv.Catalog.idFromName(logicalName).toString() }
    }).pipe(Effect.flatMap(refusal))
    expect(captureAtTarget).toContain(sourceRefusal)

    // A restore that is malformed, of another run, or under a schema digest not approved for its model is refused.
    const restoreMalformed = yield* targetRestore("malformed")({ ...restore, operation: "capture" }).pipe(
      Effect.flatMap(refusal)
    )
    expect(restoreMalformed).toContain(restoreRefusal)
    const restoreOtherRun = yield* targetRestore("restore-other-run")({ ...restore, runId: "rehearsal-other" }).pipe(
      Effect.flatMap(refusal)
    )
    expect(restoreOtherRun).toContain(restoreRefusal)
    const unapprovedCatalog = yield* targetRestore("unapproved-catalog")({
      ...restore,
      schemaSha256: Str.repeat("e", 64)
    }).pipe(Effect.flatMap(refusal))
    expect(unapprovedCatalog).toContain(approvalRefusal)
    const unapprovedUsage = yield* targetRestore("unapproved-usage")({
      ...restore,
      model: "Usage",
      logicalName: "UsageFixture/key"
    }).pipe(Effect.flatMap(refusal))
    expect(unapprovedUsage).toContain(approvalRefusal)

    // The accepted restore returns the destination object's verified receipt.
    const restored = yield* targetRestore("restore")(restore).pipe(Effect.flatMap(receipt))
    expect(restored).toEqual({
      disposition: "restored",
      readback: "verified",
      targetNativeAlarmMs: null,
      counts: { kvEntries: 1, sqlRows: 1, sqlTables: 1 }
    })
  }, Effect.scoped)
)
