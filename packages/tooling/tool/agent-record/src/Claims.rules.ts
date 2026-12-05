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
  readonly identityEvidence: ReadonlyArray<Sha256>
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
}): ObservedFile => {
  const { segment, batch } = input
  const session = A.findFirst(batch.rows, WitnessRow.guards.session)
  return {
    key: input.key,
    scope: input.scope,
    segment,
    identityEvidence: batch.identityEvidence ?? [],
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

// Returns the number of unresolved companion files contributed by this file.
const appendCompanionClaims = (input: {
  readonly child: ObservedFile
  readonly index: ReturnType<typeof indexScope>
  readonly append: (entry: DatedClaim) => void
}) => {
  const { child, index, append } = input
  const match = /^([^/]+)\/(?:subagents|workflows)\//.exec(child.segment.file)
  if (match === null) return 0
  const root = match[1]
  const parent = HashMap.get(index.byPath, `${root}.jsonl`).pipe(
    O.flatMap(observedSession),
    O.filter((parent) => parent.endpoint.session.sessionId === root)
  )
  if (O.isNone(parent)) return 1
  if (O.isNone(child.observation)) {
    return Str.endsWith(child.segment.file, ".jsonl") ? 1 : 0
  }
  const left = child.observation.value
  const right = parent.value.endpoint
  const recorded = index.byChild[left.session.sessionId] ?? []
  const calls = A.map(recorded, (call) => call.spawn)
  if (A.some(recorded, (call) => call.parent !== parent.value.file.key)) {
    return 1
  }
  append({
    day: child.day,
    claim: PartOf.make({
      left,
      right,
      rule: part,
      trust: "Derived",
      evidence: A.dedupe([...child.evidence, ...parent.value.file.evidence])
    })
  })
  if (A.isReadonlyArrayNonEmpty(calls))
    append({
      day: child.day,
      claim: SpawnedBy.make({
        left,
        right,
        rule: spawned,
        trust: "Recorded",
        evidence: A.dedupe([...child.evidence, ...A.flatMap(calls, (call) => call.evidence)])
      })
    })
  return 0
}

const appendSameRunClaims = (input: {
  readonly group: ReadonlyArray<ObservedSession>
  readonly append: (entry: DatedClaim) => void
}) => {
  const { group, append } = input
  for (const a of group)
    for (const b of group) {
      if (a.file.key >= b.file.key || a.endpoint.repository !== b.endpoint.repository) continue
      const evidence = A.intersection(a.file.identityEvidence, b.file.identityEvidence)
      if (A.isReadonlyArrayNonEmpty(evidence))
        append({
          day: a.file.day,
          claim: SameRun.make({ left: a.endpoint, right: b.endpoint, rule: same, trust: "Derived", evidence })
        })
    }
}

/**
 * Each input is one file after collecting its capture segments.
 *
 * @category getters
 */
export const relateFiles = (files: ReadonlyArray<ObservedFile>) => {
  const claims: Array<DatedClaim> = []
  const append = (entry: DatedClaim) => {
    claims.push(entry)
  }
  let unmatched = 0
  for (const scope of R.values(A.groupBy(files, (file) => file.scope))) {
    const index = indexScope(scope)
    for (const child of scope) unmatched += appendCompanionClaims({ child, index, append })
  }
  const observed = A.filterMap(files, Filter.fromPredicateOption(observedSession))
  for (const group of R.values(A.groupBy(observed, (item) => item.endpoint.session.sessionId))) {
    appendSameRunClaims({ group, append })
  }
  return { claims, unmatched }
}
