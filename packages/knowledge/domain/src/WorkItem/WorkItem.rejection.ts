/**
 * Reasons a command leaves the step unchanged.
 *
 * @packageDocumentation
 */

import * as ErrorReporter from "effect/ErrorReporter"
import type * as LogLevel from "effect/LogLevel"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { $I } from "../internal/identity.ts"

/**
 * The acting member cannot perform this command.
 *
 * @category errors
 */
export class NotPermitted extends Domain.Rejection(
  "NotPermitted",
  {},
  $I.named("NotPermitted", { description: "The acting member cannot perform this command." })
) {
  override readonly [ErrorReporter.severity]?: LogLevel.Severity = "Info"

  static readonly is = S.is(this)
}

/**
 * The publication has been withdrawn.
 *
 * @category errors
 */
export class WorkItemWithdrawn extends Domain.Rejection(
  "WorkItemWithdrawn",
  {},
  $I.named("WorkItemWithdrawn", { description: "The publication has been withdrawn." })
) {
  override readonly [ErrorReporter.severity]?: LogLevel.Severity = "Info"
}

/**
 * The reviewer saw a different publication revision.
 *
 * @category errors
 */
export class HeadMoved extends Domain.Rejection(
  "HeadMoved",
  {},
  $I.named("HeadMoved", { description: "The reviewer saw a different publication revision." })
) {
  override readonly [ErrorReporter.severity]?: LogLevel.Severity = "Info"
}

/**
 * This step already used the proposal identifier.
 *
 * @category errors
 */
export class ProposalIdTaken extends Domain.Rejection(
  "ProposalIdTaken",
  {},
  $I.named("ProposalIdTaken", { description: "This step already used the proposal identifier." })
) {
  override readonly [ErrorReporter.severity]?: LogLevel.Severity = "Info"
}

/**
 * No accepted version can be corrected.
 *
 * @category errors
 */
export class NothingToCorrect extends Domain.Rejection(
  "NothingToCorrect",
  {},
  $I.named("NothingToCorrect", { description: "No accepted version can be corrected." })
) {
  override readonly [ErrorReporter.severity]?: LogLevel.Severity = "Info"
}

/**
 * A subsequent claim must identify how it changes history.
 *
 * @category errors
 */
export class CorrectionMissing extends Domain.Rejection(
  "CorrectionMissing",
  {},
  $I.named("CorrectionMissing", { description: "A subsequent claim must identify how it changes history." })
) {
  override readonly [ErrorReporter.severity]?: LogLevel.Severity = "Info"
}

/**
 * A change must start after the current version.
 *
 * @category errors
 */
export class StartsTooEarly extends Domain.Rejection(
  "StartsTooEarly",
  {},
  $I.named("StartsTooEarly", { description: "A change must start after the current version." })
) {
  override readonly [ErrorReporter.severity]?: LogLevel.Severity = "Info"
}

/**
 * The target version is missing or already refuted.
 *
 * @category errors
 */
export class RefutesUnknownVersion extends Domain.Rejection(
  "RefutesUnknownVersion",
  {},
  $I.named("RefutesUnknownVersion", { description: "The target version is missing or already refuted." })
) {
  override readonly [ErrorReporter.severity]?: LogLevel.Severity = "Info"
}

/**
 * An agent needs a witness for a clearance or refutation.
 *
 * @category errors
 */
export class NeedsProbe extends Domain.Rejection(
  "NeedsProbe",
  {},
  $I.named("NeedsProbe", { description: "An agent needs a witness for a clearance or refutation." })
) {
  override readonly [ErrorReporter.severity]?: LogLevel.Severity = "Info"
}

/**
 * The observation does not test the named dependency.
 *
 * @category errors
 */
export class ProbeNotForThisBlocker extends Domain.Rejection(
  "ProbeNotForThisBlocker",
  {},
  $I.named("ProbeNotForThisBlocker", { description: "The observation does not test the named dependency." })
) {
  override readonly [ErrorReporter.severity]?: LogLevel.Severity = "Info"
}

/**
 * A required observation is absent or unsuccessful.
 *
 * @category errors
 */
export class ProbeDoesNotHold extends Domain.Rejection(
  "ProbeDoesNotHold",
  {},
  $I.named("ProbeDoesNotHold", { description: "A required observation is absent or unsuccessful." })
) {
  override readonly [ErrorReporter.severity]?: LogLevel.Severity = "Info"
}

/**
 * This revision already received the same challenge.
 *
 * @category errors
 */
export class AlreadyChallenged extends Domain.Rejection(
  "AlreadyChallenged",
  {},
  $I.named("AlreadyChallenged", { description: "This revision already received the same challenge." })
) {
  override readonly [ErrorReporter.severity]?: LogLevel.Severity = "Info"
}

/**
 * The signed ruling does not cover this command.
 *
 * @category errors
 */
export class NotSigned extends Domain.Rejection(
  "NotSigned",
  {},
  $I.named("NotSigned", { description: "The signed ruling does not cover this command." })
) {
  override readonly [ErrorReporter.severity]?: LogLevel.Severity = "Info"
}

/**
 * The proposal identifier is unknown to this step.
 *
 * @category errors
 */
export class ProposalNotFound extends Domain.Rejection(
  "ProposalNotFound",
  {},
  $I.named("ProposalNotFound", { description: "The proposal identifier is unknown to this step." })
) {
  override readonly [ErrorReporter.severity]?: LogLevel.Severity = "Info"
}

/**
 * The proposal has already been ruled on.
 *
 * @category errors
 */
export class NotPending extends Domain.Rejection(
  "NotPending",
  {},
  $I.named("NotPending", { description: "The proposal has already been ruled on." })
) {
  override readonly [ErrorReporter.severity]?: LogLevel.Severity = "Info"
}

/**
 * The submitted claim differs from the reviewed digest.
 *
 * @category errors
 */
export class DigestChanged extends Domain.Rejection(
  "DigestChanged",
  {},
  $I.named("DigestChanged", { description: "The submitted claim differs from the reviewed digest." })
) {
  override readonly [ErrorReporter.severity]?: LogLevel.Severity = "Info"
}

/**
 * There is no publication to withdraw.
 *
 * @category errors
 */
export class NothingPublished extends Domain.Rejection(
  "NothingPublished",
  {},
  $I.named("NothingPublished", { description: "There is no publication to withdraw." })
) {
  override readonly [ErrorReporter.severity]?: LogLevel.Severity = "Info"
}

/**
 * A proposal cannot start after its submission.
 *
 * @category errors
 */
export class StartsInTheFuture extends Domain.Rejection(
  "StartsInTheFuture",
  {},
  $I.named("StartsInTheFuture", { description: "A proposal cannot start after its submission." })
) {
  override readonly [ErrorReporter.severity]?: LogLevel.Severity = "Info"
}

/**
 * The cited evidence could not be read.
 *
 * @category errors
 */
export class EvidenceNotFound extends Domain.Rejection(
  "EvidenceNotFound",
  {},
  $I.named("EvidenceNotFound", { description: "The cited evidence could not be read." })
) {
  override readonly [ErrorReporter.severity]?: LogLevel.Severity = "Info"

  static readonly is = S.is(this)
}
