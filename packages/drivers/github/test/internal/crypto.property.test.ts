import { assert, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Base64 from "effect/encoding/Base64"

import nacl from "tweetnacl"

import { fcRuns } from "../support/fcRuns.ts"
import { openSealed, sealBytes } from "../support/sealedBox.ts"

const runs = { arbitrary: fcRuns(100) }

it.effect.prop(
  "sealed boxes recover the UTF-8 plaintext only with the recipient key",
  [Arbitrary.schema(S.String)],
  ([text]) =>
    Effect.sync(() => {
      const recipient = nacl.box.keyPair()
      const sealed = sealBytes({ publicKey: Base64.encode(recipient.publicKey), value: text })
      const plaintext = new TextEncoder().encode(text)
      assert.deepStrictEqual(
        openSealed({ sealed, recipientPublicKey: recipient.publicKey, secretKey: recipient.secretKey }),
        plaintext
      )
      assert.isNull(
        openSealed({ sealed, recipientPublicKey: recipient.publicKey, secretKey: nacl.box.keyPair().secretKey })
      )
      assert.strictEqual(sealed.length, plaintext.length + 48)
    }),
  runs
)
