/**
 * An agent run: which agent acts for the signed-in person, and the most it may do.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as S from "effect/Schema"

import { Role, hasRole } from "./Role.schema.ts"
import { aboutClass, aboutProperty } from "./Terms.rules.ts"
import { DisplayName } from "./Text.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * Which agent acts for the signed-in person, and the most it may do
 *
 * **Details**
 *
 * An agent's permissions are limited by both the signed-in person's role and the run's `maxRole`. A run stores no id, so its ontology marks describe the agent's name and role cap without producing a separate run record.
 *
 * @see {@link AgentRun.Encoded} for the `agent` and `maxRole` fields
 * @category models
 */
export class AgentRun extends S.Opaque<AgentRun, { readonly brand: unique symbol }>()(
  S.Struct({
    agent: DisplayName.pipe(
      S.annotateKey({
        description: 'The agent\'s name as people read it in the activity list, for example "Assistant".',
        ...aboutProperty("inv:agentName")
      })
    ),
    maxRole: Role.pipe(
      S.annotateKey({
        description: "The most this agent may do, whatever the role of the person it acts for.",
        ...aboutProperty("inv:maxRole")
      })
    )
  }).pipe(
    $I.annotate("AgentRun", {
      description: "Which agent acts for the signed-in person, and the most it may do",
      ...aboutClass("inv:AgentRun")
    })
  )
) {
  /** True when the run's `maxRole` reaches `minimum`; the person's own role is checked separately. */
  static readonly allows: {
    /**
     * Data-first. Compare the run's role cap with the minimum.
     *
     * **Example** (Refuse access above the current role)
     *
     * ```ts
     * import { AgentRun } from "@inventory/kernel/AgentRun"
     *
     * AgentRun.allows({ maxRole: "viewer" }, "editor")
     * // => false
     * ```
     */
    (run: Pick<AgentRun, "maxRole">, minimum: Role): boolean
    /**
     * Data-last. Reuse the same minimum for several role checks.
     *
     * **Example** (Reuse the minimum required to edit)
     *
     * ```ts
     * import { AgentRun } from "@inventory/kernel/AgentRun"
     *
     * const canEdit = AgentRun.allows("editor")
     *
     * canEdit({ maxRole: "admin" })
     * // => true
     * canEdit({ maxRole: "viewer" })
     * // => false
     * ```
     */
    (minimum: Role): (run: Pick<AgentRun, "maxRole">) => boolean
  } = dual(2, (run: Pick<AgentRun, "maxRole">, minimum: Role): boolean => hasRole(run.maxRole, minimum))

  /** The agent's name and role cap carried by both spans and logs. */
  static readonly annotations = (run: AgentRun) => ({
    "agent.name": run.agent,
    "agent.max_role": run.maxRole
  })

  static readonly decodeEffect = S.decodeEffect(this)
}

export declare namespace AgentRun {
  /**
   * An agent's display name and role cap before decoding.
   *
   * @see {@link AgentRun} for the schema that checks the `agent` and `maxRole` fields
   * @category models
   */
  export interface Encoded {
    readonly agent: DisplayName.Encoded
    readonly maxRole: Role.Encoded
  }
}
