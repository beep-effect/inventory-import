/**
 * What every `hook` command shares: the payload Claude Code writes on standard input, the repository this program is
 * in, and the refusal that hands words back to the agent. The one thing not to break: nothing here loads a law or a
 * guard, because `hook bash` runs before every Bash call and must stay cheap for the commands it lets through.
 *
 * @packageDocumentation
 */

import * as Console from "effect/Console"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as Stdio from "effect/Stdio"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import type * as Digest from "effect/crypto/Digest"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type { RepoError } from "../../Cli.errors.ts"
import { HookRefused } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { $I } from "../../internal/identity.ts"

/**
 * The payload on standard input, as text; nothing when it cannot be read.
 *
 * @category programs
 */
export const hookPayload: Effect.Effect<string, never, Stdio.Stdio> = Stdio.Stdio.use((stdio) =>
  stdio.stdin.pipe(
    Stream.decodeText(),
    Stream.mkString,
    Effect.orElseSucceed(() => "")
  )
)

/**
 * The module URL of the hook that launched this call. A shared program receives the
 * caller's URL so any relay starts from the invoking checkout.
 *
 * @category services
 */
export const HookOrigin = Context.Reference<string>($I.id("HookOrigin"), { defaultValue: () => import.meta.url })

/**
 * Where a hook runs its tools, whatever folder Claude Code started it in.
 *
 * @category layers
 */
export const hereRepo: Layer.Layer<
  Repo,
  PlatformError.BadArgument | RepoError,
  FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner | Digest.Digest
> = Layer.unwrap(
  Effect.gen(function* () {
    const path = yield* Path.Path
    const origin = yield* HookOrigin
    const file = yield* path.fromFileUrl(new URL(origin))
    return Repo.layer({ cwd: path.dirname(file) })
  })
)

/**
 * Hands the words back to the agent: they go to standard error, and the process ends with exit 2, which Claude Code
 * reads as a refusal. Trailing line breaks are dropped and one is written, as a shell's `$(…)` and `printf` did.
 *
 * @category programs
 */
export const refuse = (words: string): Effect.Effect<never, HookRefused> =>
  Console.error(Str.replace(/\n+$/, "")(words)).pipe(Effect.andThen(Effect.fail(HookRefused.make({}))))

/**
 * Runs an Effect with what a layer makes, built for that run and let go when it ends: a hook builds the repository
 * of the checkout it judges, which is known only once the payload is read.
 *
 * @category combinators
 */
export const within =
  <ROut, E2, R2>(layer: Layer.Layer<ROut, E2, R2>) =>
  <A, E, R>(self: Effect.Effect<A, E, R>): Effect.Effect<A, E | E2, Exclude<R, ROut> | R2> =>
    Layer.build(layer).pipe(
      Effect.flatMap((context) => Effect.provideContext(self, context)),
      Effect.scoped
    )
