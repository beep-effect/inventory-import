/**
 * One watched key of a model, as an atom per member: a watched key is one member's, opened on a client made for the
 * page's member alone (`LiveReads`, `Model.runtime.ts`) and closed the moment the page's member changes, so no socket
 * stays open for an account the page left and the new member starts from nothing instead of seeing the last one's
 * state. Its pushed changes reach the screen with nothing asked again.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Duration from "effect/Duration"
import { dual } from "effect/Function"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableHashSet from "effect/MutableHashSet"
import * as O from "effect/Option"
import type * as Stream from "effect/Stream"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"

import type { Member, MemberKey } from "@inventory/kernel/Member"

import { apiRuntime, makeHolds } from "./Api.runtime.ts"
import { askedAgainWhenBack } from "./Connection.atoms.ts"
import { member as memberAtom, memberKey } from "./Member.atoms.ts"
import { liveReadMayPass } from "./Model.rules.ts"

/**
 * A watched key's state as the screen reads it: the view's snapshots as they are pushed.
 *
 * @category models
 */
export type Watched<A, E> = Atom.Atom<AsyncResult.AsyncResult<A, E | Cause.NoSuchElementError>>

/**
 * One key's watch, per member: each member's is an atom over the stream, made on first use and held with an ordinary
 * reference; what a screen reads follows the member who is signed in now and the pushes of that member's stream. A
 * member's atom is let go by the registry as soon as nothing reads or holds it (no idle time of its own), which closes
 * its stream: the screen stops reading it when the member changes, and its hold ends then too (`makeHolds`). A
 * member's atom is forgotten whenever nothing holds it any more, so a later look opens a new one for the member as
 * the page knows them then. `forgetReads` forgets every member's, and a screen that still shows this key lets go of
 * the watch it followed, which closes it, and opens none: it shows nothing (waiting) until the page's member changes
 * or the key is refreshed, so no watch is opened again for the person the page is leaving. `open` is also given `last`:
 * the last value this member's read delivered to the page that opens it, none when it starts from nothing, so a read
 * opened again can go on from there. It is forgotten with the member's atom.
 *
 * @category constructors
 */
export const watchOne = <A, E, R>(
  open: (who: O.Option<Member>, last: () => O.Option<A>) => Stream.Stream<A, E, R | AtomRegistry.AtomRegistry>
): Watched<A, E> => {
  // Each member's watch, and what opens it again after a failure that may pass, made with it.
  const perMember = MutableHashMap.empty<
    O.Option<MemberKey>,
    { readonly read: Watched<A, E>; readonly back: Atom.Atom<boolean> }
  >()
  // How each screen that shows this key now is told that `forgetReads` let go of its watch.
  const showing = MutableHashSet.empty<() => void>()
  // In each registry, whether `forgetReads` let go of the watch a screen showed: until the member changes or the key
  // is refreshed (which reads it again as false), the screen opens no watch.
  const forgotten = Atom.make(false)
  const holds = makeHolds({
    forget: () => {
      MutableHashMap.clear(perMember)
      const told = A.fromIterable(showing)
      MutableHashSet.clear(showing)
      for (const forgetShown of told) forgetShown()
    },
    leave: (member) => MutableHashMap.remove(perMember, member),
    members: () => perMember.pipe(MutableHashMap.keys, A.fromIterable)
  })
  const forMember: {
    (
      who: O.Option<Member>
    ): (member: O.Option<MemberKey>) => { readonly read: Watched<A, E>; readonly back: Atom.Atom<boolean> }
    (
      member: O.Option<MemberKey>,
      who: O.Option<Member>
    ): { readonly read: Watched<A, E>; readonly back: Atom.Atom<boolean> }
  } = dual(
    2,
    (
      member: O.Option<MemberKey>,
      who: O.Option<Member>
    ): { readonly read: Watched<A, E>; readonly back: Atom.Atom<boolean> } =>
      perMember.pipe(
        MutableHashMap.get(member),
        O.match({
          onSome: (made) => made,
          onNone: () => {
            const read: Watched<A, E> = apiRuntime
              .atom((get) =>
                open(who, () =>
                  O.flatMap(get.self<AsyncResult.AsyncResult<A, E | Cause.NoSuchElementError>>(), AsyncResult.value)
                )
              )
              .pipe(Atom.setIdleTTL(Duration.zero))
            const back = askedAgainWhenBack({
              read,
              askAgain: (registry) => registry.refresh(read),
              mayPass: liveReadMayPass
            })
            const made = { read, back }
            MutableHashMap.set(perMember, member, made)
            return made
          }
        })
      )
  )
  // The member it last read for, so a refresh of this atom reaches the watch it shows.
  let shown = { member: O.none<MemberKey>(), who: O.none<Member>() }
  return Atom.readable(
    (get) => {
      if (get(forgotten)) {
        // Let go by `forgetReads`: nothing is opened, not even for the same member, until the page's member changes or the key is refreshed.
        get.subscribe(memberKey, () => get.set(forgotten, false))
        return AsyncResult.initial()
      }
      const member = get(memberKey)
      const who = get.once(memberAtom)
      shown = { member, who }
      const { read, back } = forMember(member, who)
      // When this is let go (the screen left, or the member changed), it is kept for the same member and let go for
      // another, unless `forgetReads` or a change of member let it go meanwhile: then nothing is.
      get.addFinalizer(() => {
        if (
          !perMember.pipe(
            MutableHashMap.get(member),
            O.exists((now) => now.read === read)
          )
        )
          return
        if (get.registry.getNodes().has(read)) holds.left(get.registry, member, read)
        else MutableHashMap.remove(perMember, member)
      })
      get.subscribe(read, (value) => get.setSelf(value))
      // Opened again by itself after a failure that may pass, while this is shown.
      get.mount(back)
      const forgetShown = () => get.set(forgotten, true)
      MutableHashSet.add(showing, forgetShown)
      get.addFinalizer(() => MutableHashSet.remove(showing, forgetShown))
      // Looked at again: the hold an earlier leave took ends, now that the screen keeps it mounted.
      holds.looked(member)
      return get.once(read)
    },
    (refresh) => {
      // The watch it shows, if it has one: none after `forgetReads`, and a refresh then opens one for the member.
      const read = MutableHashMap.get(perMember, shown.member)
      refresh(forgotten)
      O.map(read, (made) => refresh(made.read))
    }
  )
}
