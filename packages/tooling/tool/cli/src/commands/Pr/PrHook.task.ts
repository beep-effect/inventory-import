/**
 * The `PreToolUse` hook program on Bash: decode Claude Code's payload from standard input and print the refusal for
 * its command, if it has one: a pull request body written past the footer (`PrHook.rules.ts`) or a push CLAUDE.md
 * keeps for Benjamin (`PushHook.rules.ts`). `.claude/hooks/bash-guard.sh` turns a printed refusal into exit 2 with the
 * words on standard error, which Claude Code hands back to the agent. A payload that does not decode, or any failure,
 * prints nothing: the hook never stops a command it cannot read.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Stdio from "effect/Stdio"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"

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
 * The hook program: read the payload, print the refusal when there is one.
 *
 * @category use-cases
 */
export const prHookMain: Effect.Effect<void, never, Stdio.Stdio | CheckedOut> = Effect.gen(function* () {
  const stdio = yield* Stdio.Stdio
  const stdin = yield* stdio.stdin.pipe(Stream.decodeText(), Stream.mkString)
  const home = yield* Config.option(Config.String("HOME")).pipe(Config.map(O.filter(Str.isNonEmpty)))
  const refusal = yield* O.match(prHookOutput(stdin), {
    onNone: () => pushHookOutput(stdin, home),
    onSome: Effect.succeedSome
  })
  yield* O.match(refusal, {
    onNone: () => Effect.void,
    onSome: (said) => Stream.run(Stream.make(`${said}\n`), stdio.stdout())
  })
}).pipe(
  Effect.ignoreCause({ log: "Debug", message: "The pull request hook failed; a hook never stops a command" }),
  Effect.withSpan("Pr.prHookMain")
)
