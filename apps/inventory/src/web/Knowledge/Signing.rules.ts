/**
 * What the signing page says of a pending proposal: which proposal its address names, the ruling in one sentence, each
 * cited source and the words of a refused ruling. The one thing a reader must not break: the sentence names what the
 * passkey signs (the step, the claim, the start, the reason and the revision), so a person never signs words that say
 * something else.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { sayError } from "@inventory/client/SayError.rules"
import type { RefusalWords } from "@inventory/client/SayError.runtime"
import { KnowledgeRefusalReason } from "@inventory/knowledge-contract/Knowledge.rejection"
import { Authorship } from "@inventory/knowledge-contract/values/Authorship.value"
import { BlockerState } from "@inventory/knowledge-contract/values/BlockerState.value"
import type { PendingProposalAnswer } from "@inventory/knowledge-contract/values/PendingProposalAnswer.value"
import { Pointer } from "@inventory/knowledge-contract/values/Pointer.value"
import { Probe } from "@inventory/knowledge-contract/values/Probe.value"
import { ProbeAnswer } from "@inventory/knowledge-contract/values/ProbeAnswer.value"
import { ProposalId } from "@inventory/knowledge-contract/values/ProposalId.id"
import { SpanUnit } from "@inventory/knowledge-contract/values/SpanUnit.value"
import type { Tone } from "@inventory/ui/StatusPill.component"

import { KnowledgeRouteRefused } from "./Knowledge.runtime.ts"
import { PasskeyNotSigned } from "./Passkey.browser.ts"
import { signingPathPrefix, signingWords } from "./Signing.data.ts"
import { RouteRefusalName } from "./values/RouteRefusalName.value.ts"

/**
 * The proposal a signing page's address names, or none when it names none.
 *
 * @category getters
 */
export const proposalIdOf = (path: string): O.Option<ProposalId> =>
  Str.startsWith(signingPathPrefix)(path)
    ? S.decodeOption(ProposalId)(Str.slice(signingPathPrefix.length)(path))
    : O.none()

/**
 * The first characters of a digest or a commit, as the page shows them in `font-mono`.
 *
 * @category formatting
 */
export const shortened = (text: string): string => Str.takeLeft(12)(text)

/**
 * The claim as the ruling signs it: the step, its state and since when, the reason it gives, and the revision it was
 * reviewed at, as one sentence.
 *
 * @category formatting
 */
export const claimSentence = (said: {
  readonly pending: PendingProposalAnswer.Pending
  readonly reason: string
  readonly from: string
}): string => {
  const claimed = BlockerState.match(said.pending.state, { Blocked: () => "blocked", Cleared: () => "not blocked" })
  return `${said.pending.item} is ${claimed} from ${said.from}, ${Str.uncapitalize(said.reason)}. Reviewed at revision ${said.pending.head}.`
}

/**
 * A cited span in words, counted from one as a reader counts: "lines 3–7" or "characters 10–42".
 *
 * @category formatting
 */
export const spanText = (span: Pointer.GitRange["span"]): string =>
  SpanUnit.match(span.unit, {
    Line: () => `lines ${span.start + 1}–${span.end}`,
    CodePoint: () => `characters ${span.start + 1}–${span.end}`
  })

/**
 * One cited source in words: what it is, the span cited when it has one, and the commit it was read at.
 *
 * @category formatting
 */
export const pointerText = (pointer: Pointer): string =>
  Pointer.match(pointer, {
    GitRange: (range) => `${range.path}, ${spanText(range.span)}, at ${shortened(range.commit)}`,
    PullRequest: (pull) => `Pull request ${pull.number} at ${shortened(pull.head)}`,
    CheckRun: (run) => `Check run ${run.runId} at ${shortened(run.commit)}`,
    PlanRow: (row) => `Plan row ${row.goal}#${row.step} at ${shortened(row.commit)}`,
    SessionSegment: (segment) => `Session ${segment.session}, ${spanText(segment.span)}`
  })

/**
 * One recorded check in words: what it tests.
 *
 * @category formatting
 */
export const probeText = (probe: Probe): string =>
  Probe.match(probe, {
    PullRequestState: (pull) => `Pull request ${pull.number}: ${pull.is}`,
    GoalDone: (goal) => `Goal ${goal.goal} is done`,
    CheckConclusion: (check) => `Check ${check.check} at ${shortened(check.commit)}: ${check.is}`,
    FileDigestAtHead: (file) => `${file.path} on main has digest ${shortened(file.digest)}`,
    DecisionAnswered: (decision) => `Decision ${decision.decision} is answered`
  })

