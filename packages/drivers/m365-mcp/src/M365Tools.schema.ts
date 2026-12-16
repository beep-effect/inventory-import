/**
 * The read-only Microsoft 365 tools' contract for an AI caller: eleven tools that mirror the read side of the
 * `@beep/m365` driver, each with the driver's own request as its parameters, the driver's answer as its success and
 * the shared {@link M365ToolError} as its failure.
 *
 * **Details**
 *
 * No write, mutation or ingestion verb is exposed here; the outbox server holds the writes. A tool failure is
 * returned to the caller as a result, never raised.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Tool from "effect/ai/Tool"
import * as Toolkit from "effect/ai/Toolkit"

import {
  M365DeltaDriveItemsRequest,
  M365DownloadDriveItemContentRequest,
  M365DriveCollection,
  M365DriveItemCollection,
  M365DriveItemDownload,
  M365DriveItemVersionCollection,
  M365EventCollection,
  M365GetEventRequest,
  M365GetListItemRequest,
  M365GetMessageRequest,
  M365GetSiteRequest,
  M365ListDriveItemVersionsRequest,
  M365ListDrivesRequest,
  M365ListEventsRequest,
  M365ListMessagesRequest,
  M365ListSitesRequest,
  M365MessageCollection,
  M365SiteCollection
} from "@beep/m365/M365"
import { M365ErrorReason } from "@beep/m365/M365Error"
import { GraphEvent, GraphListItem, GraphMessage, GraphSite } from "@beep/m365/M365Graph"
import { annotateFourHints, readOnlyToolHints } from "@beep/mcp-kit/ToolAnnotations"

import { $I } from "./internal/identity.ts"

/**
 * Structured Microsoft 365 MCP tool failure with retry metadata.
 *
 * **Details**
 *
 * `reason` is the driver's own reason when the driver failed, and absent otherwise. `retryable` is true only for a
 * throttled call or a transport failure.
 *
 * **Example** (A throttled call the caller may repeat)
 *
 * ```ts
 * import * as O from "effect/Option"
 *
 * import { M365ToolError } from "@beep/m365-mcp/M365Tools"
 *
 * M365ToolError.make({
 *   message: "Microsoft 365 listDrives failed: Throttled",
 *   operation: "listDrives",
 *   reason: O.some("Throttled"),
 *   retryable: true,
 *   toolName: "m365_list_drives"
 * }).retryable
 * // => true
 * ```
 *
 * @see {@link M365ToolError.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class M365ToolError extends S.Opaque<M365ToolError, { readonly brand: unique symbol }>()(
  S.Struct({
    message: S.NonEmptyString.annotateKey({
      description: "Human-readable failure message safe to return to an MCP tool caller."
    }),
    operation: S.NonEmptyString.annotateKey({
      description: "Driver operation that failed."
    }),
    reason: S.OptionFromOptionalKey(M365ErrorReason).pipe(S.withConstructorDefault(Effect.succeedNone)).annotateKey({
      description: "Stable failure category or driver error reason."
    }),
    retryable: S.Boolean.annotateKey({
      description: "Whether retrying the same tool call may reasonably succeed."
    }),
    toolName: S.NonEmptyString.annotateKey({
      description: "MCP tool that returned the failure."
    })
  }).pipe(
    $I.annotate("M365ToolError", {
      description: "Structured Microsoft 365 MCP tool failure with retry metadata."
    })
  )
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
  static readonly equivalence = S.toEquivalence(this)
}

export declare namespace M365ToolError {
  /**
   * {@link M365ToolError} as it is encoded.
   *
   * @see {@link M365ToolError} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly message: string
    readonly operation: string
    readonly reason?: M365ErrorReason.Encoded
    readonly retryable: boolean
    readonly toolName: string
  }
}

/**
 * The tool that lists the SharePoint and OneDrive drives the tenant shows, for one site or all.
 *
 * @category constants
 */
export const M365ListDrivesTool = annotateFourHints(
  Tool.make("m365_list_drives", {
    description: "List Microsoft 365 drives for an optional site.",
    failure: M365ToolError,
    failureMode: "return",
    parameters: M365ListDrivesRequest,
    success: M365DriveCollection
  }),
  readOnlyToolHints
)

/**
 * The tool that lists the SharePoint sites the tenant shows.
 *
 * @category constants
 */
export const M365ListSitesTool = annotateFourHints(
  Tool.make("m365_list_sites", {
    description: "List Microsoft 365 SharePoint sites.",
    failure: M365ToolError,
    failureMode: "return",
    parameters: M365ListSitesRequest,
    success: M365SiteCollection
  }),
  readOnlyToolHints
)

/**
 * The tool that reads one SharePoint site by its id or path.
 *
 * @category constants
 */
