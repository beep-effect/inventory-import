import * as A from "effect/Array"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as P from "effect/Predicate"
import * as Ref from "effect/Ref"
import * as Sink from "effect/Sink"
import * as Stdio from "effect/Stdio"
import * as Stream from "effect/Stream"

/**
 * Per-test input, output and configuration for hook programs.
 *
 * @packageDocumentation
 */
import { $RepoCliId } from "@beep/identity/packages"

const $I = $RepoCliId.create("test/support/hookIO")

/** Controls the stdio and environment for the next invocation and reads what it printed. */
export interface HookIOShape {
  readonly reset: (input: {
    readonly stdin: string
    readonly env?: Readonly<Record<string, string>>
  }) => Effect.Effect<void>
  readonly output: Effect.Effect<string>
}

/** The test's hook fixture. */
export class HookIO extends Context.Service<HookIO, HookIOShape>()($I`HookIO`) {
  static readonly layer = Layer.effectContext(
    Effect.gen(function* () {
      const input = yield* Ref.make("")
      const printed = yield* Ref.make(A.empty<string>())
      const env = yield* Ref.make(ConfigProvider.fromUnknown({}))
      const reset: HookIOShape["reset"] = (request) =>
        Ref.set(input, request.stdin).pipe(
          Effect.andThen(Ref.set(printed, [])),
          Effect.andThen(Ref.set(env, ConfigProvider.fromUnknown(request.env ?? {})))
        )
      const output: HookIOShape["output"] = Ref.get(printed).pipe(Effect.map(A.join("")))
      const stdio = Stdio.make({
        args: Effect.succeed([]),
        stdin: input.pipe(
          Ref.get,
          Effect.map((text) => new TextEncoder().encode(text)),
          Stream.fromEffect
        ),
        stdout: () =>
          Sink.forEach((chunk: string | Uint8Array) =>
            Ref.update(printed, A.append(P.isString(chunk) ? chunk : new TextDecoder().decode(chunk)))
          ),
        stderr: () => Sink.drain
      })
      const config = ConfigProvider.make((path) => Ref.get(env).pipe(Effect.flatMap((provider) => provider.load(path))))
      return Context.make(HookIO, HookIO.of({ reset, output })).pipe(
        Context.add(Stdio.Stdio, stdio),
        Context.add(ConfigProvider.ConfigProvider, config)
      )
    })
  )
}
