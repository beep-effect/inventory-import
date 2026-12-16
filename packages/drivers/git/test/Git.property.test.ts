/**
 * Property laws of `@beep/git`: every exported schema round-trips, and every parser reads back what a renderer of
 * git's wire format writes, over a scripted git.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { assertTrue, strictEqual } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as Num from "effect/Number"
import * as P from "effect/Predicate"
import type * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import type { GitShape } from "@beep/git/Git"
import { Git } from "@beep/git/Git"
import { LogOptions } from "@beep/git/GitCommand"
import {
  DirtyWorktreeError,
  GitCommandError,
  MergeConflictError,
  NonFastForwardError,
  NotARepositoryError,
  NotStubbedError,
  UnknownRefError
} from "@beep/git/GitError"
import type { SubmoduleState } from "@beep/git/GitModels"
import {
  BranchEntry,
  CommitInfo,
  CommitLogEntry,
  ConfigListEntry,
  GitOptions,
  LsFilesEntry,
  LsRemoteEntry,
  LsTreeEntry,
  NameStatusCode,
  NameStatusEntry,
  RefEntry,
  StashEntry,
  StatusEntry,
  SubmoduleStatusEntry,
  WorktreeEntry
} from "@beep/git/GitModels"
import { roundTrips } from "@beep/schema-tests/RoundTrips"

import { fcRuns } from "./support/fcRuns.ts"
import type { GitFailure } from "./support/scriptedGit.ts"
import { cwd, runScripted } from "./support/scriptedGit.ts"

const runs = { arbitrary: fcRuns(100) }

/** A member read over a scripted git whose every run writes the given text. */
interface ParseCase<A> {
  readonly invoke: (git: GitShape) => Effect.Effect<A, GitFailure>
  readonly text: string
}

const parseWith = <A>(parse: ParseCase<A>): Effect.Effect<A, GitFailure> =>
  Git.pipe(
    Effect.flatMap(parse.invoke),
    runScripted(() => ({ stdout: parse.text }))
  )

/** A wire-format law: a schema, values git could write, how git writes them and the member that reads them. */
interface ParserLaw<T, E> {
  readonly name: string
  readonly schema: S.Codec<T, E>
  readonly arbitrary: Arbitrary.Arbitrary<T>
  readonly stringify: (value: T) => string
  readonly invoke: (git: GitShape) => Effect.Effect<T, GitFailure>
}

const parserLaw = <T, E>(law: ParserLaw<T, E>): void => {
  const equivalent = S.toEquivalence(law.schema)
  it.effect.prop(
    `${law.name}: parse/stringify fidelity and canonical rendering idempotence`,
    [law.arbitrary],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, GitFailure> {
      const rendered = law.stringify(value)
      const parsed = yield* parseWith({ invoke: law.invoke, text: rendered })
      assertTrue(equivalent(parsed, value))
      const normalized = law.stringify(parsed)
      const reparsed = yield* parseWith({ invoke: law.invoke, text: normalized })
      assertTrue(equivalent(reparsed, parsed))
      strictEqual(law.stringify(reparsed), normalized)
    }),
    runs
  )
}

const survivesUtf8Decoding = (text: string): boolean => text.isWellFormed()
const noNul = (text: string): boolean => survivesUtf8Decoding(text) && !Str.includes("\0")(text)
const lineField = (text: string): boolean => noNul(text) && !Str.includes("\n")(text) && !Str.includes("\r")(text)
const atom = (text: string): boolean => lineField(text) && !Str.includes(" ")(text) && !Str.includes("\t")(text)
const nonEmpty = (text: string): boolean => noNul(text) && Str.isNonEmpty(text)
const nonEmptyAtom = (text: string): boolean => atom(text) && Str.isNonEmpty(text)
const gitEmitsNoEmptyTreeField = (entries: ReadonlyArray<LsTreeEntry>): boolean =>
  A.every(entries, (entry) => nonEmptyAtom(entry.mode) && nonEmptyAtom(entry.oid) && nonEmpty(entry.path))
