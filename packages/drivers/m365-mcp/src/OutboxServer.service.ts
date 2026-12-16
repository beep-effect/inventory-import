/**
 * The Microsoft 365 outbox MCP server: a second server beside the read-only one, with its own toolkit, its own
 * instructions and its own Entra registration, running on the driver's app-only lane for one configured mailbox.
 *
 * **Details**
 *
 * Like the read-only server it answers the stateless `2026-07-28` protocol first and the handshake-era versions
 * after it, because Claude Code and Claude Desktop open every MCP server with `initialize`. The mailbox comes from
 * the server's configuration, never from a tool's parameters.
 *
 * @packageDocumentation
 */

import type * as FileSystem from "effect/FileSystem"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import type * as Path from "effect/Path"
import type * as Stdio from "effect/Stdio"
import * as McpServer from "effect/ai/McpServer"
import type * as Digest from "effect/crypto/Digest"
import type * as SecureRandom from "effect/crypto/SecureRandom"

import { M365 } from "@beep/m365/M365"
import { M365AppOnlyConfigInput } from "@beep/m365/M365Config"
import type { M365Error } from "@beep/m365/M365Error"
import { sanitizedToolkit } from "@beep/mcp-kit/SanitizedSpan"
import { handshakeMcpProtocols } from "@beep/mcp-kit/Version"

import type { OutboxAttachmentError } from "./OutboxAttachmentSource.service.ts"
import { OutboxAttachmentPolicy, OutboxAttachmentSource } from "./OutboxAttachmentSource.service.ts"
import type { OutboxAuditError } from "./OutboxAuditLog.service.ts"
import { OutboxAuditIds, OutboxAuditLog } from "./OutboxAuditLog.service.ts"
import { OutboxBasisReader } from "./OutboxBasisReader.service.ts"
import type { OutboxConfig } from "./OutboxConfig.config.ts"
import { OutboxHandlerSettings, makeOutboxToolkitHandlers } from "./OutboxHandlers.service.ts"
import { OutboxToolkit } from "./OutboxTools.schema.ts"
import type { M365McpServerConfig } from "./Server.service.ts"

/**
 * The instructions the outbox server advertises on discovery.
 *
 * **Example** (The instructions say sending is disabled)
 *
 * ```ts
 * import * as Str from "effect/String"
 *
 * import { M365_OUTBOX_MCP_INSTRUCTIONS } from "@beep/m365-mcp/OutboxServer"
 *
 * Str.includes("Automated sending is disabled")(M365_OUTBOX_MCP_INSTRUCTIONS)
 * // => true
 * ```
 *
 * @category constants
 */
export const M365_OUTBOX_MCP_INSTRUCTIONS =
  "Microsoft 365 outbox for one configured mailbox: prepare a mail draft with attachments from local paths, read or delete that draft, and create or update calendar events. A draft can be pinned to the calendar events and messages it was written from (basis on create_draft); get_draft reports whether they changed, and m365_outbox_check_drafts rechecks every open draft and marks a stale one with an Outlook category. Call check_drafts before preparing or reviewing outbox drafts. Automated sending is disabled: m365_outbox_send_draft checks the draft but refuses even a matching expectation with VersionUnbound, without calling Graph's send action. A person can review and send the draft in Outlook. Clients may open with an initialize handshake or call tools directly; both work."

/**
 * The services the outbox handlers need: the driver, the attachment source, the audit log and the basis reader.
 *
 * @category models
 */
export type OutboxServices = M365 | OutboxAttachmentSource | OutboxAuditLog | OutboxBasisReader

/**
 * The outbox toolkit and its handlers for one mailbox registered on an MCP server, with no transport attached.
 *
 * **Details**
 *
 * {@link makeOutboxServerLayer} puts this on stdio; a conformance test mounts it on its own HTTP and stdio
 * harnesses. A failure to build the handlers is a defect: the process cannot serve without them.
 *
 * **Example** (The registrations for one mailbox)
 *
 * ```ts
 * import * as Layer from "effect/Layer"
 *
 * import { OutboxHandlerSettings } from "@beep/m365-mcp/OutboxHandlers"
 * import { makeOutboxRegistrations } from "@beep/m365-mcp/OutboxServer"
 *
 * Layer.isLayer(makeOutboxRegistrations(OutboxHandlerSettings.make({ mailbox: "mailbox@example.test" })))
 * // => true
 * ```
 *
 * @category layers
 */
export const makeOutboxRegistrations = (
  settings: OutboxHandlerSettings
): Layer.Layer<never, never, OutboxServices | Digest.Digest> =>
  sanitizedToolkit(OutboxToolkit).pipe(Layer.provide(makeOutboxToolkitHandlers(settings)), Layer.orDie)

