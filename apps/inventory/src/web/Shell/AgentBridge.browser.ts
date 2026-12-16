/**
 * ui-sdk's agent bridge, loaded only when the page's address asks for it with `?agent`, so the agent test can read
 * every screen's controls by name on a deployed preview. Without `?agent` its code is never fetched. A step on
 * anything marked `data-agent-confirm` is refused: the bridge never confirms an import or takes one back.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import { loadChunk } from "@inventory/client/Chunk.browser"

/**
 * Whether the page's address asks for the agent bridge.
 *
 * @category predicates
 */
export const asksForAgent = (search: string): boolean => new URLSearchParams(search).has("agent")

/**
 * Creates the bridge and puts it on the page as `uiSdkAgent`. It must run before the page is drawn: the bridge only
 * hears the components made after it.
 *
 * @category programs
 */
export const installAgentBridge = loadChunk(() => import("@ui-sdk/react/agent")).pipe(
  Effect.map(({ createAgent }) => {
    Object.assign(globalThis, {
      uiSdkAgent: createAgent({ allow: (step) => O.isNone(O.fromUndefinedOr(step.confirm)) })
    })
  })
)