const isIndexStageRange = Num.between({ minimum: 0, maximum: 3 })
const isGitIndexStage = (stage: number): boolean =>
  Number.isInteger(stage) && isIndexStageRange(stage) && !Object.is(stage, -0)
const nulStrings = S.String.pipe(
  S.Array,
  Arbitrary.schema,
  Arbitrary.filter((values) => A.every(values, nonEmpty))
)
const lines = S.String.pipe(
  S.Array,
  Arbitrary.schema,
  Arbitrary.filter((values) => A.every(values, (text) => lineField(text) && Str.isNonEmpty(text)))
)
const nulJoin = (values: ReadonlyArray<string>): string =>
  A.isReadonlyArrayEmpty(values) ? "" : `${A.join(values, "\0")}\0`
const lineJoin = (values: ReadonlyArray<string>): string =>
  A.isReadonlyArrayEmpty(values) ? "" : `${A.join(values, "\n")}\n`

describe("Git exported schema property floor", () => {
  roundTrips({ name: "GitCommandError", schema: GitCommandError })
  roundTrips({ name: "NotARepositoryError", schema: NotARepositoryError })
  roundTrips({ name: "UnknownRefError", schema: UnknownRefError })
  roundTrips({ name: "NonFastForwardError", schema: NonFastForwardError })
  roundTrips({ name: "MergeConflictError", schema: MergeConflictError })
  roundTrips({ name: "DirtyWorktreeError", schema: DirtyWorktreeError })
  roundTrips({ name: "LsTreeEntry", schema: LsTreeEntry })
  roundTrips({ name: "NameStatusEntry", schema: NameStatusEntry })
  roundTrips({ name: "CommitInfo", schema: CommitInfo })
  roundTrips({ name: "CommitLogEntry", schema: CommitLogEntry })
  roundTrips({ name: "StatusEntry", schema: StatusEntry })
  roundTrips({ name: "SubmoduleStatusEntry", schema: SubmoduleStatusEntry })
  roundTrips({ name: "LsRemoteEntry", schema: LsRemoteEntry })
  roundTrips({ name: "StashEntry", schema: StashEntry })
  roundTrips({ name: "BranchEntry", schema: BranchEntry })
  roundTrips({ name: "RefEntry", schema: RefEntry })
  roundTrips({ name: "ConfigListEntry", schema: ConfigListEntry })
  roundTrips({ name: "WorktreeEntry", schema: WorktreeEntry })
  roundTrips({ name: "LsFilesEntry", schema: LsFilesEntry })
  roundTrips({ name: "GitOptions", schema: GitOptions })
  roundTrips({ name: "NotStubbedError", schema: NotStubbedError })
})

/** The status letter git writes for each change kind. */
const codes: R.ReadonlyRecord<NameStatusCode, string> = {
  Added: "A",
  Broken: "B",
  Copied: "C",
  Deleted: "D",
  Modified: "M",
  Renamed: "R",
  TypeChanged: "T",
  Unmerged: "U",
  Unknown: "X"
}

/** The line prefix git writes for each submodule state. */
const prefixes: R.ReadonlyRecord<SubmoduleState, string> = {
  Current: " ",
  Uninitialized: "-",
  OutOfSync: "+",
  Conflict: "U"
}

/** The porcelain codes of a rename or a copy, the entries that carry an original path. */
const renameCodes = HashSet.make("R", "C")

const isRenameOrCopy = (entry: NameStatusEntry): boolean =>
  NameStatusCode.is.Renamed(entry.status) || NameStatusCode.is.Copied(entry.status)

const wireNameStatus = (entry: NameStatusEntry): boolean =>
  nonEmpty(entry.path) &&
  (isRenameOrCopy(entry)
    ? P.isNotUndefined(entry.oldPath) && nonEmpty(entry.oldPath)
    : P.isUndefined(entry.oldPath) && P.isUndefined(entry.score))

