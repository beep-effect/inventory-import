import { assert, it } from "@effect/vitest"
import * as Effect from "effect/Effect"

import { ConfigEncryptionError } from "@beep/config-file/EncryptedCodec"

it.effect(
  "encryption errors identify the failing phase",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    assert.strictEqual(
      ConfigEncryptionError.make({ phase: "Encrypt", cause: "backend unavailable" }).message,
      "Config encryption failed during encrypt"
    )
  })
)
