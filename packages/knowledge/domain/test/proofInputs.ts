/**
 * Pure collection and digest operations shared by the command proofs and model search.
 *
 * @packageDocumentation
 */

import {
  allHold,
  canRefute,
  currentClaim,
  eligibleClearance,
  hasProbes,
  startsTooEarly,
  targetsBlocker
} from "@inventory/knowledge-domain/WorkItem/Correction.rules"
import { expectedRulingDigest, validatedProposalDigest } from "@inventory/knowledge-domain/WorkItem/Digest.rules"
import {
  pendingProposal,
  proposalField,
  removeSettled,
  reserveSettled,
  settledIds,
  unpublishedPending,
  unpublishedRuled,
  wasRuled
} from "@inventory/knowledge-domain/WorkItem/Ruling.rules"
import {
  firstDuplicate,
  matchingIds,
  otherDuplicates,
  probesStillHold
} from "@inventory/knowledge-domain/WorkItem/commands/AcceptProposal.command"
import {
  alreadyChallenged,
  challengesCurrent,
  proposalIdTaken
} from "@inventory/knowledge-domain/WorkItem/commands/SubmitProposal.command"
import { addPending, rememberChallenge } from "@inventory/knowledge-domain/WorkItem/events/ProposalSubmitted.event"
import { appendVersion } from "@inventory/knowledge-domain/WorkItem/events/PublicationVersionPublished.event"

// Induction must not enumerate a size-limited prefix of a map or list. Keep the decisions,
// event construction, recorded times and transition checks in the interpreter.
export const proofInputs = [
  allHold,
  canRefute,
  eligibleClearance,
  currentClaim,
  hasProbes,
  startsTooEarly,
  targetsBlocker,
  expectedRulingDigest,
  validatedProposalDigest,
  pendingProposal,
  proposalField,
  removeSettled,
  reserveSettled,
  settledIds,
  unpublishedPending,
  unpublishedRuled,
  wasRuled,
  firstDuplicate,
  matchingIds,
  otherDuplicates,
  probesStillHold,
  alreadyChallenged,
  challengesCurrent,
  proposalIdTaken,
  addPending,
  rememberChallenge,
  appendVersion
] as const
