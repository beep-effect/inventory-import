/**
 * Match a recorded session to an observed merge without treating its pull request footer as proof of authorship.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Filter from "effect/Filter"
import * as O from "effect/Option"
import * as R from "effect/Record"

import { Rule } from "@beep/agent-record-model/Claim"
import { TextSetting } from "@beep/agent-record-model/Common"
import { Confidence, EvidenceKind, Link, LinkEvidence, ToMerge } from "@beep/agent-record-model/Link"
import type { Merge } from "@beep/agent-record-model/Outcome"
import type { SessionKey, WitnessSession } from "@beep/agent-record-model/Witness"

type Observation = {
  readonly merge: Merge
  readonly headRepository: O.Option<string>
  readonly headBranch: O.Option<string>
  readonly claims: ReadonlyArray<SessionKey>
}

const rule = Rule.make({ name: "session-merge", version: 1 })
const forbiddenBranch = (branch: string) => /^(?:main|master|HEAD)$/.test(branch)

type Session = Pick<WitnessSession, "repository" | "session" | "startedAt" | "branch">

const branchKey = (observation: Observation) =>
  O.flatMap(observation.headRepository, (repo) => O.map(observation.headBranch, (branch) => repo + ":" + branch))

const linkFor = (input: {
  readonly observation: Observation
  readonly session: Session
  readonly branch: O.Option<string>
}): O.Option<Link> => {
  const { observation, session, branch } = input
  const merge = observation.merge
  if (session.repository !== merge.repository || DateTime.isGreaterThan(session.startedAt, merge.mergedAt))
    return O.none()
  const fact = TextSetting.guards.Known(session.branch) && O.contains(branch, session.branch.value)
  const claim = A.some(
    observation.claims,
    (key) => key.harness === session.session.harness && key.sessionId === session.session.sessionId
  )
  const evidence = A.getSomes([
    O.filter(branch, () => fact).pipe(
      O.map((name) =>
        LinkEvidence.make({
          kind: "GitFact",
          detail: "Session recorded the unique same-repository PR head branch " + name + " before the merge."
        })
      )
    ),
    claim
      ? O.some(
          LinkEvidence.make({
            kind: "Footer",
            detail: "The versioned footer contains an Opened entry matching the recorded harness and session ID."
          })
        )
      : O.none()
  ])
  if (!A.isReadonlyArrayNonEmpty(evidence)) return O.none()
  return O.some(
    Link.make({
      session: session.session,
      target: ToMerge.make({ repository: merge.repository, merge: merge.merge }),
      evidence,
      confidence: Confidence.make(fact ? 0.7 : 0.25),
      rule
    })
  )
}

/**
 * Link only repository-scoped witnesses that predate the merge. A reused branch is ambiguous.
 *
 * @category converting
 */
export const sessionMergeLinks = (input: {
  readonly observations: ReadonlyArray<Observation>
  readonly sessions: ReadonlyArray<Session>
}) => {
  const branchCounts = A.groupBy(A.filterMap(input.observations, Filter.fromPredicateOption(branchKey)), (key) => key)
  const groups = A.map(input.observations, (observation) => {
    const key = branchKey(observation)
    const single = O.exists(key, (key) => O.exists(R.get(branchCounts, key), (occurrences) => occurrences.length === 1))
    const branch = O.filter(
      observation.headBranch,
      (name) => single && O.contains(observation.headRepository, observation.merge.repository) && !forbiddenBranch(name)
    )
    const found = A.filterMap(
      input.sessions,
      Filter.fromPredicateOption((session) => linkFor({ session, observation, branch }))
    )
    const hasWitness = A.some(found, (link) => A.some(link.evidence, (one) => EvidenceKind.is.GitFact(one.kind)))
    return { found, hasWitness }
  })
  const { witnessed, claimedOnly } = A.reduce(groups, { witnessed: 0, claimedOnly: 0 }, (counts, group) => ({
    witnessed: counts.witnessed + Number(group.hasWitness),
    claimedOnly: counts.claimedOnly + Number(!group.hasWitness && A.isReadonlyArrayNonEmpty(group.found))
  }))
  return { total: input.observations.length, witnessed, claimedOnly, links: A.flatMap(groups, (group) => group.found) }
}
