/**
 * Match each blocker to the probe that can witness its clearance.
 *
 * @packageDocumentation
 */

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
