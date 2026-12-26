/**
 * Who is signed in, as the page works with it through the registry: the app's two initial values for the member's
 * sources, asking who is signed in again, waiting until it is known, and the writes and model calls sent as the member
 * who pressed them. The one thing not to break: a write or a call made for one member is never sent for another; after
 * the person's own switch of organization it fails with `NotSentElsewhere`, and an answer that is somebody else leaves
 * the page (`answeredFor`).
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Stream from "effect/Stream"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { NotSignedIn } from "@inventory/kernel/AccessError"
import type { Member, MemberKey } from "@inventory/kernel/Member"
import { sameMemberKey } from "@inventory/kernel/Member"

import {
  beforeOwnSwitch,
  memberKey,
  memberSource,
  whoIsSignedInAsked,
  whoIsSignedInAskedSource
} from "./Member.atoms.ts"
import { $I } from "./internal/identity.ts"

/**
 * The atom's initial value, for `RegistryProvider`'s `initialValues`: the member is read from `from`.
 *
 * @category constructors
 */
export const provideMember = (from: Atom.Atom<O.Option<Member>>): readonly [Atom.Atom<unknown>, unknown] =>
  Atom.initialValue(memberSource, from)

/**
 * Asks who is signed in again, as the member's source asks it (the app's asks the session): a write the server refused
 * because nobody is signed in means the page's idea of who is signed in is out of date. Until the answer comes,
 * `whoIsSignedInAsked` is true and the page stays as it is. The same member: it goes on. Anybody else, or nobody: the
 * page is left for a fresh one.
 *
 * @category programs
 */
export const askWhoIsSignedIn = (registry: AtomRegistry.AtomRegistry): void =>
  registry.refresh(registry.get(memberSource))

/**
 * What a model's refusal for want of a member does to the page (web-06): a model call or a pushed read refused
 * `NotSignedIn` is a typed error in the answer, never a 401 the HTTP client can see, so whatever reads it hands it here.
 * It asks who is signed in, once (not when it is already being asked), and the refusal stays the read's failure;
 * `answeredFor` leaves the page when the answer is somebody else or nobody. Anything else asks nothing: a lost
 * connection is not a refusal.
 *
 * @category programs
 */
export const refusedForWantOfAMember = <E>(error: E): Effect.Effect<void> =>
  NotSignedIn.is(error)
    ? AtomRegistry.AtomRegistry.pipe(
        Effect.serviceOption,
        Effect.flatMap(
          O.match({
            onNone: () => Effect.void,
            onSome: (registry) => Effect.sync(() => askedOnce(registry))
          })
        )
      )
    : Effect.void

/** Who is signed in, asked again unless it is being asked already. */
const askedOnce = (registry: AtomRegistry.AtomRegistry): void => {
  if (!registry.get(whoIsSignedInAsked)) askWhoIsSignedIn(registry)
}

/**
 * The atom's initial value, for `RegistryProvider`'s `initialValues`: whether it is being asked is read from `from`.
 *
 * @category constructors
 */
export const provideWhoIsSignedInAsked = (from: Atom.Atom<boolean>): readonly [Atom.Atom<unknown>, unknown] =>
  Atom.initialValue(whoIsSignedInAskedSource, from)

/**
 * Done once the atom's value is ready. It is checked when the Effect runs, so a value that is ready already lets a
 * write start in the same turn.
 *
 * @category programs
 */
export const waitUntil = <A>({
  registry,
  atom,
  ready
}: {
  readonly registry: AtomRegistry.AtomRegistry
  readonly atom: Atom.Atom<A>
  readonly ready: (value: A) => boolean
}): Effect.Effect<void> =>
  Effect.suspend(() =>
    ready(registry.get(atom))
      ? Effect.void
      : AtomRegistry.toStream(registry, atom).pipe(Stream.filter(ready), Stream.runHead, Effect.asVoid)
  )

/**
 * Done once who is signed in is known: at once, or when the session that is being asked (again) has answered.
 *
 * @category programs
 */
export const onceSignedInKnown = (registry: AtomRegistry.AtomRegistry): Effect.Effect<void> =>
  waitUntil({ registry, atom: whoIsSignedInAsked, ready: (asked) => !asked })

/**
 * A write withheld after the page changed organization
 *
 * **Details**
 *
 * If the person switches organization before a write is sent, the write atom returns this typed refusal.
 * The screen can explain how to retry in the intended organization.
 * decision: 2026-11-29-not-sent-elsewhere-is-a-refusal
 *
 * @see {@link NotSentElsewhere.Encoded} for the refusal on the wire.
 * @category errors
 */
