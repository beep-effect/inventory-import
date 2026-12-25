/** Effective deployment settings on the model Worker's declaration, and what a fire of its daily cron starts. */
import { describe, expect, it } from "@effect/vitest"
import { assertDefined, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"

import { Providers } from "@alchemy.run/cloudflare"
import { isWorkflowResource } from "@alchemy.run/cloudflare/Workflows"
import * as DomainCloudflare from "@alchemy.run/domain/Cloudflare"
import { retentionWindows } from "@alchemy.run/domain/DurableObjects"
import { StackContext } from "alchemy/StackContext"
import { vi } from "vitest"

import ModelWorker, { ModelWorkerEnv, modelWorkerEnv } from "@inventory/model-app/Worker"

import { confirmPlanSweepCron } from "../src/ConfirmPlanSweep.host.ts"
import { cutOffConfirmCron } from "../src/CutOffConfirms.host.ts"
import { closeDaysOnCron, dayCloseCron } from "../src/DayClose.host.ts"
import { itemSeedCron } from "../src/ItemSeed.host.ts"

vi.mock("@alchemy.run/domain/Cloudflare", { spy: true })
vi.mock("../src/DayClose.host.ts", { spy: true })

describe("the model Worker's deployment", () => {
  it.effect(
    "keeps receipts forever and leaves deliveries and cancelled rows at seven days",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      // The Worker's runtime declares the platform when the Worker loads it, as its first event does.
      yield* Effect.promise(() => import("../src/ModelRuntime.host.ts"))
      const platformOptions = vi.mocked(DomainCloudflare.layerDurableObjects).mock.lastCall
      assertDefined(platformOptions)
      const windows = retentionWindows(platformOptions[0]?.retention)
      const week = Duration.toMillis(Duration.days(7))
      expect(windows.receipts).toBeUndefined()
      expect([windows.deliveries, windows.cancelled]).toEqual([week, week])
    })
  )

  for (const flag of ["true", "false"])
    it.effect(
      `keeps its private address, hourly sweep, daily closing and minutely finishing of confirms with Secure cookies set to ${flag}`,
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const database = "test-database"
        const secret = Redacted.make("test-signing-secret")
        const env = modelWorkerEnv({ database, secret, receiptKey: secret, secureCookies: flag === "true" })
        const stack = StackContext.of({
          name: "ModelWorkerTest",
          stage: "test",
          resources: {},
          bindings: {},
          actions: {}
        })
        const worker = yield* ModelWorker.pipe(
          Effect.provideService(ModelWorkerEnv, env),
          Effect.provideService(ConfigProvider.ConfigProvider, ConfigProvider.fromUnknown({ ALCHEMY_PHASE: "plan" })),
          Effect.provideService(
            Providers,
            Providers.of({ kind: "ProviderCollection", providers: {}, get: () => undefined })
          ),
          Effect.provideService(StackContext, stack)
        )
        expect(worker.Props).toMatchObject({ workersDev: false, dev: { port: 1338 } })
        expect(worker.Props.env).toMatchObject({
          DB: database,
          BETTER_AUTH_SECRET: secret,
          BETTER_AUTH_SECURE_COOKIES: flag
        })
        expect(worker.Props).not.toHaveProperty("domain")
        expect(worker.Props).not.toHaveProperty("routes")
        const workflows = A.filter(R.values(stack.resources), isWorkflowResource)
        expect(A.map(workflows, (workflow) => workflow.Props)).toContainEqual(
          expect.objectContaining({ className: "ConfirmPlanSweep", schedules: [] })
        )
        const bindings = stack.bindings[worker.FQN]
        assertDefined(bindings)
        const attached = A.map(bindings, (binding) => binding.data)
        expect(attached).toContainEqual({ crons: [confirmPlanSweepCron] })
        expect(attached).toContainEqual({ crons: [dayCloseCron] })
        expect(attached).toContainEqual({ crons: [cutOffConfirmCron] })
        // The handler the deployed Worker answers Cloudflare's fires with. It picks the program by the expression that
        // fired and hands it back to run, so asking it runs nothing.
        const exported: unknown = worker.Props.exports
        assertTrue(P.hasProperty(exported, "default"))
        const entry = exported.default
        assertTrue(P.hasProperty(entry, "scheduled"))
        const scheduled = entry.scheduled
        assertTrue(P.isFunction(scheduled))
        const closing = vi.mocked(closeDaysOnCron)
        const closings = A.map([itemSeedCron, dayCloseCron], (cron) => {
          closing.mockClear()
          Reflect.apply(scheduled, undefined, [{ cron, scheduledTime: 0 }, {}, {}])
          return closing.mock.calls.length
        })
        expect(closings).toEqual([0, 1])
      })
    )
})
