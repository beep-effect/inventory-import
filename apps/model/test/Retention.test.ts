/** Effective deployment settings on the model Worker's declaration. */
import { describe, expect, it } from "@effect/vitest"
import { assertDefined } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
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

vi.mock("@alchemy.run/domain/Cloudflare", { spy: true })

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
      `keeps its private address and hourly sweep with Secure cookies set to ${flag}`,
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
        expect(A.map(bindings, (binding) => binding.data)).toContainEqual({ crons: [confirmPlanSweepCron] })
      })
    )
})
