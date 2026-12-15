/**
 * Cut replay candidates: for each merge an enrolled repository's outcomes mark as reworked or reverted, the one
 * session linked to it by its own git facts is read from the local record and kept on the loop's prefix. The one thing
 * not to break: nothing is written but through the candidate store, a merge whose outcome could not be judged is
 * counted as such and never read as a success, and a session that could not be cut is counted with its reason.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type { CandidateStoreFailed } from "@beep/agent-record-model/AgentRecord"
import { CandidateStore, PutResult } from "@beep/agent-record-model/CandidateStore"
import type { Sha256 } from "@beep/agent-record-model/Common"
import { EvidenceKind, LinkTarget } from "@beep/agent-record-model/Link"
import { CommitId, Rework } from "@beep/agent-record-model/Outcome"
import {
  Failure,
  ReplayCandidate,
  Reverted,
  Reworked,
  Uncut,
  UncutReason
} from "@beep/agent-record-model/ReplayCandidate"
import { ParserVersion, WitnessSession } from "@beep/agent-record-model/Witness"
import { withStatics } from "@beep/schema/SchemaUtils"

import type { TransferStopped, ViewStopped } from "./AgentRecordTool.errors.ts"
import { mergeLinkEvidence } from "./MergeLinks.task.ts"
import { runOutcomeReader } from "./Outcomes.task.ts"
import { decodeEvidenceText } from "./WitnessText.task.ts"
import { $I } from "./internal/identity.ts"

/** The version of the cut written into every candidate. */
const cutBy = ParserVersion.make("replay-cut@1")

/**
 * A merge the outcomes mark as failed, with its sessions
 *
 * **Details**
 *
 * The sessions are those linked to the merge by their own git facts.
 *
 * @category models
 */
