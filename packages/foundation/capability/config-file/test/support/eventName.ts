/**
 * Names a config event by its variant, so a test can compare the order of a run's events as words.
 *
 * @packageDocumentation
 */

import { ConfigEventPayload } from "@beep/config-file/ConfigEvent"

/**
 * The variant name of one event payload.
 *
 * @category utilities
 */
export const eventName: (payload: ConfigEventPayload) => string = ConfigEventPayload.match({
  Discovered: () => "Discovered",
  NotFound: () => "NotFound",
  Parsed: () => "Parsed",
  ParseFailed: () => "ParseFailed",
  Validated: () => "Validated",
  ValidationFailed: () => "ValidationFailed",
  Resolved: () => "Resolved",
  Loaded: () => "Loaded",
  StringifyFailed: () => "StringifyFailed",
  Written: () => "Written",
  Saved: () => "Saved",
  Updated: () => "Updated"
})