export class NotSentElsewhere extends S.TaggedError<NotSentElsewhere, { readonly brand: unique symbol }>(
  $I.id("NotSentElsewhere")
)(
  "NotSentElsewhere",
  {
    reason: S.String.pipe(
      S.annotateKey({ description: "Why the write was not sent and where it can be tried again" }),
      S.withConstructorDefault(
        Effect.succeed(
          "You opened another organization before it was saved, so nothing was changed. Switch back to do it there."
        )
      )
    )
  },
  { description: "A write withheld after the page changed organization" }
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
  static readonly is = S.is(this)
}
export declare namespace NotSentElsewhere {
  /**
   * `NotSentElsewhere` on the wire.
   *
   * @see {@link NotSentElsewhere} for the decoded refusal.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "NotSentElsewhere"
    readonly reason: string
  }
}

/**
 * The write not sent, as the person reads it (`sayError` says its `reason`, under "That did not work"): what happened,
 * that nothing changed, and where to do it.
 *
 * @category constructors
 */
export const notSentElsewhere = (): NotSentElsewhere => NotSentElsewhere.make({})

/**
 * A write as the member who pressed it, or not at all: held while who is signed in is being asked (again), and sent
 * once the answer is that member. An answer that is somebody else leaves the page, and the write is never sent; after
 * the person's own switch of organization it fails with `NotSentElsewhere`, since it was made for the organization
 * they left, and so does a write the server refused for want of a member once the page is another member's (the HTTP
 * client hands that refusal on after who is signed in is known: `ofThisPage`). Only a request made from an atom knows
 * its registry; any other goes as it is (the review's draft and the upload hold their own).
 *
 * @category combinators
 */
export const asPressed = <A, E, R>(send: Effect.Effect<A, E, R>): Effect.Effect<A, E | NotSentElsewhere, R> =>
  AtomRegistry.AtomRegistry.pipe(
    Effect.serviceOption,
    Effect.flatMap((registry): Effect.Effect<A, E | NotSentElsewhere, R> =>
      O.match(registry, {
        onNone: () => send,
        onSome: (registry) => {
          const pressedAs = registry.get(memberKey)
          const stillPressedAs = () => sameMemberKey(registry.get(memberKey), pressedAs)
          const sent = Effect.andThen(onceSignedInKnown(registry), (): Effect.Effect<A, E | NotSentElsewhere, R> =>
            stillPressedAs() ? send : Effect.fail(notSentElsewhere())
          )
          return Effect.mapError(sent, (refused): E | NotSentElsewhere =>
            NotSignedIn.is(refused) && !stillPressedAs() ? notSentElsewhere() : refused
          )
        }
      })
    )
  )

/**
 * Done once the page is the given member's again: a read held for them waits here, and no longer than that.
 *
 * @category programs
 */
export const onceBackAs = ({
  key,
  registry
}: {
  readonly registry: AtomRegistry.AtomRegistry
  readonly key: MemberKey
}): Effect.Effect<void> => waitUntil({ registry, atom: memberKey, ready: O.contains(key) })

/**
 * A model call as the page's member sends it, `elsewhere` being what it does when the person switched organization
 * meanwhile. A model refuses for want of a member with a typed error in its answer, never a 401, and its client's
 * middleware sees only the sending of a call, never its answer (in `onEffectRequest`, `next` is the send to the protocol, and the answer resumes the call on its own), so it is taken
 * here, where the answer is read, as `ofThisPage` takes a 401: who is signed in is asked, once, and a call sent for
 * a member waits for the answer. Still that member: it is sent once more, and refused again as it is. Somebody else
 * or nobody: `answeredFor` leaves the page and the call never ends. Sent for nobody: its refusal is the caller's.
 */
const asPageMember =
  <EE>(
    elsewhere: (input: {
      readonly registry: AtomRegistry.AtomRegistry
      readonly key: MemberKey
    }) => Effect.Effect<void, EE>
  ) =>
  <A, E, R>(call: Effect.Effect<A, E, R>): Effect.Effect<A, E | EE, R> =>
    AtomRegistry.AtomRegistry.pipe(
      Effect.serviceOption,
      Effect.flatMap(
        O.match({
          onNone: () => call,
          onSome: (registry) => {
            const sentFor = registry.get(memberKey)
            return Effect.catchIf(call, NotSignedIn.is, (refused) => {
              askedOnce(registry)
              return O.match(sentFor, {
                onNone: () => Effect.fail(refused),
                // After what is running now: an ask made while the registry is between two states is taken up first.
                onSome: (key) =>
                  Effect.yieldNow.pipe(
                    Effect.andThen(onceSignedInKnown(registry)),
                    Effect.andThen(() =>
                      O.contains(registry.get(memberKey), key)
                        ? call
                        : Effect.andThen(elsewhere({ registry, key }), call)
                    )
                  )
              })
            })
          }
        })
      )
    )

/**
 * A model read as the page's member asks it (web-03): refused for want of a member, it is asked again as `asPageMember`
 * says; after the person's own switch of organization it waits until the page is theirs again, and is asked then.
 *
 * @category combinators
 */
export const readAsPageMember = asPageMember(onceBackAs)

/**
 * A model command as the page's member sends it (web-03): refused for want of a member, it is sent again as
 * `asPageMember` says; after the person's own switch of organization it is not sent, and says so (`notSentElsewhere`).
 *
 * @category combinators
 */
export const sentAsPageMember = asPageMember(() => Effect.fail(notSentElsewhere()))

/**
 * Ends everything `beforeOwnSwitch` holds, all at once; done when each is.
 *
 * @category programs
 */
export const settledBeforeOwnSwitch = (registry: AtomRegistry.AtomRegistry): Effect.Effect<void> =>
  Effect.forEach(registry.get(beforeOwnSwitch), (work) => work, { concurrency: "unbounded", discard: true })
