/**
 * Worker pools for a workstation check. tsrs reads the Rayon pool size from the environment. The oxlint
 * commands started by the CLI take the same count as a flag, including when they start a typed lint process.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

/**
 * The workers one task may use, as its runner hands them on (`RAYON_NUM_THREADS`), when it does.
 *
 * @category programs
 */
export const rayonWidth = Config.option(
  Config.schema(S.FiniteFromString.check(S.isInt(), S.isGreaterThan(0)), "RAYON_NUM_THREADS")
).pipe(Effect.orElseSucceed(() => O.none<number>()))

/**
 * Bound the compiler by the workers available to one task, retaining a smaller pool requested by the caller.
 *
 * @category programs
 */
export const compilerThreadEnv = (share: string) =>
  Effect.map(rayonWidth, (width) => ({
    RAYON_NUM_THREADS: O.match(width, {
      onNone: () => share,
      onSome: (count) => String(Math.min(count, Number(share)))
    })
  }))

/**
 * Give CLI-launched oxlint the compiler pool size when the task was given one, preserving an explicit flag.
 *
 * @category programs
 */
export const toolThreadArgs = ({
  tool,
  args
}: {
  readonly tool: string
  readonly args: ReadonlyArray<string>
}): Effect.Effect<ReadonlyArray<string>> =>
  tool === "oxlint" && !A.some(args, (arg) => arg === "--threads" || Str.startsWith("--threads=")(arg))
    ? Effect.map(rayonWidth, (width) =>
        O.match(width, { onNone: () => args, onSome: (count) => [`--threads=${count}`, ...args] })
      )
    : Effect.succeed(args)
