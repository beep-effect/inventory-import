/**
 * Match each blocker to the probe that can witness its clearance.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"

import { Probe } from "@inventory/knowledge-contract/values/Probe.value"
import { Reason } from "@inventory/knowledge-contract/values/Reason.value"

/**
 * Check both the dependency and its target before treating a probe as evidence.
 *
 * @category predicates
 */
export const matchesDependency = (reason: Reason): ((probe: Probe) => boolean) => {
  if (Reason.guards.WaitsOnPullRequest(reason))
    return (probe) => Probe.guards.PullRequestState(probe) && probe.number === reason.number && probe.is === "Merged"
  if (Reason.guards.WaitsOnGoal(reason) || Reason.guards.WaitsOnStep(reason))
    return (probe) => Probe.guards.GoalDone(probe) && probe.goal === reason.goal
  if (Reason.guards.WaitsOnDecision(reason))
    return (probe) => Probe.guards.DecisionAnswered(probe) && probe.decision === reason.decision
  if (Reason.guards.CheckFailing(reason))
    return (probe) => Probe.guards.CheckConclusion(probe) && probe.check === reason.check && probe.is === "Success"
  return () => false
}

/**
 * The probe the recheck asks of a Blocked step: the one that holds once the dependency its reason names is met.
 *
 * **Details**
 *
 * Each probe it gives is one {@link matchesDependency} accepts for the same reason: a pull request merged, the goal
 * done (for a step of a goal too, since a probe names no step), a decision answered.
 *
 * **Gotchas**
 *
 * A failing check gives none: its probe names the commit to check, which the reason does not hold. Waiting on Benjamin
 * gives none, since no probe can witness it.
 *
 * @category getters
 */
export const dependencyProbe = (reason: Reason): O.Option<Probe> =>
  Reason.match(reason, {
    WaitsOnPullRequest: ({ number }) => O.some(Probe.cases.PullRequestState.make({ number, is: "Merged" })),
    WaitsOnGoal: ({ goal }) => O.some(Probe.cases.GoalDone.make({ goal })),
    WaitsOnStep: ({ goal }) => O.some(Probe.cases.GoalDone.make({ goal })),
    WaitsOnDecision: ({ decision }) => O.some(Probe.cases.DecisionAnswered.make({ decision })),
    CheckFailing: () => O.none(),
    WaitsOnBenjamin: () => O.none()
  })
