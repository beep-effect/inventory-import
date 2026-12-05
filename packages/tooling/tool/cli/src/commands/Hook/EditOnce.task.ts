/**
 * `hook edit`, the one hook after an edit: it reads the edited file once, formats that text with its checkout's oxfmt
 * on standard input, writes it once, and then runs the laws of `hook defaults`, `hook shapes` and `hook idioms` on the
 * file as written, saying what those three say, in that order, on the same streams. The one thing not to break: it
 * never refuses on its own account and never fails, so it ends with exit 0 or the laws' exit 2, and it writes the file
 * only while the file still holds the text it read.
 *
 * **Details**
 *
 * A file in another checkout is that checkout's to judge: its own `hook edit` when it makes one, else its oxfmt on the
 * file and its three hooks, as before the fold.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import type * as Path from "effect/Path"
import type * as Stdio from "effect/Stdio"
import * as Str from "effect/String"
import type * as Digest from "effect/crypto/Digest"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type { HookRefused, RepoError } from "../../Cli.errors.ts"
import type { ToolAnswer } from "../../Repo.service.ts"
import { Repo } from "../../Repo.service.ts"
import { formatHook, formatted } from "../Laws/FormatHook.task.ts"
import type { Edited, LawHookAnswer } from "./EditHook.task.ts"
import { askItsCheckout, editedIn, fromHere, idiomAdvice, lawHooksAnswerOn, sayAnswer } from "./EditHook.task.ts"
import { codeFile } from "./Hook.rules.ts"

/** What the hook needs of the platform: files, paths, processes and a digest. */
type Platform = FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner | Digest.Digest

/**
 * The text as the checkout's oxfmt formats it, given on standard input under the file's path, so the checkout's
 * `.oxfmtrc.json`, its overrides and its ignores apply as they do to the file itself. The text is kept as it is where
 * the checkout has no oxfmt, oxfmt refuses it (a syntax error) or oxfmt ignores the file (it echoes the text).
 */
const formattedText = Effect.fn("EditOnce.formattedText")(function* (input: {
  readonly root: string
  readonly file: string
  readonly source: string
}): Effect.fn.Return<string, RepoError, Repo> {
  const repo = yield* Repo
  const oxfmt = repo.join(input.root, "node_modules", ".bin", "oxfmt")
  if (!(yield* repo.exists(oxfmt))) return input.source
  const answer = yield* repo.run(oxfmt, [`--stdin-filepath=${input.file}`], { cwd: input.root, stdin: input.source })
  return answer.code === 0 && Str.isNonEmpty(answer.stdout) ? answer.stdout : input.source
})

/**
 * Reads the file once, formats it and writes it once, only when the text changed and the file still holds what was
 * read: true when the file on disk is the text the laws are to judge, false when it changed under the hook, which then
 * writes nothing and says nothing (the next edit's hook judges it).
 */
const formattedOnce = Effect.fn("EditOnce.formattedOnce")(function* (
  edited: Edited
): Effect.fn.Return<boolean, RepoError, Repo> {
  const repo = yield* Repo
  const source = yield* repo.text(edited.file)
  const final = yield* formattedText({ root: edited.root, file: edited.file, source })
  if (final === source) return true
  const now = yield* repo.text(edited.file)
  if (now !== source) return false
  yield* repo.write(edited.file, final)
  return true
})

/**
 * What another checkout's own `hook edit` said, as this hook says it: its standard error, when it refused with exit
 * 2; else the idioms hint for a code file, rendered here as `hook idioms` renders it for another checkout.
 */
const askedAnswer = Effect.fn("EditOnce.askedAnswer")(function* (input: {
  readonly edited: Edited
  readonly asked: ToolAnswer
}): Effect.fn.Return<O.Option<LawHookAnswer>, never, Repo> {
  const { code, stderr } = input.asked
  if (code === 2 && Str.isNonEmpty(stderr)) return O.some({ refusal: O.some(stderr), hint: "" })
  if (O.isNone(Str.match(codeFile)(input.edited.file))) return O.none()
  const hint = yield* idiomAdvice(input.edited).pipe(Effect.orElseSucceed(() => ""))
  if (Str.isEmpty(hint)) return O.none()
  return O.some({ refusal: O.none(), hint })
})

/**
 * `hook edit` for a file in another checkout: that checkout's own `hook edit`, when its `Hook.command.ts` makes one;
 * else what the four hooks before the fold did there, its oxfmt on the file and then `hook defaults`, `hook shapes`
 * and `hook idioms`, each asked of that checkout.
 */
const elsewhere = Effect.fn("EditOnce.elsewhere")(function* (input: {
  readonly edited: Edited
  readonly payload: string
  readonly here: string
}): Effect.fn.Return<O.Option<LawHookAnswer>, RepoError, Repo | Platform> {
  const asked = yield* askItsCheckout({ hook: "edit", root: input.edited.root, payload: input.payload })
  if (O.isSome(asked)) return yield* askedAnswer({ edited: input.edited, asked: asked.value })
  yield* formatHook(input.payload)
  return yield* lawHooksAnswerOn(input)
})

/**
 * What `hook edit` says for one payload, judged from `here`: the three hooks' refusals as one, or the idioms hint, or
 * none. None as well for a payload it cannot read, a file that is gone, outside a checkout or of an ending oxfmt does
 * not format, a file that changed under the hook, and any failure of the hook itself.
 *
 * @category programs
 */
export const editHookAnswer = Effect.fn("EditOnce.editHookAnswer")(
  function* (input: {
    readonly payload: string
    readonly here: string
  }): Effect.fn.Return<O.Option<LawHookAnswer>, RepoError, Repo | Platform> {
    const edited = yield* editedIn({ payload: input.payload, endings: formatted })
    if (O.isNone(edited)) return O.none()
    const judged = { edited: edited.value, payload: input.payload, here: input.here }
    if (edited.value.root !== input.here) return yield* elsewhere(judged)
    const written = yield* formattedOnce(edited.value)
    if (!written) return O.none()
    return yield* lawHooksAnswerOn(judged)
  },
  Effect.catchCause((cause) =>
    Effect.logDebug("The edit hook failed; a hook never stops an edit", cause).pipe(Effect.as(O.none<LawHookAnswer>()))
  )
)

/**
 * The program of `hook edit`: the refusals on standard error with exit 2, else the idioms hint on standard output with
 * exit 0, else nothing with exit 0.
 *
 * @category programs
 */
export const editHookMain = Effect.fn("EditOnce.editHookMain")(function* (
  payload: string
): Effect.fn.Return<void, HookRefused, Platform | Stdio.Stdio> {
  const answer = yield* fromHere((here) => editHookAnswer({ payload, here }))
  yield* sayAnswer(answer)
})
