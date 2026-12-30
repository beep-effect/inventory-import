/**
 * Safe reasons the rehearsal cannot display or change a private draft.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../../internal/identity.ts"

const OfflineReason = LiteralKit([
  "Unprepared",
  "Locked",
  "Expired",
  "Clock",
  "Changed",
  "Renewed",
  "Removed",
  "Cleanup",
  "Storage",
  "Save",
  "Upgrade",
  "Busy",
  "Offline"
]).pipe($I.annotate("OfflineReason", { description: "Why offline access or a local save stopped" }))

/**
 * The local CSV workspace could not complete this operation
 *
 * **Details**
 *
 * No exception message, permission payload, member or draft data is displayed.
 *
 * @see {@link OfflineRefusal.Encoded} for the refusal shape
 * @category errors
 */
export class OfflineRefusal extends S.TaggedError<OfflineRefusal, { readonly brand: unique symbol }>(
  $I.id("OfflineRefusal")
)(
  "OfflineRefusal",
  { reason: OfflineReason },
  { description: "The local CSV workspace could not complete this operation" }
) {
  static readonly because = (reason: OfflineRefusal["reason"]) => () => this.make({ reason })
  static readonly explain = (problem: OfflineRefusal) =>
    OfflineReason.match(problem.reason, {
      Unprepared: () => "This browser is not prepared. Sign in online and choose Prepare this browser.",
      Locked: () => "Your draft is locked. Check access online to open it again.",
      Expired: () => "Offline access ended. Your work is still here. Check access online.",
      Clock: () => "The device clock moved back. Check access online before reopening your work.",
      Changed: () => "The account or organization changed. Check access online.",
      Renewed: () => "Another tab checked access again and took over. Check access here to go on in this tab.",
      Removed: () => "This membership ended. Its local files and unsent changes were removed.",
      Cleanup: () =>
        "Cleanup is waiting for another tab or browser storage. This work stays locked. Close other tabs and retry.",
      Storage: () =>
        "Offline storage is unavailable. Check free space, browser permissions and your connection, then retry.",
      Save: () => "Not saved. Check free space and retry. The previous save is still on this device.",
      Upgrade: () => "This version could not open your workspace. Your saved work is still on this device.",
      Busy: () => "Another tab changed the draft. Reopen it to see the current version.",
      Offline: () => "Connect to check access. Your work stays locked on this device."
    })
}
export declare namespace OfflineRefusal {
  /**
   * Failure details safe to share between the local views.
   *
   * @see {@link OfflineRefusal} for the schema that checks the reason
   * @category models
   */
  export interface Encoded {
    readonly _tag: "OfflineRefusal"
    readonly reason:
      | "Unprepared"
      | "Locked"
      | "Expired"
      | "Clock"
      | "Changed"
      | "Renewed"
      | "Removed"
      | "Cleanup"
      | "Storage"
      | "Save"
      | "Upgrade"
      | "Busy"
      | "Offline"
  }
}