/**
 * The stdio MCP server of the outbox toolkit for one mailbox, advertising the configured name and version.
 *
 * **Details**
 *
 * The server speaks every protocol version of `handshakeMcpProtocols`: `2026-07-28` first, then `2025-11-25`,
 * `2025-06-18`, `2025-03-26` and `2024-11-05`. A host that listed only `2026-07-28` would refuse Claude's
 * `initialize`, and the client would report the server as failed.
 *
 * @category layers
 */
export const makeOutboxServerLayer: {
  /**
   * Data-last: the handler settings first, giving a function over the server's identity.
   *
   * **Example** (A server layer in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as Layer from "effect/Layer"
   *
   * import { OutboxHandlerSettings } from "@beep/m365-mcp/OutboxHandlers"
   * import { makeOutboxServerLayer } from "@beep/m365-mcp/OutboxServer"
   * import { M365McpServerConfig } from "@beep/m365-mcp/Server"
   *
   * const settings = OutboxHandlerSettings.make({ mailbox: "mailbox@example.test" })
   * const config = M365McpServerConfig.make({ name: "beep-m365-outbox", version: "0.0.0" })
   * Layer.isLayer(pipe(config, makeOutboxServerLayer(settings)))
   * // => true
   * ```
   */
  (
    settings: OutboxHandlerSettings
  ): (config: M365McpServerConfig) => Layer.Layer<never, never, OutboxServices | Digest.Digest | Stdio.Stdio>
  /**
   * Data-first: the server's identity and the handler settings in one call.
   *
   * **Example** (A server layer for one mailbox)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   *
   * import { OutboxHandlerSettings } from "@beep/m365-mcp/OutboxHandlers"
   * import { makeOutboxServerLayer } from "@beep/m365-mcp/OutboxServer"
   * import { M365McpServerConfig } from "@beep/m365-mcp/Server"
   *
   * const settings = OutboxHandlerSettings.make({ mailbox: "mailbox@example.test" })
   * const config = M365McpServerConfig.make({ name: "beep-m365-outbox", version: "0.0.0" })
   * Layer.isLayer(makeOutboxServerLayer(config, settings))
   * // => true
   * ```
   */
  (
    config: M365McpServerConfig,
    settings: OutboxHandlerSettings
  ): Layer.Layer<never, never, OutboxServices | Digest.Digest | Stdio.Stdio>
} = dual(
  2,
  (
    config: M365McpServerConfig,
    settings: OutboxHandlerSettings
  ): Layer.Layer<never, never, OutboxServices | Digest.Digest | Stdio.Stdio> =>
    makeOutboxRegistrations(settings).pipe(
      Layer.provide(
        McpServer.layerStdio({
          name: config.name,
          version: config.version,
          instructions: M365_OUTBOX_MCP_INSTRUCTIONS,
          protocols: handshakeMcpProtocols
        })
      ),
      Layer.orDie
    )
)

/**
 * The handler settings a resolved outbox configuration implies: its mailbox and its attachment limits.
 *
 * @category getters
 */
export const outboxHandlerSettings = (config: OutboxConfig): OutboxHandlerSettings =>
  OutboxHandlerSettings.make({
    mailbox: config.mailbox,
    maxAttachments: config.attachments.maxAttachments,
    maxMessageAttachmentBytes: config.attachments.maxMessageAttachmentBytes
  })

/**
 * The live services of the outbox from its configuration: the app-only driver for the outbox registration, the
 * attachment source, the audit log and the basis reader bound to the configured mailbox.
 *
 * **Details**
 *
 * The layer fails when an attachment root cannot be enforced or the audit directory cannot be created, so the server
 * does not start in either case.
 *
 * @category layers
 */
export const makeOutboxLiveServices = (
  config: OutboxConfig
): Layer.Layer<
  OutboxServices,
  M365Error | OutboxAttachmentError | OutboxAuditError,
  FileSystem.FileSystem | Path.Path | Digest.Digest | SecureRandom.SecureRandom
> =>
  Layer.mergeAll(
    OutboxBasisReader.layer(config.mailbox).pipe(
      Layer.provideMerge(M365.makeAppOnlyLiveLayer(M365AppOnlyConfigInput.make(config.appOnly)))
    ),
    OutboxAttachmentSource.layer(OutboxAttachmentPolicy.make(config.attachments)),
    OutboxAuditLog.layer(config.auditDirectory).pipe(Layer.provide(OutboxAuditIds.layer))
  )
