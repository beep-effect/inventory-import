/**
 * The `PreToolUse` hook program on Bash: decode Claude Code's payload and say the refusal for its command, if it has
 * one: a pull request body written past the footer (`PrHook.rules.ts`) or a push CLAUDE.md keeps for Benjamin
 * (`PushHook.rules.ts`). `hook bash` prints it on standard error and ends with exit 2, which Claude Code hands back to
 * the agent. A payload that does not decode, or any failure, says nothing: the hook never stops a command it cannot
 * read.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { CheckedOut } from "./CheckedOut.service.ts"
import { refusalFor } from "./PrHook.rules.ts"
import { PrHookInput } from "./PrHook.schema.ts"
import { needsBranch, pushRefusal, pushesOf } from "./PushHook.rules.ts"

const decodeInput = S.decodeUnknownOption(S.fromJsonString(PrHookInput))

/**
 * The refusal of a pull request body for one payload, or none.
 *
 * @category use-cases
 */
export const prHookOutput = (stdin: string): O.Option<string> =>
  O.flatMap(decodeInput(stdin), (input) => refusalFor(input.tool_input.command))

/**
 * The refusal of a push for one payload, or none: each push of its command read in its folder, the checked-out
 * branch asked for only when a push names no destination.
 *
 * @category use-cases
 */
export const pushHookOutput: {
  (home: O.Option<string>): (stdin: string) => Effect.Effect<O.Option<string>, never, CheckedOut>
  (stdin: string, home: O.Option<string>): Effect.Effect<O.Option<string>, never, CheckedOut>
} = dual(
  2,
  Effect.fn("Pr.pushHookOutput")(function* (
    stdin: string,
    home: O.Option<string>
  ): Effect.fn.Return<O.Option<string>, never, CheckedOut> {
    const input = decodeInput(stdin)
    if (O.isNone(input)) return O.none()
    const checkedOut = yield* CheckedOut
    const pushes = pushesOf(input.value.tool_input.command, { cwd: input.value.cwd, home })
    const refusals = yield* Effect.forEach(
      pushes,
      (push) =>
        O.match(
          O.filter(push.directory, () => needsBranch(push)),
          {
            onNone: () => Effect.succeed(pushRefusal(push, O.none())),
            onSome: (directory) =>
              checkedOut.branchIn(directory).pipe(Effect.map((branch) => pushRefusal(push, branch)))
          }
        ),
      { concurrency: 1 }
    )
    return A.head(A.getSomes(refusals))
  })
)

/**
 * What the hook says of one payload: the refusal of its pull request body or of its push, or nothing. It never fails.
 *
 * @category use-cases
 */
export const prHookSays = Effect.fn("Pr.prHookSays")(
  function* (stdin: string): Effect.fn.Return<O.Option<string>, Config.ConfigError, CheckedOut> {
    // HOME read as a name that holds something: unset or empty, it is none.
    const home = yield* Config.option(Config.schema(S.NonEmptyString, "HOME")).pipe(
      Effect.orElseSucceed(() => O.none<string>())
    )
    return yield* O.match(prHookOutput(stdin), {
      onNone: () => pushHookOutput(stdin, home),
      onSome: Effect.succeedSome
    })
  },
  Effect.catchCause((cause) =>
    Effect.logDebug("The pull request hook failed; a hook never stops a command", cause).pipe(
      Effect.as(O.none<string>())
    )
  )
)
