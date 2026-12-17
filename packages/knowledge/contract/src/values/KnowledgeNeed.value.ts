/**
 * What a knowledge route needs of its caller, and the one scope that grants it to an agent. A ruling has no scope, so
 * an agent's token never reaches one.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { Role } from "@inventory/kernel/Role"

import { $I } from "../internal/identity.ts"
import { KnowledgeScope } from "./KnowledgeScope.value.ts"

/**
 * What a knowledge route needs of its caller.
 *
 * **Details**
 *
 * To propose, to read, or to rule (accept, reject or withdraw).
 *
 * @see {@link KnowledgeNeed.Encoded} for the three needs.
 * @category models
 */
export const KnowledgeNeed = LiteralKit(["Propose", "Read", "Rule"]).pipe(
  $I.annotate("KnowledgeNeed", { description: "What a knowledge route needs of its caller." })
)
export type KnowledgeNeed = typeof KnowledgeNeed.Type
export declare namespace KnowledgeNeed {
  /**
   * The encoded form of KnowledgeNeed.
   *
   * @see {@link KnowledgeNeed} for the routes each need guards.
   * @category models
   */
  export type Encoded = "Propose" | "Read" | "Rule"
}

/**
 * The scope an agent's token must carry for `need`, or none when no token may meet it.
 *
 * **When to use**
 *
 * Before verifying an agent's bearer token for a knowledge route: the token is verified for this scope alone.
 *
 * **Details**
 *
 * `Propose` takes `knowledge:propose` and `Read` takes `knowledge:read`. `Rule` takes none: a ruling is a person's,
 * signed with a passkey, so every bearer token is refused it, whatever scopes it carries.
 *
 * **Example** (No scope reaches a ruling)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { scopeFor } from "@inventory/knowledge-contract/values/KnowledgeNeed.value"
 *
 * O.isNone(scopeFor("Rule")) // => true
 * scopeFor("Propose") // => O.some("knowledge:propose")
 * ```
 *
 * @category getters
 */
export const scopeFor = (need: KnowledgeNeed): O.Option<KnowledgeScope> =>
  KnowledgeNeed.match(need, {
    Propose: () => O.some(KnowledgeScope.Enum["knowledge:propose"]),
    Read: () => O.some(KnowledgeScope.Enum["knowledge:read"]),
    Rule: () => O.none()
  })

/**
 * The most an agent acting for `need` may do, whatever its member's role.
 *
 * **Details**
 *
 * A proposing agent is capped at `editor`, the least role that may propose; a reading agent at `viewer`. A ruling
 * has no agent, so its cap is `viewer`, below every role that rules.
 *
 * **Example** (A reading agent is capped at viewer)
 *
 * ```ts
 * import { agentCapFor } from "@inventory/knowledge-contract/values/KnowledgeNeed.value"
 *
 * agentCapFor("Read") // => "viewer"
 * ```
 *
 * @category getters
 */
export const agentCapFor = (need: KnowledgeNeed): Role =>
  KnowledgeNeed.match(need, {
    Propose: (): Role => Role.Enum.editor,
    Read: (): Role => Role.Enum.viewer,
    Rule: (): Role => Role.Enum.viewer
  })
