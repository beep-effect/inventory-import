/**
 * `hook edit`, the one hook after an edit: it reads the edited file once, formats that text with its checkout's oxfmt
 * on standard input, writes it once, and then runs the laws of `hook defaults`, `hook shapes` and `hook idioms` on the
 * file as written, saying what those three say, in that order. The one thing not to break: it never refuses on its own
 * account and never fails, so it ends with exit 0 or the laws' exit 2, and it writes the file only while the file
 * still holds, byte for byte, the text it read.
 *
 * **Details**
 *
 * Claude Code starts every hook of one event at the same time. The four commands before this one (`laws format-hook`
 * and the three law hooks) therefore ran at once, the formatter writing the file while the laws read it, so a law
 * could judge the text before the formatter or after it. This hook formats first and judges what it wrote. The laws
 * run under a deadline that leaves room inside the settings' 20 s timeout; the write is never cut short.
 *
 * A file in another checkout is that checkout's to judge: its own `hook edit` when it makes one and answers it, else
 * its oxfmt on the file and its three hooks, as before the fold.
 *
 * @packageDocumentation
 */

import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import type * as Path from "effect/Path"
import type * as Stdio from "effect/Stdio"
import * as Str from "effect/String"
import type * as Digest from "effect/crypto/Digest"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type { HookRefused } from "../../Cli.errors.ts"
import { RepoError } from "../../Cli.errors.ts"
import type { ToolAnswer } from "../../Repo.service.ts"
import { Repo } from "../../Repo.service.ts"
import { formatHook, formatted } from "../Laws/FormatHook.task.ts"
import type { Edited, LawHookAnswer } from "./EditHook.task.ts"
import { askItsCheckout, editedIn, fromHere, idiomHints, lawHooksAnswerOn, sayAnswer } from "./EditHook.task.ts"
import { codeFile } from "./Hook.rules.ts"
import { EditWrite } from "./Hook.schema.ts"

/** What the hook needs of the platform: files, paths, processes and a digest. */
type Platform = FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner | Digest.Digest

/**
 * How long the laws may take once the file is written: past it the hook says nothing and exits 0, inside the 20 s
 * timeout the hook's entry in Claude Code's project settings gives it, past which Claude Code would kill it and show
 * the person an error.
 *
 * @category constants
 */
export const EDIT_HOOK_DEADLINE = Duration.seconds(15)

/**
 * Runs a stage of the hook under {@link EDIT_HOOK_DEADLINE}: its answer, or none once the deadline passes.
 *
 * @category combinators
 */
export const withinDeadline = <A, E, R>(stage: Effect.Effect<O.Option<A>, E, R>): Effect.Effect<O.Option<A>, E, R> =>
  stage.pipe(Effect.timeoutOption(EDIT_HOOK_DEADLINE), Effect.map(O.flatten))

/** The byte order mark a file may begin with; it is kept as the file had it, and oxfmt never sees it. */
const byteOrderMark = "﻿"

/** A file's bytes as text, byte for byte: a byte order mark stays in the text, and bytes that are not UTF-8 fail. */
const exactText = (input: { readonly file: string; readonly bytes: Uint8Array }): Effect.Effect<string, RepoError> =>
  Effect.try({
    try: () => new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(input.bytes),
    catch: () => RepoError.make({ path: input.file, message: `${input.file}: not UTF-8, left as it is` })
  })

/**
 * The text as the checkout's oxfmt formats it, given on standard input under the file's path from the checkout's
 * root (the checkout is its folder), so `.oxfmtrc.json`, its overrides and its ignores apply as they do to the file.
 * A byte order mark is taken off before and put back after. The text is kept as it is where the checkout has no
 * oxfmt, oxfmt refuses it (a syntax error) or oxfmt ignores the file (it prints the text back).
 */
const formattedText = Effect.fn("EditOnce.formattedText")(function* (input: {
  readonly root: string
  readonly file: string
  readonly source: string
}): Effect.fn.Return<string, RepoError, Repo> {
  const repo = yield* Repo
  const oxfmt = repo.join(input.root, "node_modules", ".bin", "oxfmt")
  if (!(yield* repo.exists(oxfmt))) return input.source
  const mark = Str.startsWith(byteOrderMark)(input.source) ? byteOrderMark : ""
  const body = Str.replace(/^﻿/, "")(input.source)
  const answer = yield* repo.run(oxfmt, [`--stdin-filepath=${repo.relative(input.file, input.root)}`], {
    cwd: input.root,
    stdin: body
  })
  return answer.code === 0 && Str.isNonEmpty(answer.stdout) ? `${mark}${answer.stdout}` : input.source
})

/**
 * Reads the file once, formats it and writes it once, only when the text changed and the file still holds, byte for
 * byte, what was read. A file that is not UTF-8 is neither formatted nor written.
 *
 * @category programs
 */
