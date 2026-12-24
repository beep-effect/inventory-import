/**
 * The commands a mapping driver can send over the recording browser's loopback relay.
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "./internal/identity.ts"

// Playwright 1.66.1, CRBrowser.connect and CRBrowserContext: discover the browser, open a blank page
// or a disposable context and attach a page inspector. The relay restricts the target parameters.
const browser = [
  "Browser.getVersion",
  "Browser.getWindowForTarget",
  "Browser.getWindowBounds",
  "Browser.setWindowBounds",
  "Browser.setDownloadBehavior",
  "Target.getTargetInfo",
  "Target.setAutoAttach",
  "Target.attachToBrowserTarget",
  "Target.attachToTarget",
  "Target.detachFromTarget",
  "Target.createBrowserContext",
  "Target.disposeBrowserContext",
  "Target.createTarget",
  "Target.closeTarget"
] as const

// FrameSession initialization, navigation and screenshots. No Fetch interception, network overrides,
// arbitrary resource loading, cookie access, permission changes or nested CDP message transport.
const page = [
  "Page.enable",
  "Page.getFrameTree",
  "Page.setLifecycleEventsEnabled",
  "Page.createIsolatedWorld",
  "Page.addScriptToEvaluateOnNewDocument",
  "Page.removeScriptToEvaluateOnNewDocument",
  "Page.setFontFamilies",
  "Page.setInterceptFileChooserDialog",
  "Page.handleJavaScriptDialog",
  "Page.navigate",
  "Page.reload",
  "Page.getNavigationHistory",
  "Page.navigateToHistoryEntry",
  "Page.bringToFront",
  "Page.getLayoutMetrics",
  "Page.captureScreenshot",
  // Explorer video-start and video-stop, including acknowledgements while the clip records.
  "Page.startScreencast",
  "Page.screencastFrameAck",
  "Page.stopScreencast",
  "Page.close",
  "Inspector.enable",
  "Log.enable",
  "Network.enable",
  "Network.getResponseBody",
  "Emulation.setFocusEmulationEnabled",
  "Emulation.setDeviceMetricsOverride",
  "Emulation.setEmulatedMedia",
  "Emulation.setDefaultBackgroundColorOverride"
] as const

// CRExecutionContext, CRDOM and input dispatch: the walk reads the DOM, runs locators and acts on the page.
// The driver is trusted to run page JavaScript. It is never given a worker session.
const walk = [
  "Runtime.enable",
  "Runtime.disable",
  "Runtime.runIfWaitingForDebugger",
  "Runtime.evaluate",
  "Runtime.callFunctionOn",
  "Runtime.getProperties",
  "Runtime.releaseObject",
  "Runtime.addBinding",
  "DOM.describeNode",
  "DOM.getBoxModel",
  "DOM.getContentQuads",
  "DOM.getFrameOwner",
  "DOM.resolveNode",
  "DOM.scrollIntoViewIfNeeded",
  "Input.dispatchKeyEvent",
  "Input.dispatchMouseEvent",
  "Input.dispatchTouchEvent",
  "Input.insertText",
  "Input.setInterceptDrags",
  "Input.dispatchDragEvent"
] as const

// Decode only a bounded protocol name for refusal receipts. Never copy the request or its arguments.
const nameOnly = S.decodeOption(
  S.fromJsonString(
    S.Struct({
      method: S.String.check(S.isMaxLength(128), S.isPattern(/^[A-Za-z]+[.][A-Za-z0-9]+$/))
    })
  )
)

const methods = [...browser, ...page, ...walk] as const

/**
 * An allowed request from the mapping driver
 *
 * **Details**
 *
 * Unlisted methods fail decoding before Chrome sees a command.
 *
 * @see {@link DriverCommand.Encoded} for the wire fields
 * @category models
 */
export class DriverCommand extends S.Opaque<DriverCommand, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.Int.pipe(S.annotateKey({ description: "Request number chosen by the driver" })),
    method: S.Literals(methods).pipe(S.annotateKey({ description: "One supported driver operation" })),
    sessionId: S.optionalKey(S.NonEmptyString).pipe(S.annotateKey({ description: "A child of this driver's session" })),
    params: S.optionalKey(S.JsonObject).pipe(S.annotateKey({ description: "Arguments of the operation" }))
  }).pipe($I.annotate("DriverCommand", { description: "An allowed request from the mapping driver" }))
) {
  /** A safe method label even when the command is outside the allowed list. */
  static readonly nameOnly = nameOnly

  static readonly FromJson = S.fromJsonString(DriverCommand).pipe(
    withStatics((codec) => ({ decodeOption: S.decodeOption(codec) }))
  )
}

export declare namespace DriverCommand {
  /**
   * The request number, allowed method and optional routing and argument fields.
   *
   * @see {@link DriverCommand} for the decoder
   * @category models
   */
  export interface Encoded {
    readonly id: number
    readonly method: (typeof methods)[number]
    readonly sessionId?: string
    readonly params?: S.JsonObject
  }
}
