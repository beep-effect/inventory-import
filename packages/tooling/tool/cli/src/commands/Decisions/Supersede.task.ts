/**
 * `decisions supersede [file...]`: the other end of a new decision's `supersedes:`, written by the command and never by
 * hand. For each old decision a new one names, it adds the answering entry to the old file's `superseded_by:`, and
 * sets its `state: superseded` when the entry names the whole decision; one replaced in part stays `answered`. Those
 * are the only edits the freeze lets into a decision `main` holds as answered.
 *
 * Run again, it writes nothing: an entry already there is not written twice. When an entry of a named decision's
 * `supersedes:` is no list or names no decision file, or the named decision is still open (an open decision supersedes
 * nothing), it says which and writes nothing at all.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Result from "effect/Result"

import type { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { err, out } from "../../Report.schema.ts"
import { inventory } from "./Decisions.check.ts"
import { field, isDecisionFile } from "./Decisions.rules.ts"
import { SupersedeFinding } from "./Decisions.schema.ts"
import { decisionFileOf, markedText, wantedMarks } from "./Supersession.rules.ts"

/**
 * The line each finding of `decisions supersede` prints.
 *
 * @category rendering
 */
export const supersedeSentence: (finding: SupersedeFinding) => Line = SupersedeFinding.match({
  Marked: ({ file, entry, state }) => out(`decisions supersede  ${file}: superseded_by: ${entry}; state: ${state}`),
  Refused: ({ file, line, said }) =>
    err(
      `decisions supersede FAIL  ${file}:${line}: supersedes: ${said}. Name each decision by its path from the root\n` +
        "    without .md, a part after # (explorations/knowledge-format/decisions/2026-12-03-a-decision-is-named-by-its-path-without-md.md).\n" +
        "    Nothing was written."
    ),
  Unmarkable: ({ file, said }) => err(`decisions supersede FAIL  ${file} cannot be marked: ${said}.`),
  Stranger: ({ named, file }) =>
    err(
      `decisions supersede FAIL  ${named} (${file} from the root) is not a decision file under decisions/,\n` +
        "    explorations/*/decisions/ or goals/*/decisions/. Name the new decision, as a path from the root or from here.\n" +
        "    Nothing was written."
    ),
  Nothing: () => out("decisions supersede  every decision a supersedes: names is marked: nothing to write")
})

/**
 * Marks each old decision the new decisions named (every decision when none is) supersede.
 *
 * @category tasks
 */
export const supersedeDecisions = Effect.fn("Decisions.supersede")(function* (
  named: ReadonlyArray<string>
): Effect.fn.Return<ReadonlyArray<SupersedeFinding>, RepoError, Repo | FileSystem.FileSystem> {
  const repo = yield* Repo
  const found = (yield* inventory()).files
  const files = A.filter(found, isDecisionFile)
  // A file is named from the folder the command was started in, or absolutely; read from the root.
  const given = A.map(named, (one) => ({
    named: one,
    file: decisionFileOf(repo.relative(repo.resolve(one), repo.root))
  }))
  const from = A.map(given, (one) => one.file)
  const strangers = A.filter(given, (one) => !A.contains(files, one.file))
  if (A.isReadonlyArrayNonEmpty(strangers)) return A.map(strangers, (one) => SupersedeFinding.cases.Stranger.make(one))
  const read = yield* Effect.forEach(
    files,
    (file) => Effect.map(repo.text(repo.join(repo.root, file)), (text) => ({ file, text })),
    { concurrency: 1 }
  )
  const wanted = wantedMarks({ files: read, from })
  if (Result.isFailure(wanted)) return wanted.failure
  const done = yield* Effect.forEach(
    wanted.success,
    Effect.fnUntraced(function* (marks): Effect.fn.Return<ReadonlyArray<SupersedeFinding>, RepoError, Repo> {
      const path = repo.join(repo.root, marks.old)
      const text = yield* repo.text(path)
      const marked = markedText({ file: marks.old, text, entries: marks.entries, whole: marks.whole })
      if (Result.isFailure(marked)) return [marked.failure]
      if (O.isNone(marked.success)) return A.empty<SupersedeFinding>()
      const written = marked.success.value
      yield* repo.write(path, written)
      const state = O.getOrElse(field("state")(written), () => "not said")
      return A.map(marks.entries, (entry) => SupersedeFinding.cases.Marked.make({ file: marks.old, entry, state }))
    }),
    { concurrency: 1 }
  )
  const all = A.flatten(done)
  return A.isReadonlyArrayEmpty(all) ? A.of<SupersedeFinding>(SupersedeFinding.cases.Nothing.make({})) : all
})
