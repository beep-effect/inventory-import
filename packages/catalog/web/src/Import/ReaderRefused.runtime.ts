/**
 * What a live read of an import does when the model refuses its reader: the page asks who is signed in. The rule this
 * file protects: a person removed from the organization receives nothing more on an open page and is asked about at
 * the import's next change (decision 22), while a read that only lost its connection asks nothing and leaves nobody.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Stream from "effect/Stream"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { ImportNotFound, NotPermitted } from "@inventory/catalog-domain/Import/Import.rejection"
import { whoIsSignedInAsked } from "@inventory/client/Member.atoms"
import { askWhoIsSignedIn } from "@inventory/client/Member.runtime"

/**
 * Whether a live read ended because the model refused whoever reads it: the import's view answers `ImportNotFound`,
 * its acts and its history `NotPermitted`, to a member of another organization and to a member removed since their
 * session was read alike. A lost or closed connection is neither: the read is opened again, and nobody is asked.
 *
 * @category predicates
 */
export const readerRefused = (error: unknown): boolean => ImportNotFound.is(error) || NotPermitted.is(error)

/**
 * Who is signed in, asked again on the page the refused read or act is shown on, unless it is being asked already.
 *
 * @category programs
 */
export const askedOnce: Effect.Effect<void> = AtomRegistry.AtomRegistry.pipe(
  Effect.serviceOption,
  Effect.flatMap(
    O.match({
      onNone: () => Effect.void,
      onSome: (registry) =>
        Effect.sync(() => {
          if (!registry.get(whoIsSignedInAsked)) askWhoIsSignedIn(registry)
        })
    })
  )
)

/**
 * A live read of an import that asks who is signed in when the model refuses its reader, once per refusal.
 *
 * **Details**
 *
 * The refusal stays the read's failure, so the read ends and shows nothing pushed after it. The answer decides the
 * page: somebody else or nobody leaves it for a fresh one, and the same member goes on with the read closed. A read
 * opened again and refused again asks again.
 *
 * **Gotchas**
 *
 * The model words a removed member's refusal as it words an import that is not there, so an import nobody staged
 * asks too; the same member is answered and the page stays.
 *
 * @category combinators
 */
export const askedWhenRefused = <A, E, R>(self: Stream.Stream<A, E, R>): Stream.Stream<A, E, R> =>
  Stream.tapError(self, (error) => (readerRefused(error) ? askedOnce : Effect.void))
