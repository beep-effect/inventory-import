/**
 * Match each blocker to the probe that can witness its clearance.
 *
 * @packageDocumentation
 */

import * as Eq from "effect/Equal"
import * as O from "effect/Option"

import { Probe } from "@inventory/knowledge-contract/values/Probe.value"
import { Reason } from "@inventory/knowledge-contract/values/Reason.value"

/**
 * The probe the recheck asks of a Blocked step: the one that holds once the dependency its reason names is met.
 *
 * **Details**
 *
 * A pull request merged, the goal done, a decision answered.
 * {@link matchesDependency} accepts exactly this probe as evidence for the same reason, and a passing check besides.
 *
 * **Gotchas**
 *
 * A failing check gives none: its probe names the commit to check, which the reason does not hold. Waiting on a step or on a
 * person's ruling gives none, since no probe can witness either: a goal done says nothing of one step, and only a person's own
 * proposal clears them.
 *
 * @category getters
 */
export const dependencyProbe = (reason: Reason): O.Option<Probe> =>
  Reason.match(reason, {
    WaitsOnPullRequest: ({ number }) => O.some(Probe.cases.PullRequestState.make({ number, is: "Merged" })),
    WaitsOnGoal: ({ goal }) => O.some(Probe.cases.GoalDone.make({ goal })),
    WaitsOnStep: () => O.none(),
    WaitsOnDecision: ({ decision }) => O.some(Probe.cases.DecisionAnswered.make({ decision })),
    CheckFailing: () => O.none(),
    WaitsOnBenjamin: () => O.none()
  })

/**
 * Check both the dependency and its target before treating a probe as evidence.
 *
 * **Details**
 *
 * A probe is evidence when it is the reason's own {@link dependencyProbe}; for a failing check, when it asks that check
 * to succeed on any commit.
 *
 * @category predicates
 */
export const matchesDependency =
  (reason: Reason) =>
  (probe: Probe): boolean =>
    Reason.guards.CheckFailing(reason)
      ? Probe.guards.CheckConclusion(probe) && probe.check === reason.check && probe.is === "Success"
      : O.exists(dependencyProbe(reason), (wanted) => Eq.equals(wanted, probe))
