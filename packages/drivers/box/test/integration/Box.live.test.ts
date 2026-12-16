/**
 * The live Box API reads the signed-in user through the driver. The case skips unless `CLOUD_BOX_TOKEN` holds a
 * developer token: absent, blank or an unresolved 1Password reference all skip.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Str from "effect/String"

import type { TestContext } from "vitest"

import { Box } from "@beep/box/Box"
import type { BoxError } from "@beep/box/BoxError"

const CLOUD_BOX_TOKEN_ENV = "CLOUD_BOX_TOKEN"
const SKIP_MESSAGE = `The live Box API requires ${CLOUD_BOX_TOKEN_ENV} to hold a developer token.`

/** A token a person could have set: not blank, and not a 1Password reference left unresolved. */
const isUsableToken = (token: string): boolean =>
  Str.isNonEmpty(Str.replace(/\s+/gu, "")(token)) && !Str.startsWith("op://")(token)

const liveToken = Config.String(CLOUD_BOX_TOKEN_ENV).pipe(Config.option, Effect.map(O.filter(isUsableToken)))

/** Runs a live case with the service signed in from the environment, and skips it when no token is set. */
const whenConfigured = Effect.fnUntraced(function* (live: {
  readonly body: Effect.Effect<void, BoxError, Box>
  readonly context: TestContext
}): Effect.fn.Return<void, BoxError | Config.ConfigError> {
  const token = yield* liveToken
  return yield* O.match(token, {
    onNone: () => Effect.sync(() => live.context.skip(SKIP_MESSAGE)),
    onSome: () =>
      Layer.build(Box.layer).pipe(
        Effect.flatMap((services) => live.body.pipe(Effect.provideContext(services))),
        Effect.scoped
      )
  })
})

describe("Box against the live API", () => {
  it.effect(
    "reads the signed-in user",
    (context) =>
      whenConfigured({
        context,
        body: Box.use((box) => box.users.getUserMe({})).pipe(Effect.map((user) => assertTrue(Str.isNonEmpty(user.id))))
      }),
    30_000
  )
})
