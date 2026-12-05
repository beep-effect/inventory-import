/**
 * Resolve named subjects and explicitly recorded outcomes in the pinned repository history.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { BriefingCandidate, BriefingEvent, BriefingEvidence, BriefingSubject } from "@beep/agent-record-model/Briefing"
import { Agreement } from "@beep/agent-record-model/Outcome"

import type { RepoError } from "../../Cli.errors.ts"
import type { Repo } from "../../Repo.service.ts"
import { GovernsLine } from "../Laws/Comments.schema.ts"
import { Frontmatter } from "./Corpus.schema.ts"
import { decisionRecords } from "./DecisionOutcomes.task.ts"
import { blameLines } from "./Rework.rules.ts"
import { enrolledHistory } from "./Units.task.ts"

const subjectKey = S.toEquivalence(BriefingSubject)
const packageName = S.decodeOption(S.Struct({ name: S.NonEmptyString }).pipe(S.fromJsonString))
const pathsOf = Str.split("\0")

/**
 * Read the current subject inventory and evidence explicitly tied to its files.
 *
 * @category programs
 */
export const briefingEvidence = Effect.fn("docs.briefingEvidence")(function* (input: {
  readonly repository: string
  readonly enrollment: string
  readonly through: string
}): Effect.fn.Return<string, RepoError | S.SchemaError, Repo> {
  const history = yield* enrolledHistory({ ...input, merge: O.some(input.through) })
  const { git, merge: through, repository } = history
  const tree = yield* git("ls-tree", "-rz", "--name-only", through)
  const files = pathsOf(tree)
  const packages = A.filter(files, (file) => file === "package.json" || Str.endsWith("/package.json")(file))
  const inventory = yield* Effect.forEach(
    packages,
    Effect.fnUntraced(function* (file): Effect.fn.Return<
      O.Option<{ readonly subject: BriefingSubject; readonly prefix: string }>,
      RepoError
    > {
      const text = yield* git("show", `${through}:${file}`)
      const subject = O.flatMap(packageName(text), ({ name }) => BriefingSubject.makeOption({ kind: "Package", name }))
      return O.map(subject, (subject) => ({ subject, prefix: Str.slice(0, -"package.json".length)(file) }))
    }),
    { concurrency: 8 }
  )
  const skills = A.flatMap(files, (file) => {
    const match = /^(\.agents\/skills\/([^/]+)\/)SKILL\.md$/.exec(file)
    const prefix = match?.[1]
    const name = match?.[2]
    if (prefix === undefined || name === undefined) return []
    return BriefingSubject.makeOption({ kind: "Skill", name }).pipe(
      O.map((subject) => ({ subject, prefix })),
      O.toArray
    )
  })
  const entries = [...A.getSomes(inventory), ...skills]
  const subjects = A.dedupeWith(
    A.map(entries, ({ subject }) => subject),
    subjectKey
  )
  const owningSubjects = (file: string) => {
    const owners = A.filter(entries, ({ prefix }) => Str.startsWith(prefix)(file))
    const depth = A.reduce(owners, 0, (size, owner) => Math.max(size, owner.prefix.length))
    return A.map(
      A.filter(owners, (owner) => owner.prefix.length === depth),
      ({ subject }) => subject
    )
  }
  const associate = ({ event, paths }: { readonly event: BriefingEvent; readonly paths: ReadonlyArray<string> }) =>
    A.map(A.dedupeWith(A.flatMap(paths, owningSubjects), subjectKey), (subject) =>
      BriefingCandidate.make({ repository, subject, link: "Stated", event })
    )
  const decisions = yield* decisionRecords(history)
  const decisionsAgainst = A.flatMap(decisions, ({ outcome, frontmatter }) => {
    if (!Agreement.is.Against(outcome.agreement) || !Frontmatter.guards.Mapping(frontmatter)) return []
    const declaration = S.decodeUnknownOption(S.Struct({ governs: S.Array(GovernsLine), date: S.String }))(
      frontmatter.fields
    )
    return A.flatMap(O.toArray(declaration), ({ governs, date }) => {
      const event = S.decodeOption(BriefingEvent)({
        kind: "DecisionAgainst",
        at: `${date}T00:00:00Z`,
        reference: outcome.decision
      })
      return A.flatMap(O.toArray(event), (event) => associate({ event, paths: A.map(governs, ({ file }) => file) }))
    })
  })
  const revertLog = yield* git(
    "log",
    "-z",
    "--first-parent",
    "--grep=^This reverts commit ",
    "--format=%H%n%cI%n%b",
    through
  )
  const namedReverts = pathsOf(revertLog)
  const reverts = yield* Effect.forEach(
    A.filter(namedReverts, Str.isNonEmpty),
    Effect.fnUntraced(function* (record): Effect.fn.Return<ReadonlyArray<BriefingCandidate>, RepoError> {
      const [sha, at] = Str.split(record, "\n")
      const target = /^This reverts commit ([a-f0-9]{40})(?:\.|,|$)/m.exec(record)?.[1]
      if (target === undefined || !A.contains(history.history, target) || target === sha) return []
      const event = S.decodeUnknownOption(BriefingEvent)({ kind: "Revert", at, reference: sha })
      if (O.isNone(event)) return []
      const changed = (commit: string) => {
        const offset = A.findFirstIndex(history.history, (candidate) => candidate === commit)
        const parent = O.flatMap(offset, (index) => A.get(history.history, index + 1))
        return git(
          "diff-tree",
          "--no-renames",
          "--no-commit-id",
          "--name-only",
          "-r",
          "-z",
          ...O.match(parent, { onNone: () => ["--root"], onSome: (base) => [base] }),
          commit
        ).pipe(Effect.map(pathsOf))
      }
      const original = yield* changed(target)
      const reverted = yield* changed(sha)
      return associate({
        event: event.value,
        paths: A.filter(reverted, (file) => Str.isNonEmpty(file) && A.contains(original, file))
      })
    }),
    { concurrency: 4 }
  )
  const heldLedger = "goals/package-quality-loop/held.md"
  const holds = yield* A.contains(files, heldLedger)
    ? Effect.gen(function* () {
        const ledger = yield* git("show", `${through}:${heldLedger}`)
        const provenance = yield* git("blame", "--first-parent", "--line-porcelain", through, "--", heldLedger)
        const byLine = R.fromEntries(A.map(blameLines(provenance), ({ line, commit }) => [`${line}`, commit] as const))
        const rows = A.flatMap(Str.split(ledger, "\n"), (text, index) => {
          const file = /^\| `([^:`]+):\d+` \|/.exec(text)?.[1]
          const line = index + 1
          const commit = R.get(byLine, `${line}`)
          return O.all({ file: O.fromUndefinedOr(file), commit }).pipe(
            O.map((row) => ({ ...row, line })),
            O.toArray
          )
        })
        const dates = yield* Effect.forEach(
          A.dedupe(A.map(rows, (row) => row.commit)),
          (commit) =>
            git("show", "-s", "--format=%cI", commit).pipe(Effect.map((date) => [commit, Str.trim(date)] as const)),
          { concurrency: 4 }
        )
        const byCommit = R.fromEntries(dates)
        return A.flatMap(rows, ({ file, line, commit }) =>
          A.flatMap(O.toArray(R.get(byCommit, commit)), (at) => {
            const event = S.decodeOption(BriefingEvent)({
              kind: "QualityHold",
              at,
              reference: `${through}:${heldLedger}#L${line}`
            })
            return A.flatMap(O.toArray(event), (event) => associate({ event, paths: [file] }))
          })
        )
      })
    : Effect.succeed(A.empty<BriefingCandidate>())
  return yield* S.encodeEffect(S.fromJsonString(BriefingEvidence))(
    BriefingEvidence.make({ through, subjects, candidates: [...decisionsAgainst, ...A.flatten(reverts), ...holds] })
  )
})
