/**
 * Report the last observed edit program per session in the clone's retained records.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Str from "effect/String"

import type { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { isolatedGit } from "../../internal/isolatedGit.ts"
import type { EditRecord } from "./EditOnce.schema.ts"
import { EditOutcome } from "./EditOnce.schema.ts"
import { EditRecords } from "./EditRecords.service.ts"
import { within } from "./Hook.task.ts"

const byTime = Order.mapInput(DateTime.Order, (entry: EditRecord) => entry.at)
const short = (value: O.Option<string>) =>
  value.pipe(
    O.map(Str.takeLeft(12)),
    O.getOrElse(() => "unknown")
  )

const sessionLine = (group: A.NonEmptyReadonlyArray<EditRecord>) => {
  const last = A.lastNonEmpty(group)
  const passed = A.findLast(group, (entry) => EditOutcome.is.Passed(entry.outcome)).pipe(
    O.map((entry) => DateTime.formatIso(entry.at)),
    O.getOrElse(() => "none")
  )
  return A.join(
    [
      short(last.harness),
      short(last.sessionHash),
      DateTime.formatIso(last.at),
      last.outcome,
      short(last.hookRoute),
      short(last.hookRevision),
      short(last.hookDigest),
      passed
    ],
    "  "
  )
}

/**
 * Group only identified calls. A recent skip or failure stays visible alongside the previous pass.
 *
 * @category formatting
 */
export const sessionReport = (entries: ReadonlyArray<EditRecord>): string => {
  const known = A.filter(entries, (entry) => O.isSome(entry.sessionHash))
  const groups = A.groupBy(A.sort(known, byTime), (entry) => O.getOrElse(entry.sessionHash, () => ""))
  return A.join(
    [
      `Unattributed file records: ${entries.length - known.length}`,
      "Harness  Session  Last seen (UTC)  Outcome  Route  Source HEAD  Hook digest  Last pass (UTC)",
      ...R.collect(groups, (_, group) => sessionLine(group))
    ],
    "\n"
  )
}

/**
 * Compare observed revisions with the last fetched main. Never fetch while reading diagnostics.
 *
 * @category programs
 */
const readSessions = Effect.fn("HookSessions.readSessions")(function* (): Effect.fn.Return<
  string,
  RepoError,
  Repo | EditRecords
> {
  const repo = yield* Repo
  const records = yield* EditRecords
  const main = yield* isolatedGit(repo).run("git", ["rev-parse", "--verify", "refs/remotes/origin/main"])
  const revision = main.code === 0 ? Str.takeLeft(Str.trim(main.stdout), 12) : "unknown"
  const entries = yield* records.read
  return `Fetched main: ${revision}\n${sessionReport(entries)}`
})

/**
 * Read the retained edit records from this clone.
 *
 * @category programs
 */
export const hookSessions = readSessions().pipe(within(EditRecords.layer))
