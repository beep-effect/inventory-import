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
 * @see {@link GroupNotFound.Encoded} for the response tag for a missing group resource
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
   * The refusal on the wire.
   *
   * @see {@link GroupNotFound} for the refusal for a team, member or role outside this organization
   * @category models
   */
  export interface Encoded {
    readonly _tag: "GroupNotFound"
    readonly reason: string
  }
}

/**
 * The person has no sign-in account, so they cannot be added to a team
 *
 * @see {@link TeamMemberRefused.Encoded} for the response tag when a member has no account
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
  /** A conflict: one Warn line, with no stack. */
  override get [ErrorReporter.severity](): LogLevel.Severity {
    return "Warn"
  }

  static readonly is = S.is(this)
}

export declare namespace TeamMemberRefused {
  /**
   * The refusal on the wire.
   *
   * @see {@link TeamMemberRefused} for the refusal for a person who cannot sign in
   * @category models
   */
  export interface Encoded {
    readonly _tag: "TeamMemberRefused"
    readonly reason: string
  }
}

/**
 * The defined role would grant more than its base, or the member's stored role is not that base
 *
 * @see {@link DefinedRoleRefused.Encoded} for the response tag for an invalid role definition or grant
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
  /** A conflict: one Warn line, with no stack. */
  override get [ErrorReporter.severity](): LogLevel.Severity {
    return "Warn"
  }

  static readonly is = S.is(this)
}

export declare namespace DefinedRoleRefused {
  /**
   * The refusal on the wire.
   *
   * @see {@link DefinedRoleRefused} for the refusal when permissions or membership conflict with the base role
   * @category models
   */
  export interface Encoded {
    readonly _tag: "DefinedRoleRefused"
    readonly reason: string
  }
}
