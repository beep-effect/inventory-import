/**
 * The `PreToolUse` hook program on Bash: decode Claude Code's payload from standard input and print the refusal for
 * its command, if it has one. `.claude/hooks/gh-pr.sh` turns a printed refusal into exit 2 with the words on
 * standard error, which Claude Code hands back to the agent. A payload that does not decode, or any failure, prints
 * nothing: the hook never stops a command it cannot read.
 *
 * @packageDocumentation
 */
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Stdio from "effect/Stdio"
import * as Stream from "effect/Stream"
import { refusalFor } from "./PrHook.rules.ts"
import { PrHookInput } from "./PrHook.schema.ts"

const decodeInput = S.decodeUnknownOption(S.fromJsonString(PrHookInput))

/**
 * The refusal for one payload, or none.
 *
 * @category use-cases
 */
export const prHookOutput = (stdin: string): O.Option<string> =>
  O.flatMap(decodeInput(stdin), (input) => refusalFor(input.tool_input.command))

/**
 * The hook program: read the payload, print the refusal when there is one.
 *
 * @category use-cases
 */
export const prHookMain: Effect.Effect<void, never, Stdio.Stdio> = Effect.gen(function* () {
  const stdio = yield* Stdio.Stdio
  const stdin = yield* stdio.stdin.pipe(Stream.decodeText(), Stream.mkString)
  yield* O.match(prHookOutput(stdin), {
    onNone: () => Effect.void,
    onSome: (refusal) => Stream.run(Stream.make(`${refusal}\n`), stdio.stdout())
  })
}).pipe(Effect.ignoreCause, Effect.withSpan("Pr.prHookMain"))
