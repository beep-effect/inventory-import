/**
 * Why a team or a defined role was refused.
 *
 * @packageDocumentation
 */

import * as ErrorReporter from "effect/ErrorReporter"
import type * as LogLevel from "effect/LogLevel"
import * as S from "effect/Schema"

import { Sentence } from "@inventory/kernel/Text"

import { $I } from "../internal/identity.ts"

const reason = Sentence.pipe(S.annotateKey({ description: "What happened and what to do, in words for the person." }))

/**
 * The team, member or defined role is not in this organization
 *
 * @category errors
 */
export class GroupNotFound extends S.TaggedError<GroupNotFound, { readonly brand: unique symbol }>(
  $I.id("GroupNotFound")
)(
  "GroupNotFound",
  { reason },
  { description: "The team, member or defined role is not in this organization", httpApiStatus: 404 }
) {
  /** A refusal: one Info line, with no stack. */
  override get [ErrorReporter.severity](): LogLevel.Severity {
    return "Info"
  }

  static readonly is = S.is(this)
}
export declare namespace GroupNotFound {
  /**
   * The refusal when the team, member or defined role is not in the organization.
   *
   * @category models
   */
  export interface Encoded {
    readonly _tag: "GroupNotFound"
    readonly reason: Sentence.Encoded
  }
}

/**
 * The person has no sign-in account, so they cannot be added to a team
 *
 * @category errors
 */
export class TeamMemberRefused extends S.TaggedError<TeamMemberRefused, { readonly brand: unique symbol }>(
  $I.id("TeamMemberRefused")
)(
  "TeamMemberRefused",
  { reason },
  {
    description: "The person has no sign-in account, so they cannot be added to a team",
    httpApiStatus: 409
  }
) {
  /** A refusal: one Warn line, with no stack. */
  override get [ErrorReporter.severity](): LogLevel.Severity {
    return "Warn"
  }

  static readonly is = S.is(this)
}
export declare namespace TeamMemberRefused {
  /**
   * The refusal when the person has no sign-in account to add to a team.
   *
   * @category models
   */
  export interface Encoded {
    readonly _tag: "TeamMemberRefused"
    readonly reason: Sentence.Encoded
  }
}

/**
 * The defined role would grant more than its base, or the member's stored role is not that base
 *
 * @category errors
 */
export class DefinedRoleRefused extends S.TaggedError<DefinedRoleRefused, { readonly brand: unique symbol }>(
  $I.id("DefinedRoleRefused")
)(
  "DefinedRoleRefused",
  { reason },
  {
    description: "The defined role would grant more than its base, or the member's stored role is not that base",
    httpApiStatus: 409
  }
) {
  /** A refusal: one Warn line, with no stack. */
  override get [ErrorReporter.severity](): LogLevel.Severity {
    return "Warn"
  }

  static readonly is = S.is(this)
}
export declare namespace DefinedRoleRefused {
  /**
   * The refusal when a defined role would grant more than its base.
   *
   * @category models
   */
  export interface Encoded {
    readonly _tag: "DefinedRoleRefused"
    readonly reason: Sentence.Encoded
  }
}
