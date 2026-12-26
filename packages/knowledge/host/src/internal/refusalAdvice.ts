/**
 * What an agent does after the site refuses a knowledge call: one sentence for each refusal the routes name. The one
 * thing not to break: no sentence tells an agent to weaken a claim until the site takes it.
 *
 * @packageDocumentation
 */

import { flow } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import { $I } from "./identity.ts"

/** The JSON body the knowledge routes answer a refusal with. */
class RefusedAnswer extends S.Opaque<RefusedAnswer, { readonly brand: unique symbol }>()(
  S.Struct({
    refused: S.String.annotateKey({ description: "The refusal's name" }),
    reason: S.String.annotateKey({ description: "Which check refused the caller" }).pipe(S.OptionFromOptionalKey)
  }).pipe($I.annotate("RefusedAnswer", { description: "The JSON body the knowledge routes answer a refusal with" }))
) {}

const askAgain =
  "The grant is missing, expired or unreadable. It lasts one hour and is never renewed: run the command again with --sign-in, and Benjamin approves a new one."

const readTheHead =
  "Set head to the number of Accepted entries for this step in list-my-proposals, 0 when there are none, and read the step again before you decide whether the claim still stands. If that head is refused too, the site published a clearance of its own: ask Benjamin which revision the step is at."

/** The next step for each name a refusal carries: the caller's `reason` when there is one, else `refused`. */
const nextSteps: R.ReadonlyRecord<string, string> = {
  NoCredential: askAgain,
  UnreadableGrant: askAgain,
  ScopeMissing:
    "The grant lacks the scope this command needs. Run the command again with --sign-in, which asks for that scope.",
  ConsentRevoked: "The consent behind the grant was revoked. Ask Benjamin before you ask for another grant.",
  MemberRemoved: "The member who approved the grant left the organization. Tell Benjamin.",
  NotPermitted: "The member who approved the grant may not propose for this organization. Tell Benjamin.",
  UnreadableBody: "Check the claim with check-proposal: this checkout and the site may read claims differently.",
  EvidenceNotFound:
    "The site could not open a cited pointer. Cite a full commit that is on GitHub, a path and lines that exist there, or a plan row in that commit's PLAN.md.",
  ProbeUnread: "The site could not run a probe. Try once more later; do not drop the probe.",
  ProbeDoesNotHold: "A probe did not hold when the site ran it. Read what it names again: the claim may be wrong.",
  NeedsProbe: "An agent's clearance or refutation needs a probe that holds. Without one, leave it to Benjamin.",
  ProbeNotForThisBlocker:
    "No probe witnesses the blocker that is published. Name the probe that matches its reason, or leave it to Benjamin.",
  HeadMoved: `The step has another revision than the claim's head. ${readTheHead}`,
  NothingToCorrect: "Nothing is published for this step, so leave correction out.",
  CorrectionMissing: 'The step has a published claim. Add correction: {"_tag":"Changed"} when the state changed.',
  StartsTooEarly: "A change starts after the published claim does. Use the time the state really changed.",
  StartsInTheFuture: "validFrom is later than the site's clock. Use the time the state really changed.",
  RefutesUnknownVersion: "The revision to refute is not published, or is refuted already. Read the step again.",
  ProposalIdTaken:
    "This step already has that proposalId, perhaps from an earlier call. Read list-my-proposals before you choose another.",
  WorkItemWithdrawn: "Benjamin withdrew this step's publication. Propose nothing more for it.",
  StorageUnavailable: "The site could not read its store. Run the same command again later, with the same proposalId."
}

/**
 * The next step after a refusal, none when the answer names no refusal known here.
 *
 * **Details**
 *
 * It reads the answer's `reason`, which a refused caller has, and its `refused` name otherwise.
 *
 * @category getters
 */
export const adviceFor: (answer: string) => O.Option<string> = flow(
  S.decodeOption(S.fromJsonString(RefusedAnswer)),
  O.flatMap(({ reason, refused }) =>
    O.firstSomeOf([O.flatMap(reason, (name) => R.get(nextSteps, name)), R.get(nextSteps, refused)])
  )
)
