import { assertTrue } from "@effect/vitest/utils"
// Who is signed in, as a test's page has it: one session atom that everything derives from, by the app's own rules
// (`@inventory/client/Member.rules`), so a test is never on a page the app cannot be on. Asked again, the member stays
// and nobody is certain until the test answers; the same member goes on; anybody else, another organization or nobody
// leaves the page, which never becomes theirs (`left`); another organization the person chose (`choose`), answered for
// the same account, is the one change a page lives through, and the choice is over with the next answer, as in the app. And what is drawn while there is a member, as the app's sign-in gate draws it.
import * as A from "effect/Array"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import { dual, identity } from "effect/Function"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { memberKey } from "@inventory/client/Member.atoms"
import { answeredFor, askedOfAnswer, keyOfMember, memberOfAnswer } from "@inventory/client/Member.rules"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import type { MemberKey } from "@inventory/kernel/Member"
import { Member, sameMemberKey } from "@inventory/kernel/Member"
import { DisplayName } from "@inventory/kernel/Text"

import { $I } from "../../src/internal/identity.ts"

/** Who is signed in: a member, or nobody. */
type Who = O.Option<Member>

/** The session could not be read. */
class Unread extends S.TaggedError<Unread, { readonly brand: unique symbol }>($I.id("Unread"))(
  "Unread",
  {},
  { description: "The session could not be read" }
) {}

/**
 * A member, by id, in an organization (Prairie unless the test says otherwise), of an account (its id unless the test
 * says otherwise): one account is one person, a member of each of their organizations. The account is the member's
 * name here, as the app tells it by the session's email.
 */
export const memberStart = { organization: "org_prairie" }
export const memberOf = (who: {
  readonly id: string
  readonly organization: string
  readonly account: string
}): Who => {
  const organization = who.organization
  return O.some(
    Member.make({
      id: MemberId.make(who.id),
      name: DisplayName.make(who.account),
      role: "admin",
      organizationId: OrganizationId.make(organization),
      organizationName: DisplayName.make(organization)
    })
  )
}

/**
 * A page's session: `first` is who it is for. Its `signedIn` and `asked` are what `registryFor` takes. Each time it is
 * asked again is counted (`times`) and stays out until `answer` or `fail`.
 *
 * @example const s = sessionStandIn(memberOf({ ...memberStart, id: "mem_dana", account: "mem_dana" }))
 *          const registry = yield* registryFor({ ...registryStart, endpoints, signedIn: s.signedIn, asked: s.asked })
 */
export const sessionStandIn = (first: Who) => {
  const out: Array<Deferred.Deferred<Who, Unread>> = []
  const left = { times: 0 }
  const chosen: MutableRef.MutableRef<{ readonly organization: string | undefined }> = MutableRef.make<{
    readonly organization: string | undefined
  }>({ organization: undefined })
  const session: Atom.Atom<AsyncResult.AsyncResult<Who, Unread>> = Atom.make((get): Effect.Effect<Who, Unread> => {
    const before = get.self<AsyncResult.AsyncResult<Who, Unread>>()
    return O.match(before, {
      onNone: () => Effect.succeed(first),
      onSome: () =>
        Effect.suspend(() => {
          const question = Deferred.makeUnsafe<Who, Unread>()
          out.push(question)
          return Deferred.await(question)
        }).pipe(
          Effect.flatMap((answer) => {
            const had = before.pipe(O.flatMap(AsyncResult.value), O.flatten)
            const to = chosen.current.organization
            // Over with this answer, whatever it is: as the app's own switch is.
            chosen.current = { ...chosen.current, organization: undefined }
            return answeredFor({
              answer,
              before: had,
              after: answer,
              // The organization chosen, for the same account.
              chosen: O.exists(
                answer,
                (one) => one.organizationId === to && O.exists(had, (was) => was.name === one.name)
              ),
              leave: () => {
                left.times += 1
              }
            })
          })
        )
    })
  }).pipe(Atom.keepAlive)
  /** The question that is out: the last one asked. */
  const question = () => {
    const expectedSome1 = A.last(out)
    assertTrue(O.isSome(expectedSome1), "expected A.last(out)")
    return expectedSome1.value
  }
  return {
    signedIn: Atom.readable(
      (get) => memberOfAnswer({ session: get(session), memberOf: identity<Who> }),
      (refresh) => refresh(session)
    ),
    asked: Atom.map(session, askedOfAnswer),
    /** How many times it was asked again. */
    times: () => out.length,
    /** How many times the page was left. */
    left,
    answer: (who: Who) => Deferred.succeed(question(), who),
    /** The question gets no answer (the network). */
    fail: () => Deferred.fail(question(), Unread.make({})),
    /**
     * The person chooses another of their organizations here: the next answer, if it is their own account in it, is
     * their own switch. Any answer ends the choice.
     */
    choose: (organization: string) => {
      chosen.current = { ...chosen.current, organization: organization }
    },
    /**
     * Draws `what` while the page has a member, as the sign-in gate does: let go with nobody, and drawn anew for
     * another organization.
     */
    drawn: dual<
      (
        what: (registry: AtomRegistry.AtomRegistry) => () => void
      ) => (registry: AtomRegistry.AtomRegistry) => () => void,
      (registry: AtomRegistry.AtomRegistry, what: (registry: AtomRegistry.AtomRegistry) => () => void) => () => void
    >(2, (registry: AtomRegistry.AtomRegistry, what: (registry: AtomRegistry.AtomRegistry) => () => void) => {
      const on: MutableRef.MutableRef<{ readonly for: O.Option<MemberKey>; readonly stop: (() => void) | undefined }> =
        MutableRef.make<{ readonly for: O.Option<MemberKey>; readonly stop: (() => void) | undefined }>({
          for: keyOfMember(O.none()),
          stop: undefined
        })
      return registry.subscribe(
        memberKey,
        (now) => {
          if (sameMemberKey(now, on.current.for)) return
          on.current.stop?.()
          on.current = { ...on.current, for: now }
          on.current = { ...on.current, stop: O.match(now, { onNone: () => undefined, onSome: () => what(registry) }) }
        },
        { immediate: true }
      )
    })
  }
}
