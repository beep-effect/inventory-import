/**
 * Who is signed in, for the screens of every web package, as an atom: the app reads the session once (the access
 * screens' session atom) and points `memberSource` at it at the root, so a screen mirrors the server's role rule with
 * `useAtomValue(member)` without knowing how the session is read. The server enforces the rule; this only keeps a
 * refused button off the screen.
 *
 * **Details**
 *
 * The one thing not to break: one page is one member's. While who is signed in is asked again, the page keeps the
 * member it had, and nothing is written until the answer comes; an answer that is somebody else, another organization
 * or nobody is never given to the page at all: the page says so and is left, with a full page load, when the person
 * presses Reload (`answeredFor`, `stalePage` in the access screens), so nothing a person typed, chose or read is there
 * for whoever is next. The one exception is the person's own switch of
 * organization, which keeps their reads (Benjamin, 2026-11-19): what a screen holds beside its reads is then started
 * again (`ofMember`).
 *
 * @packageDocumentation
 */

import type * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Atom from "effect/reactivity/Atom"

import type { Member, MemberKey } from "@inventory/kernel/Member"
import { sameMemberKey } from "@inventory/kernel/Member"

import { keyOfMember } from "./Member.rules.ts"

const nobody: Atom.Atom<O.Option<Member>> = Atom.make(O.none<Member>())

/**
 * Where the member is read from. The app gives it the atom of its session at the root (`provideMember`); until then,
 * and in a test that gives none, nobody is known.
 *
 * @category constants
 */
export const memberSource: Atom.Atom<Atom.Atom<O.Option<Member>>> = Atom.make<Atom.Atom<O.Option<Member>>>(nobody).pipe(
  Atom.keepAlive
)

/**
 * The signed-in member of the active organization; none while that is not known yet. While it is asked again, the
 * member the page has.
 *
 * @category constants
 */
export const member: Atom.Atom<O.Option<Member>> = Atom.readable((get) => get(get(memberSource)))

const neverAsked: Atom.Atom<boolean> = Atom.make(false)

/**
 * Where the page reads whether who is signed in is being asked (again). The app gives it its session's own word at the
 * root (`provideWhoIsSignedInAsked`); until then, and in a test that gives none, it is never being asked.
 *
 * @category constants
 */
export const whoIsSignedInAskedSource: Atom.Atom<Atom.Atom<boolean>> = Atom.make<Atom.Atom<boolean>>(neverAsked).pipe(
  Atom.keepAlive
)

/**
 * True while who is signed in is being asked (again) and is not known: until the answer comes, and after one that
 * could not be read. `member` then says who the page has, which may not be who the session's cookie is now. A write
 * made for one member waits for the answer, and goes only if that member is the one it names.
 *
 * @category constants
 */
export const whoIsSignedInAsked: Atom.Atom<boolean> = Atom.readable((get) => get(get(whoIsSignedInAskedSource)))

/**
 * Who the API is being asked for, as the member's key (`MemberKey`: member and organization), none when nobody is
 * known: a read is kept per key (`@inventory/client/Api.runtime`), so signing in as someone else or switching
 * organization starts every read afresh. It changes only when the key does (`sameMemberKey`), as the text it was did.
 *
 * @category constants
 */
export const memberKey: Atom.Atom<O.Option<MemberKey>> = Atom.map(member, keyOfMember).pipe(
  Atom.withEquality(sameMemberKey)
)

/** A state with whose it is. */
interface Owned<A> {
  readonly of: O.Option<MemberKey>
  readonly value: A
}

/** A member's state, held in an atom made by `as`: `ofMember` and `keptOfMember`. */
const followingMember: {
  <A>(as: (state: Atom.Writable<Owned<A>, A>) => Atom.Writable<Owned<A>, A>): (initial: () => A) => Atom.Writable<A>
  <A>(initial: () => A, as: (state: Atom.Writable<Owned<A>, A>) => Atom.Writable<Owned<A>, A>): Atom.Writable<A>
} = dual(
  2,
  <A>(initial: () => A, as: (state: Atom.Writable<Owned<A>, A>) => Atom.Writable<Owned<A>, A>): Atom.Writable<A> => {
    const held: Atom.Writable<Owned<A>, A> = as(
      Atom.writable(
        (get): Owned<A> => {
          const of = get(memberKey)
          // Built again for the same member (the session was asked again, and answered the same): what it holds stays.
          return get.self<Owned<A>>().pipe(
            O.filter((before) => sameMemberKey(before.of, of)),
            O.match({
              onSome: (before) => before,
              onNone: () => ({ of, value: initial() })
            })
          )
        },
        // Read first: one that is written before anything read it would not follow the member, and outlive them.
        (ctx, next: A) => ctx.setSelf({ of: ctx.get(held).of, value: next })
      )
    )
    return Atom.writable(
      (get) => get(held).value,
      (ctx, next: A) => ctx.set(held, next)
    )
  }
)

/**
 * State a screen holds that belongs to whoever is signed in and is not a read (what is typed, chosen or open): it
 * starts again from `initial` for another member or another organization, and stays for the same one.
 *
 * **When to use**
 *
 * Keep an “Add item” panel open for the current member and initialize it closed for the next member.
 *
 * @category constructors
 */
export const ofMember = <A>(initial: () => A): Atom.Writable<A> => followingMember(initial, (held) => held)

/**
 * The same, held for the page's life and not only while a screen reads it. It is let go the moment the member or the
 * organization changes, read or not (not lazy): nothing of it waits in memory for a screen to look.
 *
 * @category constructors
 */
export const keptOfMember = <A>(initial: () => A): Atom.Writable<A> =>
  followingMember(initial, (held) => held.pipe(Atom.keepAlive, Atom.setLazy(false)))

/**
 * What must end before the person's own switch of organization is sent, while the session is still the one they are
 * leaving: each is work of that organization that can only be finished or cleaned up as its member (an upload's last
 * request, or the rows it already sent). A screen adds its work while it runs and takes it out when it ends.
 *
 * @category constants
 */
export const beforeOwnSwitch: Atom.Writable<ReadonlyArray<Effect.Effect<void>>> = Atom.make<
  ReadonlyArray<Effect.Effect<void>>
>([]).pipe(Atom.keepAlive)
