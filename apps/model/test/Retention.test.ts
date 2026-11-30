/** Effective deployment settings on the model Worker's declaration. */
import { describe, expect, it } from "@effect/vitest"
import { assertDefined } from "@effect/vitest/utils"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"

import { Providers } from "@alchemy.run/cloudflare"
import * as DomainCloudflare from "@alchemy.run/domain/Cloudflare"
import { retentionWindows } from "@alchemy.run/domain/DurableObjects"
import { StackContext } from "alchemy/StackContext"
import { vi } from "vitest"

import ModelWorker, { ModelWorkerEnv } from "../src/ModelWorker.main.ts"

vi.mock("@alchemy.run/domain/Cloudflare", { spy: true })

// Evaluate the real declaration and its props without starting its fetch implementation.
vi.mock("../src/Models.host.ts", () => ({
  workerOn: () => Effect.succeed({})
}))

const platformOptions = vi.mocked(DomainCloudflare.layerDurableObjects).mock.lastCall

describe("the model Worker's deployment", () => {
  it("keeps receipts forever and leaves deliveries and cancelled rows at seven days", () => {
    assertDefined(platformOptions)
    const windows = retentionWindows(platformOptions[0]?.retention)
    const week = Duration.toMillis(Duration.days(7))
    expect(windows.receipts).toBeUndefined()
    expect([windows.deliveries, windows.cancelled]).toEqual([week, week])
  })

  it.effect(
    "declares no public address and keeps its dev port when the stack supplies bindings",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const env = { BETTER_AUTH_SECURE_COOKIES: "true" }
      const worker = yield* ModelWorker.pipe(
        Effect.provideService(ModelWorkerEnv, env),
        Effect.provideService(
          Providers,
          Providers.of({ kind: "ProviderCollection", providers: {}, get: () => undefined })
        ),
        Effect.provideService(
          StackContext,
          StackContext.of({
            name: "ModelWorkerTest",
            stage: "test",
            resources: {},
            bindings: {},
            actions: {}
          })
        )
      )
      expect(worker.Props).toMatchObject({ workersDev: false, dev: { port: 1338 }, env })
      expect(worker.Props).not.toHaveProperty("domain")
      expect(worker.Props).not.toHaveProperty("routes")
    })
  )
})