export const M365GetSiteTool = annotateFourHints(
  Tool.make("m365_get_site", {
    description: "Get a Microsoft 365 SharePoint site.",
    failure: M365ToolError,
    failureMode: "return",
    parameters: M365GetSiteRequest,
    success: GraphSite
  }),
  readOnlyToolHints
)

/**
 * The tool that reads a drive's delta feed: the items that changed.
 *
 * @category constants
 */
export const M365DeltaDriveItemsTool = annotateFourHints(
  Tool.make("m365_delta_drive_items", {
    description: "Read Microsoft 365 drive item delta changes.",
    failure: M365ToolError,
    failureMode: "return",
    parameters: M365DeltaDriveItemsRequest,
    success: M365DriveItemCollection
  }),
  readOnlyToolHints
)

/**
 * The tool that downloads a drive item's bytes, or says the item was skipped as encrypted.
 *
 * @category constants
 */
export const M365DownloadDriveItemContentTool = annotateFourHints(
  Tool.make("m365_download_drive_item_content", {
    description: "Download Microsoft 365 drive item content bytes.",
    failure: M365ToolError,
    failureMode: "return",
    parameters: M365DownloadDriveItemContentRequest,
    success: M365DriveItemDownload
  }),
  readOnlyToolHints
)

/**
 * The tool that reads the SharePoint list item fields of a drive item.
 *
 * @category constants
 */
export const M365GetListItemTool = annotateFourHints(
  Tool.make("m365_get_list_item", {
    description: "Get Microsoft 365 list item fields for a drive item.",
    failure: M365ToolError,
    failureMode: "return",
    parameters: M365GetListItemRequest,
    success: GraphListItem
  }),
  readOnlyToolHints
)

/**
 * The tool that lists the versions of a drive item.
 *
 * @category constants
 */
export const M365ListDriveItemVersionsTool = annotateFourHints(
  Tool.make("m365_list_drive_item_versions", {
    description: "List Microsoft 365 drive item versions.",
    failure: M365ToolError,
    failureMode: "return",
    parameters: M365ListDriveItemVersionsRequest,
    success: M365DriveItemVersionCollection
  }),
  readOnlyToolHints
)

/**
 * The tool that lists Outlook mail messages.
 *
 * @category constants
 */
export const M365ListMessagesTool = annotateFourHints(
  Tool.make("m365_list_messages", {
    description: "List Microsoft 365 Outlook mail messages.",
    failure: M365ToolError,
    failureMode: "return",
    parameters: M365ListMessagesRequest,
    success: M365MessageCollection
  }),
  readOnlyToolHints
)

/**
 * The tool that reads one Outlook mail message.
 *
 * @category constants
 */
export const M365GetMessageTool = annotateFourHints(
  Tool.make("m365_get_message", {
    description: "Get a Microsoft 365 Outlook mail message.",
    failure: M365ToolError,
    failureMode: "return",
    parameters: M365GetMessageRequest,
    success: GraphMessage
  }),
  readOnlyToolHints
)

/**
 * The tool that lists Outlook calendar events.
 *
 * @category constants
 */
export const M365ListEventsTool = annotateFourHints(
  Tool.make("m365_list_events", {
    description: "List Microsoft 365 Outlook calendar events.",
    failure: M365ToolError,
    failureMode: "return",
    parameters: M365ListEventsRequest,
    success: M365EventCollection
  }),
  readOnlyToolHints
)

/**
 * The tool that reads one Outlook calendar event.
 *
 * @category constants
 */
export const M365GetEventTool = annotateFourHints(
  Tool.make("m365_get_event", {
    description: "Get a Microsoft 365 Outlook calendar event.",
    failure: M365ToolError,
    failureMode: "return",
    parameters: M365GetEventRequest,
    success: GraphEvent
  }),
  readOnlyToolHints
)

/**
 * The Effect AI toolkit of the eleven read-only Microsoft 365 tools.
 *
 * **Details**
 *
 * `M365ToolkitHandlersLive` provides its handlers; the read-only server mounts it.
 *
 * **Example** (Find a tool by name)
 *
 * ```ts
 * import { M365Toolkit } from "@beep/m365-mcp/M365Tools"
 *
 * M365Toolkit.tools.m365_list_drives.name
 * // => "m365_list_drives"
 * ```
 *
 * @category constants
 */
export const M365Toolkit = Toolkit.make(
  M365ListDrivesTool,
  M365ListSitesTool,
  M365GetSiteTool,
  M365DeltaDriveItemsTool,
  M365DownloadDriveItemContentTool,
  M365GetListItemTool,
  M365ListDriveItemVersionsTool,
  M365ListMessagesTool,
  M365GetMessageTool,
  M365ListEventsTool,
  M365GetEventTool
)

export type M365Toolkit = typeof M365Toolkit
