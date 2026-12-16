import { expect, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"

import { SecretReferencesError } from "@beep/infra/OpReferencesSecrets"

it.prop("SecretReferencesError generates only valid values", [Arbitrary.schema(SecretReferencesError)], ([error]) => {
  expect(SecretReferencesError.is(error)).toBe(true)
})
