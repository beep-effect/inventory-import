/**
 * The one DNS query `map stack` makes for each apex host of a target: its TXT records, asked of the system resolver
 * with `dig`, one try.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as PlatformError from "effect/PlatformError"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { StackError } from "./Stack.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * One DNS query for an apex host.
 *
 * @category services
 */
export interface StackDnsShape {
  /** The TXT answers of one apex host, each answer's quoted strings joined. One query, never retried. */
  readonly txt: (apex: string) => Effect.Effect<ReadonlyArray<string>, StackError>
}

const quoted = /"((?:[^"\\]|\\.)*)"/g

/** The answers in `dig +short` output: one per line, its quoted strings joined. */
const answers = (output: string): ReadonlyArray<string> =>
  A.filter(
    A.map(A.filter(Str.split("\n")(output), Str.isNonEmpty), (line) =>
      A.join(A.getSomes(A.map(A.fromIterable(Str.matchAll(line, quoted)), ([, inner]) => O.fromNullishOr(inner))), "")
    ),
    Str.isNonEmpty
  )

/**
 * The DNS reader of `map stack`
 *
 * **Details**
 *
 * The live layer runs `/usr/bin/dig +short +tries=1 +time=5 <apex> TXT` once for each apex it is given.
 *
 * @category services
 */
export class StackDns extends Context.Service<StackDns, StackDnsShape>()($I.id("StackDns")) {
  /** Ask the system resolver through `dig`, one try per apex. */
  static readonly layer: Layer.Layer<StackDns, never, ChildProcessSpawner.ChildProcessSpawner> = Layer.effect(
    StackDns,
    Effect.gen(function* () {
      const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
      const ask = Effect.fn("StackDns.ask")(function* (
        apex: string
      ): Effect.fn.Return<string, PlatformError.PlatformError | StackError, Scope.Scope> {
        const child = yield* spawner.spawn(
          ChildProcess.make("/usr/bin/dig", ["+short", "+tries=1", "+time=5", apex, "TXT"], {
            stdin: "ignore",
            stderr: "ignore"
          })
        )
        const output = yield* child.stdout.pipe(Stream.decodeText(), Stream.mkString)
        const code = yield* child.exitCode
        if (code !== 0) return yield* StackError.make({ message: `dig could not ask for the TXT records of ${apex}` })
        return output
      }, Effect.scoped)
      const txt: StackDnsShape["txt"] = (apex) =>
        ask(apex).pipe(
          Effect.mapBoth({
            onSuccess: answers,
            onFailure: () => StackError.make({ message: `dig could not ask for the TXT records of ${apex}` })
          })
        )
      return StackDns.of({ txt })
    })
  )
}
