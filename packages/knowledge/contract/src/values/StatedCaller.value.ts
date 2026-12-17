/**
 * The agent caller the site's Worker has checked, as it states it to the model's Worker in a header of its own request
 * on the service binding. Only the site writes it: the site removes the header from every request it forwards, and the
 * model reads it only on the server Api, which no page reaches.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../internal/identity.ts"
import { KnowledgeCaller } from "./KnowledgeCaller.value.ts"

/**
 * The header the site's Worker states a checked agent caller in, on its own request to the model's Worker.
 *
 * **When to use**
 *
 * Where the site sends a knowledge command or read as an agent, and where it forwards a page's request and must
 * remove the header first.
 *
 * **Gotchas**
 *
 * A person is never stated here: the model reads a person from the session cookie.
 *
 * **Example** (The header's name)
 *
 * ```ts
 * import { statedCallerHeader } from "@inventory/knowledge-contract/values/StatedCaller.value"
 *
 * statedCallerHeader // => "x-knowledge-stated-caller"
 * ```
 *
 * @category constants
 */
export const statedCallerHeader = "x-knowledge-stated-caller"

/**
 * An agent caller the site's Worker has checked, as JSON in a header.
 *
 * **Details**
 *
 * The value is the `Agent` case of `KnowledgeCaller` written as JSON: the organization and member its token names, the
 * member's role, and the run its scope caps. The model's knowledge session acts as that agent, with that run.
 *
 * **Example** (Reading a stated agent)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import * as S from "effect/Schema"
 * import { StatedCaller } from "@inventory/knowledge-contract/values/StatedCaller.value"
 *
 * const stated = S.decodeUnknownOption(StatedCaller)(
 *   '{"_tag":"Agent","organizationId":"org_prairie","memberId":"mem_dana","role":"editor","run":{"agent":"Claude","maxRole":"editor"}}'
 * )
 * O.map(stated, (agent) => agent.run.agent) // => O.some("Claude")
 * ```
 *
 * @see {@link StatedCaller.Encoded} for the header's text.
 * @category models
 */
export const StatedCaller = S.fromJsonString(KnowledgeCaller.cases.Agent).pipe(
  $I.annotate("StatedCaller", { description: "An agent caller the site's Worker has checked, as JSON in a header." })
)
export type StatedCaller = typeof StatedCaller.Type
export declare namespace StatedCaller {
  /**
   * The encoded form of StatedCaller: the agent caller as JSON text.
   *
   * @see {@link StatedCaller} for the agent it decodes to.
   * @category models
   */
  export type Encoded = string
}