export class FailedMerge extends S.Opaque<FailedMerge, { readonly brand: unique symbol }>()(
  S.Struct({
    merge: CommitId.pipe(S.annotateKey({ description: "The failed merge" })),
    failure: Failure.pipe(S.annotateKey({ description: "Why it counts as failed" })),
    sessions: S.Array(WitnessSession).pipe(
      S.annotateKey({ description: "The sessions linked to it by their own git facts" })
    )
  }).pipe($I.annotate("FailedMerge", { description: "A merge the outcomes mark as failed, with its sessions" }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(FailedMerge)
}

export declare namespace FailedMerge {
  /**
   * A failed merge, as written out.
   *
   * @category models
   */
  export interface Encoded {
    readonly merge: string
    readonly failure: Failure.Encoded
    readonly sessions: ReadonlyArray<WitnessSession.Encoded>
  }
}

/**
 * What one run of the replay cut did
 *
 * **Details**
 *
 * What the run read, wrote and could not do, each as a count, with every merge it could not cut and why.
 *
 * @category models
 */
export class CutSummary extends S.Opaque<CutSummary, { readonly brand: unique symbol }>()(
  S.Struct({
    sessionsRead: S.Natural.pipe(S.annotateKey({ description: "The sessions of the repository in the record read" })),
    mergesJudged: S.Natural.pipe(S.annotateKey({ description: "Linked merges whose outcome was read" })),
    mergesUnjudged: S.Natural.pipe(S.annotateKey({ description: "Linked merges whose outcome could not be read" })),
    failed: S.Natural.pipe(S.annotateKey({ description: "Judged merges marked reworked or reverted" })),
    written: S.Natural.pipe(S.annotateKey({ description: "Candidates written by this run" })),
    alreadyStored: S.Natural.pipe(S.annotateKey({ description: "Candidates an earlier run had kept" })),
    uncut: S.Array(Uncut).pipe(S.annotateKey({ description: "Failed merges whose session could not be cut" }))
  }).pipe($I.annotate("CutSummary", { description: "What one run of the replay cut did" }))
) {}

export declare namespace CutSummary {
  /**
   * A run of the replay cut, as written out.
   *
   * @category models
   */
  export interface Encoded {
    readonly sessionsRead: number
    readonly mergesJudged: number
    readonly mergesUnjudged: number
    readonly failed: number
    readonly written: number
    readonly alreadyStored: number
    readonly uncut: ReadonlyArray<Uncut.Encoded>
  }
}

/**
 * The summary as the lines the command prints: the counts first, then each merge not cut with its reason.
 *
 * @category getters
 */
export const cutLines = (summary: CutSummary): ReadonlyArray<string> => [
  `Read ${summary.sessionsRead} sessions. Linked merges: ${summary.mergesJudged} judged, ${summary.mergesUnjudged} could not be judged; ${summary.failed} reworked or reverted.`,
  `Wrote ${summary.written} replay candidates; ${summary.alreadyStored} were already stored; ${summary.uncut.length} could not be cut.`,
  ...A.map(summary.uncut, (row) => `Not cut: merge ${row.merge}: ${UncutReason.uncutWords(row.reason)}.`)
]

/**
 * Reads a segment's bytes by its digest from the local record, if it holds them.
 *
 * @category models
 */
export type SegmentReader = (sha256: Sha256) => Effect.Effect<O.Option<Uint8Array>>

/** The session's text, or why it cannot be cut. */
const transcriptOf = Effect.fn("replay.transcriptOf")(function* (input: {
  readonly session: WitnessSession
  readonly read: SegmentReader
}): Effect.fn.Return<string | UncutReason, never, Digest.Digest> {
  const digest = yield* Digest.Digest
  const parts = yield* Effect.forEach(
    input.session.evidence,
    Effect.fnUntraced(function* (sha256): Effect.fn.Return<string, UncutReason> {
      const bytes = yield* input.read(sha256)
      if (O.isNone(bytes)) return yield* Effect.fail(UncutReason.Enum.SegmentsMissing)
      const actual = yield* digest.digestHex(Digest.sha256, bytes.value)
      if (actual !== sha256) return yield* Effect.fail(UncutReason.Enum.DigestMismatch)
      const text = decodeEvidenceText(bytes)
      if (O.isNone(text)) return yield* Effect.fail(UncutReason.Enum.NotText)
      return text.value
    }),
    { concurrency: 1 }
  ).pipe(
    Effect.map((parts) => A.join(parts, "")),
    Effect.catch(Effect.succeed)
  )
  return parts
})

/**
 * Cut and keep a candidate for each failed merge with one linked session; count the rest with their reason.
 *
 * @category programs
 */
export const cutFailedMerges = Effect.fn("replay.cutFailedMerges")(function* (input: {
  readonly repository: ReplayCandidate["repository"]
  readonly failed: ReadonlyArray<FailedMerge>
  readonly read: SegmentReader
}): Effect.fn.Return<
  { readonly written: number; readonly alreadyStored: number; readonly uncut: ReadonlyArray<Uncut> },
  CandidateStoreFailed | S.SchemaError,
  CandidateStore | Digest.Digest
> {
  const store = yield* CandidateStore
  const refuse = (row: { readonly merge: CommitId; readonly reason: UncutReason }) =>
    O.some(Uncut.make({ repository: input.repository, ...row }))
  const results = yield* Effect.forEach(
    input.failed,
    Effect.fnUntraced(function* (failed): Effect.fn.Return<
      { readonly written: number; readonly alreadyStored: number; readonly uncut: O.Option<Uncut> },
      CandidateStoreFailed | S.SchemaError,
      Digest.Digest
    > {
      const only = failed.sessions.length === 1 ? A.head(failed.sessions) : O.none<WitnessSession>()
      if (O.isNone(only)) {
        return {
          uncut: refuse({ merge: failed.merge, reason: UncutReason.Enum.SeveralSessions }),
          written: 0,
          alreadyStored: 0
        }
      }
      const session = only.value
      const transcript = yield* transcriptOf({ session, read: input.read })
      if (UncutReason.is(transcript)) {
        return { uncut: refuse({ merge: failed.merge, reason: transcript }), written: 0, alreadyStored: 0 }
      }
      const candidate = yield* ReplayCandidate.Decoded.decodeUnknownEffect({
        repository: input.repository,
        session: session.session,
        merge: failed.merge,
        failure: failed.failure,
        segments: session.evidence,
        transcript,
        cutBy
      })
      const result = yield* store.put(candidate)
      return PutResult.match(result, {
        Written: () => ({ written: 1, alreadyStored: 0, uncut: O.none<Uncut>() }),
        AlreadyStored: () => ({ written: 0, alreadyStored: 1, uncut: O.none<Uncut>() }),
        Erased: () => ({
          written: 0,
          alreadyStored: 0,
          uncut: refuse({ merge: failed.merge, reason: UncutReason.Enum.Erased })
        })
      })
    }),
    { concurrency: 1 }
  )
  return {
    written: A.reduce(results, 0, (total, row) => total + row.written),
    alreadyStored: A.reduce(results, 0, (total, row) => total + row.alreadyStored),
    uncut: A.getSomes(A.map(results, (row) => row.uncut))
  }
})

/**
 * A reader of the local record's segments: each run of the outbox and of what was sent keeps its segments as
 * `segments/<sha256>.seg`.
 *
 * @category constructors
 */
export const localSegments = Effect.fn("replay.localSegments")(function* (input: {
  readonly data: string
  readonly tables?: string
}): Effect.fn.Return<SegmentReader, never, FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const { data, tables } = input
  // A briefing generation owns its segments. Never fill a missing digest from another generation or queue.
  if (tables !== undefined && Str.startsWith(".loop-")(path.basename(tables)))
    return (sha256) => fs.readFile(path.join(tables, "segments", `${sha256}.seg`)).pipe(Effect.option)
  const runs = yield* Effect.forEach(
    ["outbox", "sent"],
    Effect.fnUntraced(function* (queue): Effect.fn.Return<ReadonlyArray<string>> {
      const folder = path.join(data, queue)
      const names = yield* fs.readDirectory(folder).pipe(Effect.orElseSucceed((): ReadonlyArray<string> => []))
      return A.map(names, (name) => path.join(folder, name, "segments"))
    }),
    { concurrency: 1 }
  ).pipe(Effect.map(A.flatten))
  return (sha256) =>
    Effect.forEach(runs, (run) => fs.readFile(path.join(run, `${sha256}.seg`)).pipe(Effect.option), {
      concurrency: 1
    }).pipe(Effect.map((found) => A.head(A.getSomes(found))))
})

/** The fields of `beep docs rework`'s JSON the cut reads. */
class ReworkResult extends S.Opaque<ReworkResult, { readonly brand: unique symbol }>()(
  S.Struct({
    merge: CommitId.pipe(S.annotateKey({ description: "The commit examined" })),
    mark: S.Literals(["Reworked", "NoReworkObserved", "Unknown"]).pipe(
      S.annotateKey({ description: "The result of the thirty-day observation" })
    ),
    rewrites: S.Array(Rework).pipe(S.annotateKey({ description: "The rewriting commits and their line counts" }))
  }).pipe($I.annotate("ReworkResult", { description: "The rework command's result, as the replay cut reads it" }))
) {
  static readonly FromJson = S.fromJsonString(ReworkResult).pipe(
    withStatics((codec) => ({
      decodeEffect: S.decodeEffect(codec)
    }))
  )
}

/** The reverts on first-parent main, keyed by the commit each reverts. */
const revertsOn = Effect.fn("replay.revertsOn")(function* (input: {
  readonly clone: string
  readonly tip: CommitId
}): Effect.fn.Return<
  Readonly<Record<string, CommitId>>,
  PlatformError.PlatformError | TransferStopped | S.SchemaError,
  ChildProcessSpawner.ChildProcessSpawner
> {
  const log = yield* runOutcomeReader({
    cwd: input.clone,
    program: "git",
    args: ["log", "-z", "--first-parent", "--grep=^This reverts commit ", "--format=%H%n%b", input.tip]
  })
  const entries = yield* Effect.forEach(
    A.filter(Str.split(log, "\0"), Str.isNonEmpty),
    Effect.fnUntraced(function* (record): Effect.fn.Return<O.Option<readonly [string, CommitId]>, S.SchemaError> {
      const [sha] = Str.split(Str.trim(record), "\n")
      const target = /^This reverts commit ([a-f0-9]{40})(?:\.|,|$)/m.exec(record)?.[1]
      if (target === undefined || target === sha) return O.none()
      return O.some([target, yield* CommitId.decodeEffect(sha)] as const)
    }),
    { concurrency: 1 }
  )
  return R.fromEntries(A.getSomes(entries))
})

/**
 * Read the record, judge each linked merge, and cut a candidate from each failed one.
 *
 * @category programs
 */
export const replayCandidates = Effect.fn("agents.replayCandidates")(function* (
  input: Parameters<typeof mergeLinkEvidence>[0]
): Effect.fn.Return<
  CutSummary,
  TransferStopped | ViewStopped | PlatformError.PlatformError | S.SchemaError | CandidateStoreFailed,
  FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner | CandidateStore | Digest.Digest
> {
  const path = yield* Path.Path
  const { enrolled, tables, tip, sessions, report } = yield* mergeLinkEvidence(input)
  const byKey = A.groupBy(sessions, (row) => `${row.session.harness}:${row.session.sessionId}`)
  const linked = A.flatMap(report.links, (link) => {
    const target = link.target
    if (!LinkTarget.guards.Merge(target) || !A.some(link.evidence, (item) => EvidenceKind.is.GitFact(item.kind)))
      return []
    const rows = R.get(byKey, `${link.session.harness}:${link.session.sessionId}`).pipe(O.getOrElse(() => []))
    return A.map(rows, (session) => ({ merge: target.merge, session }))
  })
  const merges = A.groupBy(linked, (row) => row.merge)
  const reverts = yield* revertsOn({ clone: enrolled.clones[0], tip })
  const judgments = yield* Effect.forEach(
    R.values(merges),
    Effect.fnUntraced(function* (rows): Effect.fn.Return<
      { readonly judged: boolean; readonly failure: O.Option<FailedMerge> },
      never,
      ChildProcessSpawner.ChildProcessSpawner
    > {
      const merge = A.headNonEmpty(rows).merge
      const linkedSessions = A.dedupeWith(
        A.map(rows, (row) => row.session),
        (a, b) => a.session.harness === b.session.harness && a.session.sessionId === b.session.sessionId
      )
      const revert = R.get(reverts, merge)
      if (O.isSome(revert)) {
        return {
          judged: true,
          failure: O.some(
            FailedMerge.make({
              merge,
              failure: Reverted.make({ kind: "Reverted", by: revert.value }),
              sessions: linkedSessions
            })
          )
        }
      }
      const reading = yield* runOutcomeReader({
        program: "beep-cli",
        cwd: path.resolve("."),
        args: ["docs", "rework", input.repository, "--enrollment", input.file, "--merge", merge]
      }).pipe(Effect.flatMap(ReworkResult.FromJson.decodeEffect), Effect.option)
      if (O.isNone(reading) || reading.value.merge !== merge || reading.value.mark === "Unknown") {
        return { judged: false, failure: O.none<FailedMerge>() }
      }
      const rewrites = reading.value.rewrites
      if (reading.value.mark !== "Reworked" || !A.isReadonlyArrayNonEmpty(rewrites))
        return { judged: true, failure: O.none<FailedMerge>() }
      return {
        judged: true,
        failure: O.some(
          FailedMerge.make({
            merge,
            failure: Reworked.make({
              kind: "Reworked",
              by: A.dedupe(A.map(rewrites, (row) => row.by)),
              lines: A.reduce(rewrites, 0, (total, row) => total + row.lines)
            }),
            sessions: linkedSessions
          })
        )
      }
    }),
    { concurrency: 1 }
  )
  const judged = A.reduce(judgments, 0, (total, row) => total + Number(row.judged))
  const unjudged = judgments.length - judged
  const failed = A.getSomes(A.map(judgments, (row) => row.failure))
  const read = yield* localSegments({ data: input.data, tables })
  const cut = yield* cutFailedMerges({ repository: enrolled.repository, failed, read })
  return CutSummary.make({
    sessionsRead: sessions.length,
    mergesJudged: judged,
    mergesUnjudged: unjudged,
    failed: failed.length,
    ...cut
  })
})
