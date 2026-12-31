/**
 * Safe reasons the page cannot display or change a private draft.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../../internal/identity.ts"

const OfflineReason = LiteralKit([
  "Browser",
  "Unprepared",
  "NotPrepared",
  "Locked",
  "Expired",
  "Clock",
  "Changed",
  "Renewed",
  "Removed",
  "Cleanup",
  "Storage",
  "OpenElsewhere",
  "Save",
  "Newer",
  "NotUpgraded",
  "Unopened",
  "Full",
  "Busy",
  "Unanswered",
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
  /** Whether nobody knows if the worker did what it was asked. The next read tells. */
  static readonly leavesOpen = ({ reason }: OfflineRefusal) => reason === "Busy" || reason === "Unanswered"
  static readonly explain = (problem: OfflineRefusal) =>
    OfflineReason.match(problem.reason, {
      Browser: () =>
        "Offline import works in Chrome, Edge and similar browsers. Importing online works in this one. Nothing was stored on this device.",
      Unprepared: () => "This browser is not prepared for offline import. The Prepare page says whether it can be.",
      NotPrepared: () =>
        "The app could not confirm with the site that you may prepare this browser. Nothing on this device was changed. Check your connection, then try again.",
      Locked: () => "Offline import is locked on this device. Check access online to open it again.",
      Expired: () => "Offline access ended. Nothing was removed from this device. Check access online.",
      Clock: () => "The device clock moved back. Check access online before reopening your work.",
      Changed: () => "The account or organization changed. Check access online.",
      Renewed: () => "Another tab checked access again and took over. Check access here to go on in this tab.",
      Removed: () => "This membership ended. Its local files and unsent changes were removed.",
      Cleanup: () =>
        "Cleanup is waiting for another tab or browser storage. This work stays locked. Close other tabs and retry.",
      Storage: () =>
        "Offline storage is unavailable. Check free space, browser permissions and your connection, then retry.",
      OpenElsewhere: () => "The offline page is open in another tab. Close it, then retry.",
      Save: () => "Not saved. Check free space and retry. The previous save is still on this device.",
      Newer: () =>
        "A newer version of the app saved this work. It is still on this device. Prepare online to get that version.",
      NotUpgraded: () => "The update of your saved work did not finish. Nothing was changed. Retry.",
      Unopened: () => "Your saved work could not be opened. It was not changed. Retry.",
      Full: () => "This device has no room to open your saved work. It is still here. Free some space, then retry.",
      Busy: () => "Another tab changed the draft. Reopen it to see the current version.",
      Unanswered: () => "This device did not finish in time. Nothing was removed from this device. Retry.",
      Offline: () => "Connect to check access. Until then offline import stays locked on this device."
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
      | "Browser"
      | "Unprepared"
      | "NotPrepared"
      | "Locked"
      | "Expired"
      | "Clock"
      | "Changed"
      | "Renewed"
      | "Removed"
      | "Cleanup"
      | "Storage"
      | "OpenElsewhere"
      | "Save"
      | "Newer"
      | "NotUpgraded"
      | "Unopened"
      | "Full"
      | "Busy"
      | "Unanswered"
      | "Offline"
  }
}
