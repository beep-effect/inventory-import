import { assert, describe, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Redacted from "effect/Redacted"
import * as Base64 from "effect/encoding/Base64"

import type { BasicCredential } from "@beep/npm-spec/RegistryCredential"
import { InvalidBasicAuthUsernameError, basicCredentialFromPair } from "@beep/npm-spec/RegistryCredential"

describe("basicCredentialFromPair", () => {
  it.effect(
    "encodes user:password as base64 behind Redacted",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, InvalidBasicAuthUsernameError> {
      const credential = yield* basicCredentialFromPair("alice", Redacted.make("s3cret"))
      assert.strictEqual(credential.kind, "Basic")
      assert.strictEqual(Redacted.value(credential.encoded), Base64.encode("alice:s3cret"))
    })
  )

  it.effect(
    "data-last form encodes the same credential",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, InvalidBasicAuthUsernameError> {
      const credential = yield* basicCredentialFromPair(Redacted.make("s3cret"))("alice")
      assert.strictEqual(Redacted.value(credential.encoded), Base64.encode("alice:s3cret"))
    })
  )

  it.effect(
    "refuses a username containing a colon, which basic auth cannot split back",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, BasicCredential> {
      const error = yield* Effect.flip(basicCredentialFromPair("al:ice", Redacted.make("s3cret")))
      assert.instanceOf(error, InvalidBasicAuthUsernameError)
      assert.strictEqual(error.message, "A basic-auth username cannot contain a colon")
    })
  )
})