const nameStatusRecord = (entry: NameStatusEntry): string => {
  const score = P.isUndefined(entry.score) ? "" : `${entry.score}`
  const oldPath = P.isUndefined(entry.oldPath) ? "" : `${entry.oldPath}\0`
  return `${codes[entry.status]}${score}\0${oldPath}${entry.path}\0`
}

const rename = (entry: StatusEntry): boolean => HashSet.has(renameCodes, entry.x) || HashSet.has(renameCodes, entry.y)

const statusRecord = (entry: StatusEntry): string => {
  const origPath = P.isUndefined(entry.origPath) ? "" : `${entry.origPath}\0`
  return `${entry.x}${entry.y} ${entry.path}\0${origPath}`
}

const logHeader = (entry: CommitLogEntry): string =>
  `\0${entry.sha}\0${DateTime.formatIso(entry.authoredAt)}\0${DateTime.formatIso(entry.committedAt)}\0${entry.authorName}\0${entry.authorEmail}\0${entry.subject}\0`
const wireLogHeader = (entry: CommitLogEntry): boolean =>
  noNul(entry.sha) && noNul(entry.authorName) && noNul(entry.authorEmail) && noNul(entry.subject)
const nameOnlyWithoutBody = (entry: CommitLogEntry): boolean =>
  P.isUndefined(entry.changes) && P.isUndefined(entry.body)
const changesOf = (entry: CommitLogEntry): ReadonlyArray<NameStatusEntry> =>
  P.isUndefined(entry.changes) ? [] : entry.changes
const withPathsDerivedFromChanges = (entries: ReadonlyArray<CommitLogEntry>): ReadonlyArray<CommitLogEntry> =>
  A.map(entries, (entry) => {
    const paths = A.map(changesOf(entry), (change) => change.path)
    return CommitLogEntry.make(Struct.assign(entry, { paths }))
  })
const logPathsRecord = (entry: CommitLogEntry): string => {
  const paths = A.isReadonlyArrayEmpty(entry.paths) ? "" : `\n${A.join(entry.paths, "\0")}\0`
  return `${logHeader(entry)}${paths}`
}
const logChangesRecord = (entry: CommitLogEntry): string => {
  const body = pipe(changesOf(entry), A.map(nameStatusRecord), A.join(""))
  return `${logHeader(entry)}${Str.isEmpty(body) ? "" : `\n${body}`}`
}

const worktreeRecord = (entry: WorktreeEntry): string =>
  A.join(
    [
      `worktree ${entry.path}`,
      ...(P.isUndefined(entry.head) ? [] : [`HEAD ${entry.head}`]),
      ...(P.isUndefined(entry.branch) ? [] : [`branch ${entry.branch}`]),
      ...(entry.detached ? ["detached"] : []),
      ...(entry.bare ? ["bare"] : []),
      ...(P.isUndefined(entry.locked) ? [] : [`locked ${entry.locked}`]),
      ...(entry.prunable ? ["prunable gitdir file points to non-existent location"] : []),
      "",
      ""
    ],
    "\0"
  )

const submoduleRecord = (entry: SubmoduleStatusEntry): string => {
  const describe = P.isUndefined(entry.describe) ? "" : ` (${entry.describe})`
  return `${prefixes[entry.state]}${entry.sha} ${entry.path}${describe}`
}

