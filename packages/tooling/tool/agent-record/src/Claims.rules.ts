/**
 * Relate separate Claude Code files using stamped provenance, matching evidence and recorded child identifiers.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Filter from "effect/Filter"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Str from "effect/String"

import type { Claim } from "@beep/agent-record-model/Claim"
import { Observation, PartOf, Rule, SameRun, SpawnedBy } from "@beep/agent-record-model/Claim"
import type { Sha256 } from "@beep/agent-record-model/Common"
import type { Segment } from "@beep/agent-record-model/Evidence"
import { WitnessRow } from "@beep/agent-record-model/Witness"

import type { DatedRows } from "./ClaudeWitness.task.ts"

/**
 * The identifiers and digests needed to relate a captured file after its Witness rows have been written.
 *
 * @category models
 */
export interface ObservedFile {
  readonly key: string
  readonly scope: string
  readonly segment: Segment
  readonly day: string
  readonly observation: O.Option<Observation>
  readonly evidence: ReadonlyArray<Sha256>
  /** The segments that record the session's own identifier, each with the hash of its text. */
  readonly identityEvidence: ReadonlyArray<{ readonly segment: Sha256; readonly text: string }>
  readonly spawns: ReadonlyArray<{ readonly child: string; readonly evidence: ReadonlyArray<Sha256> }>
}

/**
 * Keep the stamped source and recorded spawn evidence while releasing the parsed turns.
 *
 * @category constructors
 */
export const observeFile = (input: {
  readonly key: string
  readonly scope: string
  readonly segment: Segment
  readonly batch: DatedRows
  readonly parts: ReadonlyArray<{ readonly segment: Segment; readonly text: string }>
}): ObservedFile => {
  const { segment, batch } = input
  const identity = batch.identityEvidence ?? []
  const session = A.findFirst(batch.rows, WitnessRow.guards.session)
  return {
    key: input.key,
    scope: input.scope,
    segment,
    identityEvidence: A.flatMap(input.parts, (one) =>
      A.contains(identity, one.segment.sha256) ? [{ segment: one.segment.sha256, text: one.text }] : []
    ),
    day: batch.day,
    observation: O.map(session, (row) =>
      Observation.make({
        session: row.session,
        writer: segment.writer,
        repository: segment.source.repository,
        root: segment.source.root,
        file: segment.file
      })
    ),
    evidence: O.toArray(O.fromUndefinedOr(batch.firstRecordEvidence)),
    spawns: A.filter(batch.rows, WitnessRow.guards.spawn)
  }
}

const same = Rule.make({ name: "claude-code.session-and-shared-segment", version: 1 })
const part = Rule.make({ name: "claude-code.companion-path", version: 1 })
const spawned = Rule.make({ name: "claude-code.recorded-child", version: 1 })

interface DatedClaim {
  readonly day: string
  readonly claim: Claim
}

interface ObservedSession {
  readonly file: ObservedFile
  readonly endpoint: Observation
}

const observedSession = (file: ObservedFile): O.Option<ObservedSession> =>
  O.map(file.observation, (endpoint) => ({ file, endpoint }))

const indexScope = (scope: ReadonlyArray<ObservedFile>) => {
  const byPath = HashMap.fromIterable(A.map(scope, (file) => [file.segment.file, file] as const))
  const byChild = A.groupBy(
    A.flatMap(scope, (parent) => A.map(parent.spawns, (spawn) => ({ parent: parent.key, spawn }))),
    (call) => call.spawn.child
  )
  return { byPath, byChild }
}

const companionClaims = (input: { readonly child: ObservedFile; readonly index: ReturnType<typeof indexScope> }) => {
  const { child, index } = input
  const match = /^([^/]+)\/(?:subagents|workflows)\//.exec(child.segment.file)
  if (match === null) return { unmatched: 0, claims: [] }
  const root = match[1]
  const parent = HashMap.get(index.byPath, `${root}.jsonl`).pipe(
    O.flatMap(observedSession),
    O.filter((parent) => parent.endpoint.session.sessionId === root)
  )
  if (O.isNone(parent)) return { unmatched: 1, claims: [] }
  if (O.isNone(child.observation)) {
    return { unmatched: Number(Str.endsWith(child.segment.file, ".jsonl")), claims: [] }
  }
  const left = child.observation.value
  const right = parent.value.endpoint
  const recorded = index.byChild[left.session.sessionId] ?? []
  const calls = A.map(recorded, (call) => call.spawn)
  if (A.some(recorded, (call) => call.parent !== parent.value.file.key)) {
    return { unmatched: 1, claims: [] }
  }
  const companion: DatedClaim = {
    day: child.day,
    claim: PartOf.make({
      left,
      right,
      rule: part,
      trust: "Derived",
      evidence: A.dedupe([...child.evidence, ...parent.value.file.evidence])
    })
  }
  if (A.isReadonlyArrayEmpty(calls)) return { unmatched: 0, claims: [companion] }
  const call: DatedClaim = {
    day: child.day,
    claim: SpawnedBy.make({
      left,
      right,
      rule: spawned,
      trust: "Recorded",
      evidence: A.dedupe([...child.evidence, ...A.flatMap(calls, (call) => call.evidence)])
    })
  }
  return { unmatched: 0, claims: [companion, call] }
}

const sameRunClaims = (group: ReadonlyArray<ObservedSession>): Array<DatedClaim> =>
  A.flatMap(group, (a) =>
    A.flatMap(group, (b) => {
      if (a.file.key >= b.file.key || a.endpoint.repository !== b.endpoint.repository) return []
      const evidence = A.dedupe(
        A.flatMap(a.file.identityEvidence, (left) =>
          A.flatMap(b.file.identityEvidence, (right) => (left.text === right.text ? [left.segment, right.segment] : []))
        )
      )
      return A.isReadonlyArrayNonEmpty(evidence)
        ? [
            {
              day: a.file.day,
              claim: SameRun.make({ left: a.endpoint, right: b.endpoint, rule: same, trust: "Derived", evidence })
            }
          ]
        : []
    })
  )

/**
 * Each input is one file after collecting its capture segments.
 *
 * @category getters
 */
export const relateFiles = (files: ReadonlyArray<ObservedFile>) => {
  const companions = A.flatMap(R.values(A.groupBy(files, (file) => file.scope)), (scope) => {
    const index = indexScope(scope)
    return A.map(scope, (child) => companionClaims({ child, index }))
  })
  const observed = A.filterMap(files, Filter.fromPredicateOption(observedSession))
  const sameRuns = A.flatMap(R.values(A.groupBy(observed, (item) => item.endpoint.session.sessionId)), sameRunClaims)
  return {
    claims: A.appendAll(
      A.flatMap(companions, (one) => one.claims),
      sameRuns
    ),
    unmatched: A.reduce(companions, 0, (total, one) => total + one.unmatched)
  }
}
