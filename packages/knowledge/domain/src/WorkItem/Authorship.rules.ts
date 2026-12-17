/**
 * How a cited source relates to the session that proposes it, read by the server from the source's own author: never
 * a label the proposer sent.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"

import { Authorship } from "@inventory/knowledge-contract/values/Authorship.value"

import type { SessionLabel } from "./values/SessionLabel.value.ts"

/**
 * The label of one cited source: `AuthorUnknown` when its reader names no author, `SelfSourced` when the author is the
 * proposing session, and `Independent` otherwise.
 *
 * **When to use**
 *
 * In the `Propose` route, once a pointer has been opened, to label the source the proposal carries.
 *
 * **Details**
 *
 * The author is compared with the proposer's session identifier. A proposer with no session (a person, or an agent
 * that reported none) has no session to match, so a source with a named author is `Independent`. Git names one
 * author for every session, so a reader returns no author for a commit until the agent record can name the session
 * that wrote it.
 *
 * **Example** (A source the proposing session wrote)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { authorshipOf } from "@inventory/knowledge-domain/WorkItem/Authorship.rules"
 * import { SessionLabel } from "@inventory/knowledge-domain/WorkItem/values/SessionLabel.value"
 *
 * const session = O.some(SessionLabel.make({ harness: "claude-code", session: "s-1" }))
 * authorshipOf({ author: O.some("s-1"), session }) // => "SelfSourced"
 * authorshipOf({ author: O.none(), session }) // => "AuthorUnknown"
 * ```
 *
 * @category getters
 */
export const authorshipOf = (source: {
  readonly author: O.Option<string>
  readonly session: O.Option<SessionLabel>
}): Authorship =>
  O.match(source.author, {
    onNone: () => Authorship.Enum.AuthorUnknown,
    onSome: (author) =>
      O.exists(source.session, (label) => label.session === author)
        ? Authorship.Enum.SelfSourced
        : Authorship.Enum.Independent
  })
