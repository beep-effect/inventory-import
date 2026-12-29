/**
 * The edited checkout with git's file listings held for one edit call: the fixing and the laws ask for the same list,
 * and git reads the whole checkout for each answer.
 *
 * **Details**
 *
 * A held listing is let go when a write through this repository adds or removes a file, so the laws see a file the
 * fixing made. Rewriting a file that is there leaves the list as it is. Only a listing git answered with exit 0 is
 * held: one cut short by the fixing's bound, or refused, is asked for again.
 *
 * **Gotchas**
 *
 * A file made by a program this repository runs, or by another process, is not noticed. Hold a listing for one call
 * and never longer.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"
import * as P from "effect/Predicate"

import type { RepoError } from "../../Cli.errors.ts"
import type { RepoShape, RunOptions, ToolAnswer } from "../../Repo.service.ts"
import { Repo } from "../../Repo.service.ts"

/** What separates a listing's folder and words in its key: no path and no word holds it. */
const wordBreak = "\u0000"

/** The key a call's answer is held under; none for a call that is not a plain listing. */
const listingKey = (call: {
  readonly command: string
  readonly args: ReadonlyArray<string>
  readonly options: RunOptions
  readonly root: string
}): O.Option<string> => {
  const { cwd = call.root, env, stdin } = call.options
  const plain = env === undefined && stdin === undefined
  return plain && call.command === "git" && call.args[0] === "ls-files"
    ? O.some(A.join([cwd, ...call.args], wordBreak))
    : O.none()
}

/**
 * The repository in context with its listings held, every other member its own.
 *
 * @category services
 */
export const listedOnce: Effect.Effect<RepoShape, never, Repo> = Effect.gen(function* () {
  const repo = yield* Repo
  const held = MutableHashMap.empty<string, ToolAnswer>()
  const letGo = Effect.sync(() => {
    MutableHashMap.clear(held)
  })

  const asked = Effect.fnUntraced(function* (input: {
    readonly key: string
    readonly ask: Effect.Effect<ToolAnswer, RepoError>
  }): Effect.fn.Return<ToolAnswer, RepoError> {
    const known = MutableHashMap.get(held, input.key)
    if (O.isSome(known)) return known.value
    const answer = yield* input.ask
    if (answer.code === 0) MutableHashMap.set(held, input.key, answer)
    return answer
  })

  const run: RepoShape["run"] = dual(
    (args) => P.isString(args[0]),
    (self: string, args: ReadonlyArray<string>, options: RunOptions = {}) =>
      O.match(listingKey({ command: self, args, options, root: repo.root }), {
        onNone: () => repo.run(self, args, options),
        onSome: (key) => asked({ key, ask: repo.run(self, args, options) })
      })
  )

  /** Runs a write of a path, and lets the listings go when no file was there before, however the write ended. */
  const adding = Effect.fnUntraced(function* (input: {
    readonly path: string
    readonly write: Effect.Effect<void, RepoError>
  }): Effect.fn.Return<void, RepoError> {
    const there = yield* repo.exists(input.path).pipe(Effect.orElseSucceed(() => false))
    yield* there ? input.write : Effect.ensuring(input.write, letGo)
  })

  const write: RepoShape["write"] = dual(2, (self: string, text: string) =>
    adding({ path: self, write: repo.write(self, text) })
  )
  const writeBytes: RepoShape["writeBytes"] = dual(2, (self: string, data: Uint8Array) =>
    adding({ path: self, write: repo.writeBytes(self, data) })
  )
  const replace: RepoShape["replace"] = (input) => adding({ path: input.path, write: repo.replace(input) })
  const remove: RepoShape["remove"] = (path) => Effect.ensuring(repo.remove(path), letGo)
  return { ...repo, run, write, writeBytes, replace, remove }
})
