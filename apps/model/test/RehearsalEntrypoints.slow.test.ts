/** Proves the private snapshot and restore entrypoints against isolated SQLite Durable Objects in workerd. */

import { URL, fileURLToPath } from "node:url"

import { expect, it } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import type * as Scope from "effect/Scope"

import type { DurableObjectNamespace } from "@cloudflare/workers-types"
import { createTestHarness } from "wrangler"

import type { CatalogRehearsalTarget, UsageRehearsalTarget } from "../src/internal/rehearsalDestination.ts"
import type { RehearsalScope } from "../src/internal/rehearsalEnvelope.ts"
import { signRehearsalRequest } from "../src/internal/rehearsalEnvelope.ts"
import type {
  "Catalog.Domain" as CatalogSource,
  "Usage.Domain" as UsageSource
} from "../src/internal/rehearsalSource.ts"
import type { OriginalMaintenance, RehearsalSourceFixture } from "./fixtures/RehearsalSourceWorker.ts"

it.effect(
  "captures encrypted data through the original named export and verifies restore in a separate inert object",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const accountId = "0123456789abcdef0123456789abcdef"
    const runId = "rehearsal-56cbf33c"
    const expiresAt = DateTime.toEpochMillis(DateTime.nowUnsafe()) + 300_000
    const alarmMs = expiresAt + 30_000
    const secret = "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"
    const sourceRun = {
      runId,
      expiresAt,
      authorizationSecret: "AQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQE"
    }
    const targetRun = {
      runId,
      expiresAt,
      authorizationSecret: "AgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgI"
    }
    const sourceName = "rehearsal-source"
    const targetName = "rehearsal-target"
    const settings = {
      REHEARSAL_ACCOUNT_ID: accountId,
      REHEARSAL_RUN_ID: runId,
      REHEARSAL_EXPIRES_AT: String(expiresAt),
      REHEARSAL_ENCRYPTION_SECRET: secret
    }
    const harness = yield* Effect.acquireRelease(
      Effect.sync(() =>
        createTestHarness({
          workers: [
            {
              config: {
                name: sourceName,
                main: fileURLToPath(new URL("../src/internal/rehearsalSource.ts", import.meta.url)),
                compatibility_date: "2026-11-27",
                alias: {
                  "./rehearsalSourceArtifact.ts": fileURLToPath(
                    new URL("./fixtures/RehearsalSourceWorker.ts", import.meta.url)
                  )
                },
                vars: {
                  ...settings,
                  REHEARSAL_ROLE: "source",
                  REHEARSAL_WORKER_NAME: sourceName,
                  REHEARSAL_AUTHORIZATION_SECRET: sourceRun.authorizationSecret
                },
                durable_objects: {
                  bindings: [
                    { name: "Catalog", class_name: "Catalog.Domain" },
                    { name: "Usage", class_name: "Usage.Domain" },
                    { name: "Unrelated", class_name: "OriginalMaintenance" }
                  ]
                },
                migrations: [
                  { tag: "fixture", new_sqlite_classes: ["Catalog.Domain", "Usage.Domain", "OriginalMaintenance"] }
                ]
              }
            },
            {
              config: {
                name: targetName,
                main: fileURLToPath(new URL("../src/internal/rehearsalDestination.ts", import.meta.url)),
                compatibility_date: "2026-11-27",
                vars: {
                  ...settings,
                  REHEARSAL_ROLE: "destination",
                  REHEARSAL_WORKER_NAME: targetName,
                  REHEARSAL_AUTHORIZATION_SECRET: targetRun.authorizationSecret
                },
                durable_objects: {
                  bindings: [
                    { name: "Catalog", class_name: "CatalogRehearsalTarget" },
                    { name: "Usage", class_name: "UsageRehearsalTarget" }
                  ]
                },
                migrations: [{ tag: "fixture", new_sqlite_classes: ["CatalogRehearsalTarget", "UsageRehearsalTarget"] }]
              }
            }
          ]
        })
      ),
      (harness) => Effect.promise(() => harness.close())
    )
    yield* Effect.promise(() => harness.listen())
    const source = harness.getWorker<
      {
        readonly Catalog: DurableObjectNamespace<InstanceType<typeof CatalogSource> & RehearsalSourceFixture>
        readonly Usage: DurableObjectNamespace<InstanceType<typeof UsageSource> & RehearsalSourceFixture>
        readonly Unrelated: DurableObjectNamespace<OriginalMaintenance>
      },
      typeof import("./fixtures/RehearsalSourceWorker.ts")
    >(sourceName)
    const target = harness.getWorker<{
      readonly Catalog: DurableObjectNamespace<CatalogRehearsalTarget>
      readonly Usage: DurableObjectNamespace<UsageRehearsalTarget>
    }>(targetName)
    const originalDefault = yield* Effect.promise(() => source.getExport())
    const defaultReply = yield* Effect.promise(() => originalDefault.defaultFixture())
    expect(defaultReply).toBe("original default export")
    const originalBindings = yield* Effect.promise(() => source.getEnv())
    const namedReply = yield* Effect.promise(() => originalBindings.Unrelated.getByName("untouched").namedFixture())
    expect(namedReply).toBe("original named export")
    const catalogSource = originalBindings.Catalog
    const targetBindings = yield* Effect.promise(() => target.getEnv())
    const scope: RehearsalScope = { runId, model: "Catalog", logicalName: "CatalogFixture/key" }
    const sourceObject = catalogSource.getByName(scope.logicalName)
    const targetObject = targetBindings.Catalog.getByName(scope.logicalName)
    const seed = yield* Effect.promise(() => sourceObject.seedFixture(alarmMs))
    expect(seed).toBe("ready")
    const capturePermit = {
      operation: "capture",
      binding: { accountId, workerName: sourceName, objectId: sourceObject.id.toString() }
    } as const
    const captureToken = yield* Effect.promise(() => signRehearsalRequest(sourceRun, scope, capturePermit))
    const miswiredToken = yield* Effect.promise(() =>
      signRehearsalRequest(sourceRun, scope, {
        ...capturePermit,
        binding: { ...capturePermit.binding, objectId: targetObject.id.toString() }
      })
    )
    yield* Effect.promise(() =>
      expect(sourceObject.captureRehearsal({ scope, token: miswiredToken })).rejects.toThrow(
        "Rehearsal capture refused"
      )
    )
    yield* Effect.promise(() =>
      expect(
        catalogSource.getByName("CatalogFixture/wrong-name").captureRehearsal({ scope, token: captureToken })
      ).rejects.toThrow("Rehearsal capture refused")
    )
    const capture = yield* Effect.promise(() => sourceObject.captureRehearsal({ scope, token: captureToken }))
    expect(capture.nativeAlarmMs).toBe(alarmMs)
    expect(capture.counts).toEqual({ kvEntries: 1, sqlRows: 1, sqlTables: 1 })
    expect(capture.bookmark).toBe("fixture-bookmark")
    expect(capture.envelope).not.toContain("portable")
    const usageScope = { ...scope, model: "Usage", logicalName: "UsageFixture/key" } as const
    const usageObject = originalBindings.Usage.getByName(usageScope.logicalName)
    const usagePermit = {
      ...capturePermit,
      binding: { ...capturePermit.binding, objectId: usageObject.id.toString() }
    }
    yield* Effect.promise(() => usageObject.seedFixture(alarmMs))
    const usageToken = yield* Effect.promise(() => signRehearsalRequest(sourceRun, usageScope, usagePermit))
    const usageCapture = yield* Effect.promise(() =>
      usageObject.captureRehearsal({ scope: usageScope, token: usageToken })
    )
    expect(usageCapture.counts).toEqual(capture.counts)
    const { envelope, schemaSha256 } = capture
    const restorePermit = {
      operation: "restore",
      binding: { accountId, workerName: targetName, objectId: targetObject.id.toString() },
      envelope,
      schemaSha256
    } as const
    const restoreToken = yield* Effect.promise(() => signRehearsalRequest(targetRun, scope, restorePermit))
    yield* Effect.promise(() =>
      expect(targetObject.restoreRehearsal({ scope, envelope, schemaSha256, token: captureToken })).rejects.toThrow(
        "Rehearsal restore refused"
      )
    )
    yield* Effect.promise(() =>
      expect(
        targetObject.restoreRehearsal({ scope, envelope, schemaSha256: "f".repeat(64), token: restoreToken })
      ).rejects.toThrow("Rehearsal restore refused")
    )
    const restore = { scope, envelope, schemaSha256, token: restoreToken }
    const receipt = yield* Effect.promise(() => targetObject.restoreRehearsal(restore))
    expect(receipt).toEqual({
      disposition: "restored",
      readback: "verified",
      targetNativeAlarmMs: null,
      counts: capture.counts
    })
    const retry = yield* Effect.promise(() => targetObject.restoreRehearsal(restore))
    expect(retry).toEqual({ ...receipt, disposition: "already-restored" })
    const usageTarget = targetBindings.Usage.getByName(usageScope.logicalName)
    const usageRestore = {
      scope: usageScope,
      envelope: usageCapture.envelope,
      schemaSha256: usageCapture.schemaSha256
    }
    const usageRestoreToken = yield* Effect.promise(() =>
      signRehearsalRequest(targetRun, usageScope, {
        ...usageRestore,
        operation: "restore",
        binding: { ...restorePermit.binding, objectId: usageTarget.id.toString() }
      })
    )
    const usageReceipt = yield* Effect.promise(() =>
      usageTarget.restoreRehearsal({ ...usageRestore, token: usageRestoreToken })
    )
    expect(usageReceipt).toEqual(receipt)
  }, Effect.scoped)
)
