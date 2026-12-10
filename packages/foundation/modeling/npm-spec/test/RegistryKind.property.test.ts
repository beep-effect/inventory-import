import { assert, describe, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import {
  RegistryKind,
  classifyRegistry,
  registryDisplayName,
  registryHost,
  registryShortLabel
} from "@beep/npm-spec/RegistryKind"

import { defaultRuns, roundTrips } from "./support/fcRuns.ts"

describe("RegistryKind property floor", () => {
  roundTrips("RegistryKind", RegistryKind)
})

// literal-case: third-party npm/GitHub/JSR registry hostnames for property testing
const HostFixtures = S.Literals(["registry.npmjs.org", "npm.pkg.github.com", "npm.jsr.io", "registry.example.test"])

it.effect.prop(
  "host formatting is idempotent and labels agree with registry classification",
  [Arbitrary.schema(HostFixtures)],
  ([host]) =>
    Effect.sync(() => {
      const url = `https://${host}/packages/`
      assert.strictEqual(registryHost(registryHost(url)), registryHost(url))
      assert.strictEqual(classifyRegistry(registryHost(url)), classifyRegistry(url))
      assert.strictEqual(registryShortLabel(url), registryShortLabel(registryHost(url)))
      const shortLabel = registryShortLabel(url)
      assert.strictEqual(registryShortLabel(shortLabel), shortLabel)
      assert.strictEqual(registryDisplayName(url), registryDisplayName(registryHost(url)))
      const displayName = registryDisplayName(url)
      assert.strictEqual(registryDisplayName(displayName), displayName)
    }),
  defaultRuns
)