export const formattedOnce = Effect.fn("EditOnce.formattedOnce")(function* (
  edited: Edited
): Effect.fn.Return<EditWrite, RepoError, Repo> {
  const repo = yield* Repo
  const bytes = yield* repo.bytes(edited.file)
  const read = yield* Effect.option(exactText({ file: edited.file, bytes }))
  if (O.isNone(read)) return "Undecoded"
  const final = yield* formattedText({ root: edited.root, file: edited.file, source: read.value })
  if (final === read.value) return "Kept"
  const now = yield* repo.bytes(edited.file)
  const still = yield* Effect.option(exactText({ file: edited.file, bytes: now }))
  if (!O.contains(still, read.value)) return "ChangedUnder"
  yield* repo.writeBytes(edited.file, new TextEncoder().encode(final))
  return "Written"
})

/** Whether another checkout's `hook edit` answered: it passed (exit 0) or refused with words (exit 2). */
const answered = ({ code, stderr }: ToolAnswer): boolean => code === 0 || (code === 2 && Str.isNonEmpty(stderr))

/**
 * What another checkout's own `hook edit` said, as this hook says it. A refusal is its standard error, which already
 * carries that checkout's idioms hint after the refusals. A pass gets the idioms hint for a code file, rendered here
 * as `hook idioms` renders it for another checkout: that checkout's standard output is not passed on.
 */
const askedAnswer = Effect.fn("EditOnce.askedAnswer")(function* (input: {
  readonly edited: Edited
  readonly asked: ToolAnswer
}): Effect.fn.Return<O.Option<LawHookAnswer>, never, Repo | Platform> {
  if (input.asked.code === 2) return O.some({ refusal: O.some(input.asked.stderr), hint: "" })
  if (O.isNone(Str.match(codeFile)(input.edited.file))) return O.none()
  const hint = yield* idiomHints(input.edited).pipe(Effect.orElseSucceed(() => ""))
  if (Str.isEmpty(hint)) return O.none()
  return O.some({ refusal: O.none(), hint })
})

/**
 * `hook edit` for a file in another checkout: that checkout's own `hook edit`, when its `Hook.command.ts` makes one
 * and it answers with exit 0 or 2; else what the four hooks before the fold did there, its oxfmt on the file and then
 * `hook defaults`, `hook shapes` and `hook idioms`, each asked of that checkout. The judging runs under the deadline;
 * the asking of that checkout's `hook edit` and the formatting do not, because each writes the file.
 */
const elsewhere = Effect.fn("EditOnce.elsewhere")(function* (input: {
  readonly edited: Edited
  readonly payload: string
  readonly here: string
}): Effect.fn.Return<O.Option<LawHookAnswer>, RepoError, Repo | Platform> {
  const asked = yield* askItsCheckout({ hook: "edit", root: input.edited.root, payload: input.payload })
  const settled = O.filter(asked, answered)
  if (O.isSome(settled)) return yield* withinDeadline(askedAnswer({ edited: input.edited, asked: settled.value }))
  yield* formatHook(input.payload)
  return yield* withinDeadline(lawHooksAnswerOn(input))
})

/**
 * What `hook edit` says for one payload, judged from `here`: the three hooks' refusals and the idioms hint, or none.
 * None as well for a payload it cannot read, a file that is gone, outside a checkout or of an ending oxfmt does not
 * format, a file that changed under the hook, laws that outlast the deadline, and any failure of the hook itself.
 */
const editHookAnswer = Effect.fn("EditOnce.editHookAnswer")(
  function* (input: {
    readonly payload: string
    readonly here: string
  }): Effect.fn.Return<O.Option<LawHookAnswer>, RepoError, Repo | Platform> {
    const edited = yield* editedIn({ payload: input.payload, endings: formatted })
    if (O.isNone(edited)) return O.none()
    const judged = { edited: edited.value, payload: input.payload, here: input.here }
    if (edited.value.root !== input.here) return yield* elsewhere(judged)
    const written = yield* formattedOnce(edited.value)
    if (EditWrite.is.ChangedUnder(written)) return O.none()
    return yield* withinDeadline(lawHooksAnswerOn(judged))
  },
  Effect.catchCause((cause) =>
    Effect.logDebug("The edit hook failed; a hook never stops an edit", cause).pipe(Effect.as(O.none<LawHookAnswer>()))
  )
)

/**
 * The program of `hook edit`: the refusals on standard error with exit 2, the idioms hint after them; else the
 * idioms hint on standard output with exit 0; else nothing with exit 0.
 *
 * @category programs
 */
export const editHookMain = Effect.fn("EditOnce.editHookMain")(function* (
  payload: string
): Effect.fn.Return<void, HookRefused, Platform | Stdio.Stdio> {
  const answer = yield* fromHere((here) => editHookAnswer({ payload, here }))
  yield* sayAnswer(answer)
})
