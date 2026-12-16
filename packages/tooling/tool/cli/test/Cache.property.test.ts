/**
 * The cache's schemas generate only valid values (SF-7), the machine's file survives its JSON, and the enrollment
 * refuses a token that is not a 1Password reference, an address that is not https and a team that is not a slug.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import * as TestSchema from "effect/testing/TestSchema"

import {
  CacheApi,
  CacheEnrollment,
  CacheEnrollmentJson,
  CachePrincipal,
  CacheTeam,
  OpReference
} from "../src/commands/Cache/CacheEnrollment.schema.ts"
import { ArtifactHash, WorkerAnswer, WorkerRefusal } from "../src/commands/Cache/CacheWorker.schema.ts"
import { RemoteUse } from "../src/commands/Cache/TurboCache.rules.ts"
import { LocalFolder, MachineFile, RuntimePin } from "../src/commands/Cache/TurboCache.schema.ts"

describe("the cache's schemas", () => {
  it("generate only valid values", () => {
    new TestSchema.Asserts(CacheApi).arbitrary().verifyGeneration()
    new TestSchema.Asserts(CacheTeam).arbitrary().verifyGeneration()
    new TestSchema.Asserts(CachePrincipal).arbitrary().verifyGeneration()
    new TestSchema.Asserts(OpReference).arbitrary().verifyGeneration()
    new TestSchema.Asserts(CacheEnrollment).arbitrary().verifyGeneration()
    new TestSchema.Asserts(ArtifactHash).arbitrary().verifyGeneration()
    new TestSchema.Asserts(WorkerAnswer).arbitrary().verifyGeneration()
    new TestSchema.Asserts(WorkerRefusal).arbitrary().verifyGeneration()
    new TestSchema.Asserts(RuntimePin).arbitrary().verifyGeneration()
    new TestSchema.Asserts(LocalFolder).arbitrary().verifyGeneration()
    new TestSchema.Asserts(MachineFile).arbitrary().verifyGeneration()
    new TestSchema.Asserts(RemoteUse).arbitrary().verifyGeneration()
  })

  it.effect("keep the machine's file through its JSON", () =>
    new TestSchema.Asserts(CacheEnrollmentJson).verifyRoundTripEffect()
  )

  it.effect("read a machine's file", () =>
    new TestSchema.Asserts(CacheEnrollmentJson).decoding().succeedEffect(
      '{"api":"https://beep-turbo-cache.beep-effect.workers.dev","team":"inventory","principal":"tbk-worker","reference":"op://tbk-worker-development/Inventory turbo cache tbk-worker/credential"}',
      CacheEnrollment.make({
        api: "https://beep-turbo-cache.beep-effect.workers.dev",
        team: "inventory",
        principal: "tbk-worker",
        reference: "op://tbk-worker-development/Inventory turbo cache tbk-worker/credential"
      })
    )
  )

  it.effect("refuse a token that is not a 1Password reference, in our words", () =>
    new TestSchema.Asserts(OpReference)
      .decoding()
      .failEffect("tbk_secret_value", "Expected a 1Password reference, op://<vault>/<item>/<field>")
  )

  it.effect("refuse an address that is not https", () =>
    new TestSchema.Asserts(CacheApi)
      .decoding()
      .failEffect("http://cache.test", "Expected an https:// address with no query and no trailing slash")
  )

  it.effect("refuse an address with a trailing slash, which turbo would double", () =>
    new TestSchema.Asserts(CacheApi)
      .decoding()
      .failEffect("https://cache.test/", "Expected an https:// address with no query and no trailing slash")
  )
})