/**
 * The signed ruling Try again sends with no passkey touch: the one kept from an earlier press, when it is the ruling
 * `commandId` names. None asks for a touch: nothing was signed, or what was kept is another ruling's.
 *
 * @category predicates
 */
export const keptToResend = <P extends { readonly commandId: string }>(ruling: {
  readonly kept: O.Option<P>
  readonly commandId: string
}): O.Option<P> => O.filter(ruling.kept, (payload) => payload.commandId === ruling.commandId)

/**
 * The colour a check's answer is shown in: holds is success, fails is danger, could not check is a warning.
 *
 * @category formatting
 */
export const probeTone = (answer: ProbeAnswer): Tone =>
  ProbeAnswer.match(answer, {
    Holds: (): Tone => "Success",
    Fails: (): Tone => "Danger",
    NotChecked: (): Tone => "Warning"
  })

/**
 * The colour a source's authorship is shown in: independent is success, self-sourced a warning, unknown neutral.
 *
 * @category formatting
 */
export const authorshipTone = (authorship: Authorship): Tone =>
  Authorship.match(authorship, {
    Independent: (): Tone => "Success",
    SelfSourced: (): Tone => "Warning",
    AuthorUnknown: (): Tone => "Neutral"
  })

const notRecorded = (sentence: string): RefusalWords => ({ title: signingWords.notRecorded, sentence })

/** Says to sign in again: the session the ruling was sent with is not one a ruling can come from. */
const signInAgain = (): RefusalWords => notRecorded("Sign in again, then sign the ruling. Nothing was recorded.")

/** A route's refusal of a ruling or of the read, in words: a check of the route's by which check it was. */
const routeSentence = (refused: KnowledgeRouteRefused): RefusalWords =>
  RouteRefusalName.match(refused.refused, {
    KnowledgeRefused: () =>
      O.match(refused.reason, {
        onNone: signInAgain,
        onSome: KnowledgeRefusalReason.match({
          AssertionRefused: () => signingWords.notSigned,
          NotThePerson: () =>
            notRecorded(
              "A ruling is signed by the person signed in, not in a session opened as somebody else. Nothing was recorded."
            ),
          ProbeUnread: () =>
            notRecorded("A check could not be run just now. Nothing was recorded. Try again in a moment."),
          UnreadableBody: () => notRecorded("The ruling could not be read. Nothing was recorded. Reload the page."),
          NoCredential: signInAgain,
          UnreadableGrant: signInAgain,
          ScopeMissing: signInAgain,
          ConsentRevoked: signInAgain,
          MemberRemoved: signInAgain
        })
      }),
    NotPermitted: () => notRecorded("Only an admin of this organization may rule on a proposal."),
    StorageUnavailable: () => notRecorded("Nothing was recorded. Try again in a moment."),
    WorkItemWithdrawn: () => notRecorded("This step's publication was withdrawn. Nothing was recorded."),
    HeadMoved: () =>
      notRecorded("The step changed since this page was opened. Nothing was recorded. Reload to see it."),
    DigestChanged: () =>
      notRecorded("The claim changed since this page was opened. Nothing was recorded. Reload to see it."),
    NotSigned: () => notRecorded("The signature does not cover this ruling. Nothing was recorded."),
    ProposalNotFound: () => notRecorded(signingWords.notPending),
    NotPending: () => notRecorded(signingWords.notPending),
    ProbeDoesNotHold: () =>
      notRecorded("A check no longer holds, so the claim cannot be accepted. Nothing was recorded.")
  })

/**
 * The signing page's words for its own failures, for `sayError`: a passkey that did not sign and a route's refusal.
 * Any other failure is none, and `sayError` words it.
 *
 * @category formatting
 */
export const signingRefusal = (error: unknown): O.Option<RefusalWords> => {
  if (PasskeyNotSigned.is(error)) return O.some(signingWords.notSigned)
  if (KnowledgeRouteRefused.is(error)) return error.pipe(routeSentence, O.some)
  return O.none()
}

/**
 * A failure of the signing page in the person's words, the page's own refusals first.
 *
 * @category formatting
 */
export const signingFailureSaid = sayError({ fields: {}, refusal: signingRefusal })
