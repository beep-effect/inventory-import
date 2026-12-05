/**
 * Who is signed in, as plain answers: one member as the key a read and a page are kept under, and how a page takes
 * its session's answer. The one thing not to break: a page goes on only with the member it had, nobody yet, or the
 * organization the person chose; any other answer leaves it (`answeredFor`).
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import type { MemberKey } from "@inventory/kernel/Member"
import { Member, sameMemberKey } from "@inventory/kernel/Member"

/**
 * One member as their key (`Member.key`), none for nobody: what a read and a page are kept under.
 *
 * @category getters
 */
export const keyOfMember = (who: O.Option<Member>): O.Option<MemberKey> => O.map(who, Member.key)

/**
 * The member a page has by its session's answers: the last one's, also while the session is asked again and when it
 * could not be read. None before the first answer, and where the answer is no member.
 *
 * @category getters
 */
export const memberOfAnswer = <Answer, Failed>(input: {
  readonly session: AsyncResult.AsyncResult<Answer, Failed>
  readonly memberOf: (answer: Answer) => O.Option<Member>
}): O.Option<Member> => input.session.pipe(AsyncResult.value, O.flatMap(input.memberOf))

/**
 * True while a session has no answer that stands: being asked (again), or asked and not read.
 *
 * @category predicates
 */
export const askedOfAnswer = (session: AsyncResult.AsyncResult<unknown, unknown>): boolean =>
  session.waiting || AsyncResult.isFailure(session)

/**
 * A session's answer, as the page takes it. The member the page has (`before`) is still who is signed in, or the page
 * had nobody yet, or the person chose the organization it names (`chosen`): the answer, and the page goes on. Anybody
 * else, another organization or nobody: `leave` is called (the page says so, and is left with a full page load on a
 * press), and it never hears the answer. Until it has gone it keeps asking, so it shows nothing as, and writes nothing as, whoever is signed in now.
 *
 * @category programs
 */
export const answeredFor = <Answer>(input: {
  readonly answer: Answer
  readonly before: O.Option<Member>
  readonly after: O.Option<Member>
  readonly chosen: boolean
  readonly leave: () => void
}): Effect.Effect<Answer> =>
  O.isNone(input.before) || input.chosen || input.before.pipe(keyOfMember, sameMemberKey(keyOfMember(input.after)))
    ? Effect.succeed(input.answer)
    : Effect.sync(input.leave).pipe(Effect.andThen(Effect.never))
