/**
 * The `PreToolUse` hook program on Bash: decode Claude Code's payload and say the refusal for its command, if it has
 * one: a pull request body written past the footer (`refusalFor`), a push of `main`, a release branch, a force-push
 * or a tag (`pushRefusal`), or a root script that has left `package.json`, answered with the command to run instead
 * (`redirectOf`). `hook bash` prints it on standard error and ends with exit 2, which Claude Code hands back to
 * the agent. A payload that does not decode, or any failure, says nothing: the hook never stops a command it cannot
 * read.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { scriptNames } from "../Laws/internal/scriptsCode.ts"
import { removedScripts } from "../RootScripts/RemovedScripts.data.ts"
import { redirectOf } from "../RootScripts/RootScripts.rules.ts"
import { CheckedOut } from "./CheckedOut.service.ts"
import { refusalFor } from "./PrHook.rules.ts"
import { PrHookInput } from "./PrHook.schema.ts"
import type { GitPush } from "./PushHook.rules.ts"
import { needsBranch, pushRefusal, pushesOf, tagCandidates, withTags } from "./PushHook.rules.ts"

/**
 * The refusal of a pull request body for one payload, or none.
 *
 * @category getters
 */
export const prHookOutput = (stdin: string): O.Option<string> =>
  O.flatMap(PrHookInput.FromJson.decodeUnknownOption(stdin), (input) => refusalFor(input.tool_input.command))

/**
 * The refusal of a push for one payload, or none: each push of its command read in its folder, its bare names
 * asked for as tags there, and the checked-out branch asked for only when a push names no destination.
 *
 * @category programs
 */
export const pushHookOutput: {
  /**
   * Data-last. Ignoring an incomplete shell payload.
   *
   * **Example** (Ignoring an incomplete shell payload)
   *
   * ```ts
   * import { pushHookOutput } from "./PrHook.task.ts"
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import { CheckedOut } from "./CheckedOut.service.ts"
   *
   * const checkout = CheckedOut.of({ branchIn: Effect.fn("Example.branchIn")(() => Effect.succeedSome("feature")), tagsIn: Effect.fn("Example.tagsIn")(() => Effect.succeed([])) })
   *
   * const result = await pushHookOutput(O.none())("{}").pipe(Effect.provideService(CheckedOut, checkout), Effect.runPromise)
   * O.isNone(result) // => true
   * ```
   */
  (home: O.Option<string>): (stdin: string) => Effect.Effect<O.Option<string>, never, CheckedOut>
  /**
   * Data-first. Leaving a read-only Git command alone.
   *
   * **Example** (Leaving a read-only Git command alone)
   *
   * ```ts
   * import { pushHookOutput } from "./PrHook.task.ts"
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import { CheckedOut } from "./CheckedOut.service.ts"
   *
   * const checkout = CheckedOut.of({ branchIn: Effect.fn("Example.branchIn")(() => Effect.succeedSome("feature")), tagsIn: Effect.fn("Example.tagsIn")(() => Effect.succeed([])) })
   *
   * const result = await pushHookOutput('{"tool_name":"Bash","session_id":"example","cwd":"/work","tool_input":{"command":"git status"}}', O.none()).pipe(Effect.provideService(CheckedOut, checkout), Effect.runPromise)
   * O.isNone(result) // => true
   * ```
   */
  (stdin: string, home: O.Option<string>): Effect.Effect<O.Option<string>, never, CheckedOut>
} = dual(
  2,
  Effect.fn("Pr.pushHookOutput")(function* (
    stdin: string,
    home: O.Option<string>
  ): Effect.fn.Return<O.Option<string>, never, CheckedOut> {
    const input = PrHookInput.FromJson.decodeUnknownOption(stdin)
    if (O.isNone(input)) return O.none()
    const checkedOut = yield* CheckedOut
    const pushes = pushesOf(input.value.tool_input.command, { cwd: input.value.cwd, home })
    const refusals = yield* Effect.forEach(
      pushes,
      Effect.fnUntraced(function* (read: GitPush): Effect.fn.Return<O.Option<string>> {
        const push = yield* O.match(read.directory, {
          onNone: () => Effect.succeed(read),
          onSome: (directory) =>
            Effect.map(checkedOut.tagsIn({ directory, names: tagCandidates(read) }), (tags) => withTags(read, tags))
        })
        return yield* push.directory.pipe(
          O.filter(() => needsBranch(push)),
          O.match({
            onNone: () => Effect.succeed(pushRefusal(push, O.none())),
            onSome: (directory) =>
              checkedOut.branchIn(directory).pipe(Effect.map((branch) => pushRefusal(push, branch)))
          })
        )
      }),
      { concurrency: 1 }
    )
    return A.head(A.getSomes(refusals))
  })
)

/** A command that changes its folder or names another package's: the folder its `bun run` reads cannot be told. */
const elsewhere = /(^|[\s;&|(])(cd|pushd)\s|--cwd|--filter/

/**
 * The redirect of a root script that has left `package.json`, for one payload, or none. It reads the `package.json`
 * of the folder the command starts in, and answers only there, at the root (the one `package.json` with a `beep`
 * script): a package's own scripts keep their names, and a command that changes its folder is let through.
 *
 * @category programs
 */
export const scriptHookOutput = Effect.fn("Pr.scriptHookOutput")(function* (
  stdin: string
): Effect.fn.Return<O.Option<string>, never, FileSystem.FileSystem | Path.Path> {
  const input = PrHookInput.FromJson.decodeUnknownOption(stdin)
  if (O.isNone(input) || O.isNone(input.value.cwd)) return O.none()
  const command = input.value.tool_input.command
  if (O.isSome(Str.match(elsewhere)(command))) return O.none()
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const text = yield* Effect.option(fs.readFileString(path.join(input.value.cwd.value, "package.json")))
  const here = O.flatMap(text, scriptNames)
  if (O.isNone(here) || !A.contains(here.value, "beep")) return O.none()
  return redirectOf({ command, removed: removedScripts, here: here.value })
})

/**
 * What the hook says of one payload: the refusal of its pull request body, of its push, or of a root script that has
 * left `package.json`, or nothing. It never fails.
 *
 * @category programs
 */
export const prHookSays = Effect.fn("Pr.prHookSays")(
  function* (
    stdin: string
  ): Effect.fn.Return<O.Option<string>, Config.ConfigError, CheckedOut | FileSystem.FileSystem | Path.Path> {
    // HOME read as a name that holds something: unset or empty, it is none.
    const home = yield* Config.option(Config.schema(S.NonEmptyString, "HOME")).pipe(
      Effect.orElseSucceed(() => O.none<string>())
    )
    const body = prHookOutput(stdin)
    if (O.isSome(body)) return body
    const push = yield* pushHookOutput(stdin, home)
    if (O.isSome(push)) return push
    return yield* scriptHookOutput(stdin)
  },
  Effect.catchCause((cause) =>
    Effect.logDebug("The pull request hook failed; a hook never stops a command", cause).pipe(
      Effect.as(O.none<string>())
    )
  )
)
