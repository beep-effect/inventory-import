/**
 * The handlers of the read-only Microsoft 365 tools: each calls the matching `@beep/m365` verb and turns a driver
 * failure into the tool's {@link M365ToolError}.
 *
 * **Details**
 *
 * A handler is a thin wrapper: it adds no read of its own and writes nothing. A tool call's arguments never reach a
 * span; the server mounts the toolkit through `sanitizedToolkit`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import type * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as Tool from "effect/ai/Tool"

import { M365 } from "@beep/m365/M365"
import type { M365Error, M365ErrorReason } from "@beep/m365/M365Error"

import { M365ToolError, M365Toolkit } from "./M365Tools.schema.ts"

const retryableReasons: ReadonlyArray<M365ErrorReason> = ["Throttled", "Transport"]

const toM365ToolError =
  (tool: { readonly operation: string; readonly toolName: string }) =>
  (error: M365Error): M365ToolError =>
    M365ToolError.make({
      message: `Microsoft 365 ${tool.operation} failed: ${error.reason}`,
      operation: tool.operation,
      reason: O.some(error.reason),
      retryable: A.contains(retryableReasons, error.reason),
      toolName: tool.toolName
    })

const finalize =
  (tool: { readonly operation: string; readonly toolName: string }) =>
  <Success, Services>(
    effect: Effect.Effect<Success, M365Error, Services>
  ): Effect.Effect<Success, M365ToolError, Services> =>
    effect.pipe(Effect.mapError(toM365ToolError(tool)))

/**
 * The handler layer of the read-only toolkit over the Microsoft 365 driver.
 *
 * **Details**
 *
 * Each handler fails only with the tool's {@link M365ToolError}, naming the tool, the driver operation and the
 * driver's reason; a throttled call and a transport failure are marked retryable.
 *
 * @category layers
 */
export const M365ToolkitHandlersLive: Layer.Layer<
  Tool.HandlersFor<typeof M365Toolkit.tools>,
  never,
  M365
> = M365Toolkit.toLayer(
  Effect.gen(function* () {
    const m365 = yield* M365

    const m365_delta_drive_items = Effect.fn("M365Toolkit.m365_delta_drive_items")(
      m365.deltaDriveItems,
      finalize({ operation: "deltaDriveItems", toolName: "m365_delta_drive_items" })
    )
    const m365_download_drive_item_content = Effect.fn("M365Toolkit.m365_download_drive_item_content")(
      m365.downloadDriveItemContent,
      finalize({ operation: "downloadDriveItemContent", toolName: "m365_download_drive_item_content" })
    )
    const m365_get_event = Effect.fn("M365Toolkit.m365_get_event")(
      m365.getEvent,
      finalize({ operation: "getEvent", toolName: "m365_get_event" })
    )
    const m365_get_list_item = Effect.fn("M365Toolkit.m365_get_list_item")(
      m365.getListItem,
      finalize({ operation: "getListItem", toolName: "m365_get_list_item" })
    )
    const m365_get_message = Effect.fn("M365Toolkit.m365_get_message")(
      m365.getMessage,
      finalize({ operation: "getMessage", toolName: "m365_get_message" })
    )
    const m365_get_site = Effect.fn("M365Toolkit.m365_get_site")(
      m365.getSite,
      finalize({ operation: "getSite", toolName: "m365_get_site" })
    )
    const m365_list_drive_item_versions = Effect.fn("M365Toolkit.m365_list_drive_item_versions")(
      m365.listDriveItemVersions,
      finalize({ operation: "listDriveItemVersions", toolName: "m365_list_drive_item_versions" })
    )
    const m365_list_drives = Effect.fn("M365Toolkit.m365_list_drives")(
      m365.listDrives,
      finalize({ operation: "listDrives", toolName: "m365_list_drives" })
    )
    const m365_list_events = Effect.fn("M365Toolkit.m365_list_events")(
      m365.listEvents,
      finalize({ operation: "listEvents", toolName: "m365_list_events" })
    )
    const m365_list_messages = Effect.fn("M365Toolkit.m365_list_messages")(
      m365.listMessages,
      finalize({ operation: "listMessages", toolName: "m365_list_messages" })
    )
    const m365_list_sites = Effect.fn("M365Toolkit.m365_list_sites")(
      m365.listSites,
      finalize({ operation: "listSites", toolName: "m365_list_sites" })
    )

    return {
      m365_delta_drive_items,
      m365_download_drive_item_content,
      m365_get_event,
      m365_get_list_item,
      m365_get_message,
      m365_get_site,
      m365_list_drive_item_versions,
      m365_list_drives,
      m365_list_events,
      m365_list_messages,
      m365_list_sites
    }
  })
)