describe("Git parser and formatter property floor", () => {
  parserLaw({
    name: "NUL paths (untrackedFiles)",
    schema: S.Array(S.String),
    arbitrary: nulStrings,
    stringify: nulJoin,
    invoke: (git) => git.untrackedFiles(cwd, {})
  })
  parserLaw({
    name: "NUL paths (checkIgnore)",
    schema: S.Array(S.String),
    arbitrary: nulStrings,
    stringify: nulJoin,
    invoke: (git) => git.checkIgnore(cwd, ["file"], {})
  })
  parserLaw({
    name: "configGetAll preserves empty values",
    schema: S.Array(S.String),
    arbitrary: S.String.pipe(
      S.Array,
      Arbitrary.schema,
      Arbitrary.filter((values) => A.every(values, noNul))
    ),
    stringify: nulJoin,
    invoke: (git) => git.configGetAll(cwd, "a.b", {})
  })
  parserLaw({
    name: "tagList",
    schema: S.Array(S.String),
    arbitrary: lines,
    stringify: lineJoin,
    invoke: (git) => git.tagList(cwd, {})
  })
  parserLaw({
    name: "revList",
    schema: S.Array(S.String),
    arbitrary: lines,
    stringify: lineJoin,
    invoke: (git) => git.revList(cwd, "HEAD", {})
  })

  const trees = S.Array(LsTreeEntry)
  parserLaw({
    name: "lsTree preserves raw path bytes",
    schema: trees,
    arbitrary: Arbitrary.schema(trees).pipe(Arbitrary.filter(gitEmitsNoEmptyTreeField)),
    stringify: (entries) =>
      pipe(
        entries,
        A.map((entry) => `${entry.mode} ${entry.type} ${entry.oid}\t${entry.path}`),
        nulJoin
      ),
    invoke: (git) => git.lsTree(cwd, "HEAD", {})
  })

  const files = S.Array(LsFilesEntry)
  parserLaw({
    name: "lsFiles preserves raw path bytes and stages",
    schema: files,
    arbitrary: Arbitrary.schema(files).pipe(
      Arbitrary.filter((entries) =>
        A.every(
          entries,
          (entry) =>
            nonEmptyAtom(entry.mode) && nonEmptyAtom(entry.oid) && nonEmpty(entry.path) && isGitIndexStage(entry.stage)
        )
      )
    ),
    stringify: (entries) =>
      pipe(
        entries,
        A.map((entry) => `${entry.mode} ${entry.oid} ${entry.stage}\t${entry.path}`),
        nulJoin
      ),
    invoke: (git) => git.lsFiles(cwd, {})
  })

  const names = S.Array(NameStatusEntry)
  parserLaw({
    name: "nameStatus preserves rename/copy ordering and path bytes",
    schema: names,
    arbitrary: Arbitrary.schema(names).pipe(Arbitrary.filter((entries) => A.every(entries, wireNameStatus))),
    stringify: (entries) => pipe(entries, A.map(nameStatusRecord), A.join("")),
    invoke: (git) => git.nameStatus(cwd, { base: "HEAD" })
  })

  const status = StatusEntry.Collection
  parserLaw({
    name: "status preserves reverse rename ordering and raw path bytes",
    schema: status,
    arbitrary: Arbitrary.schema(status).pipe(
      Arbitrary.filter((entries) =>
        A.every(
          entries,
          (entry) =>
            nonEmpty(entry.path) &&
            (rename(entry)
              ? P.isNotUndefined(entry.origPath) && nonEmpty(entry.origPath)
              : P.isUndefined(entry.origPath))
        )
      )
    ),
    stringify: (entries) => pipe(entries, A.map(statusRecord), A.join("")),
    invoke: (git) => git.status(cwd, {})
  })

  parserLaw({
    name: "commitInfo preserves the complete untrimmed message",
    schema: CommitInfo,
    arbitrary: Arbitrary.schema(CommitInfo).pipe(
      Arbitrary.filter((entry) => noNul(entry.sha) && entry.message.isWellFormed())
    ),
    stringify: (entry) => `${entry.sha}\0${entry.signatureStatus}\0${entry.message}`,
    invoke: (git) => git.commitInfo(cwd, {})
  })

  const log = S.Array(CommitLogEntry)
  parserLaw({
    name: "log preserves empty authors, an empty subject, timestamp instants, and raw path bytes",
    schema: log,
    arbitrary: Arbitrary.schema(log).pipe(
      Arbitrary.filter((entries) =>
        A.every(
          entries,
          (entry) =>
            wireLogHeader(entry) &&
            nameOnlyWithoutBody(entry) &&
            A.every(entry.paths, (path) => noNul(path) && Str.isNonEmpty(path))
        )
      )
    ),
    stringify: (entries) => pipe(entries, A.map(logPathsRecord), A.join("")),
    invoke: (git) => git.log(cwd, LogOptions.make({}))
  })

  parserLaw({
    name: "log --name-status preserves every change record and derives paths from the new paths",
    schema: log,
    arbitrary: Arbitrary.schema(log).pipe(
      Arbitrary.filter((entries) =>
        A.every(
          entries,
          (entry) =>
            wireLogHeader(entry) &&
            P.isUndefined(entry.body) &&
            P.isNotUndefined(entry.changes) &&
            A.every(entry.changes, wireNameStatus)
        )
      ),
      Arbitrary.map(withPathsDerivedFromChanges)
    ),
    stringify: (entries) => pipe(entries, A.map(logChangesRecord), A.join("")),
    invoke: (git) => git.log(cwd, LogOptions.make({ nameStatus: true }))
  })

  const remote = S.Array(LsRemoteEntry)
  parserLaw({
    name: "lsRemote",
    schema: remote,
    arbitrary: Arbitrary.schema(remote).pipe(
      Arbitrary.filter((entries) =>
        A.every(entries, (entry) => lineField(entry.sha) && !Str.includes("\t")(entry.sha) && lineField(entry.ref))
      )
    ),
    stringify: (entries) =>
      pipe(
        entries,
        A.map((entry) => `${entry.sha}\t${entry.ref}`),
        lineJoin
      ),
    invoke: (git) => git.lsRemote(cwd, "origin", {})
  })

  const stashes = S.Array(StashEntry)
  parserLaw({
    name: "stashList",
    schema: stashes,
    arbitrary: Arbitrary.schema(stashes).pipe(
      Arbitrary.filter((entries) =>
        A.every(
          entries,
          (entry) =>
            noNul(entry.ref) &&
            !Str.includes("\u001f")(entry.ref) &&
            noNul(entry.sha) &&
            !Str.includes("\u001f")(entry.sha) &&
            noNul(entry.message)
        )
      )
    ),
    stringify: (entries) =>
      pipe(
        entries,
        A.map((entry) => `${entry.ref}\u001f${entry.sha}\u001f${entry.message}`),
        nulJoin
      ),
    invoke: (git) => git.stashList(cwd)
  })

  const branches = S.Array(BranchEntry)
  parserLaw({
    name: "branchList",
    schema: branches,
    arbitrary: Arbitrary.schema(branches).pipe(
      Arbitrary.filter((entries) => A.every(entries, (entry) => lineField(entry.name) && lineField(entry.sha)))
    ),
    stringify: (entries) =>
      pipe(
        entries,
        A.map((entry) => `${entry.current ? "*" : " "}\0${entry.name}\0${entry.sha}`),
        lineJoin
      ),
    invoke: (git) => git.branchList(cwd, {})
  })

  const refs = S.Array(RefEntry)
  parserLaw({
    name: "forEachRef",
    schema: refs,
    arbitrary: Arbitrary.schema(refs).pipe(
      Arbitrary.filter((entries) => A.every(entries, (entry) => lineField(entry.ref) && lineField(entry.sha)))
    ),
    stringify: (entries) =>
      pipe(
        entries,
        A.map((entry) => `${entry.ref}\0${entry.sha}\0${entry.objectType}`),
        lineJoin
      ),
    invoke: (git) => git.forEachRef(cwd, {})
  })

  const config = S.Array(ConfigListEntry)
  parserLaw({
    name: "configList preserves newlines in values",
    schema: config,
    arbitrary: Arbitrary.schema(config).pipe(
      Arbitrary.filter((entries) => A.every(entries, (entry) => lineField(entry.key) && noNul(entry.value)))
    ),
    stringify: (entries) =>
      pipe(
        entries,
        A.map((entry) => `${entry.key}\n${entry.value}`),
        nulJoin
      ),
    invoke: (git) => git.configList(cwd, {})
  })

  const worktrees = S.Array(WorktreeEntry)
  parserLaw({
    name: "worktreeList preserves optional flags and annotations",
    schema: worktrees,
    arbitrary: Arbitrary.schema(worktrees).pipe(
      Arbitrary.filter((entries) =>
        A.every(
          entries,
          (entry) =>
            nonEmpty(entry.path) &&
            A.every([entry.head, entry.branch, entry.locked], (value) => P.isUndefined(value) || noNul(value))
        )
      )
    ),
    stringify: (entries) => pipe(entries, A.map(worktreeRecord), A.join("")),
    invoke: (git) => git.worktreeList(cwd)
  })

  const submodules = S.Array(SubmoduleStatusEntry)
  parserLaw({
    name: "submoduleStatus within Git's line-based path limitations",
    schema: submodules,
    arbitrary: Arbitrary.schema(submodules).pipe(
      Arbitrary.filter((entries) =>
        A.every(
          entries,
          (entry) =>
            atom(entry.sha) &&
            lineField(entry.path) &&
            !Str.includes(" (")(entry.path) &&
            (P.isUndefined(entry.describe) || (lineField(entry.describe) && !Str.includes(" (")(entry.describe)))
        )
      )
    ),
    stringify: (entries) => pipe(entries, A.map(submoduleRecord), lineJoin),
    invoke: (git) => git.submoduleStatus(cwd, {})
  })

  it.effect.prop(
    "StatusEntry format preserves raw paths and explicitly requested arrow renames",
    [StatusEntry.pipe(S.Array, Arbitrary.schema)],
    Effect.fnUntraced(function* ([entries]): Effect.fn.Return<void> {
      const plain = pipe(
        entries,
        A.map((entry) => `${entry.x}${entry.y} ${entry.path}`),
        A.join("\n")
      )
      strictEqual(StatusEntry.format(entries, {}), plain)
      const arrows = pipe(
        entries,
        A.map(
          (entry) =>
            `${entry.x}${entry.y} ${P.isUndefined(entry.origPath) ? entry.path : `${entry.origPath} -> ${entry.path}`}`
        ),
        A.join("\n")
      )
      strictEqual(StatusEntry.format(entries, { renames: "Arrow" }), arrows)
    }),
    runs
  )

  it.effect.prop(
    "StatusEntry line formatting is idempotent through the representable porcelain subset",
    [
      StatusEntry.pipe(
        S.Array,
        Arbitrary.schema,
        Arbitrary.filter((entries) =>
          A.every(
            entries,
            (entry) => !rename(entry) && P.isUndefined(entry.origPath) && lineField(entry.path) && nonEmpty(entry.path)
          )
        )
      )
    ],
    Effect.fnUntraced(function* ([entries]): Effect.fn.Return<void, GitFailure> {
      const rendered = StatusEntry.format(entries, {})
      const text = Str.isEmpty(rendered) ? "" : pipe(rendered, Str.split("\n"), nulJoin)
      const parsed = yield* parseWith({ invoke: (git) => git.status(cwd, {}), text })
      strictEqual(
        StatusEntry.format(parsed, {}),
        rendered,
        'a clean tree renders as "", the empty -z stream, not one empty record'
      )
      assertTrue(StatusEntry.Collection.equivalence(parsed, entries))
    }),
    runs
  )

  it.effect.prop(
    "remote short-name formatting is stable and recovers the advertised name",
    [
      Arbitrary.schema(S.String).pipe(
        Arbitrary.filter((name) => !Str.endsWith("^{}")(name) && !Str.startsWith("refs/")(name))
      )
    ],
    Effect.fnUntraced(function* ([name]): Effect.fn.Return<void> {
      for (const prefix of ["refs/heads/", "refs/tags/", "refs/remotes/"]) {
        const formatted = LsRemoteEntry.shortName(`${prefix}${name}^{}`)
        strictEqual(formatted, name)
        strictEqual(LsRemoteEntry.shortName(formatted), formatted)
      }
    }),
    runs
  )
})
