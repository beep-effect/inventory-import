/**
 * What this tab says of the person's unsaved decisions, as atoms: the notices kept for each tab, the ones this tab
 * shows to the member signed in, and the person's dismissal of one. What leaves a notice is `Notices.runtime.ts`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Atom from "effect/reactivity/Atom"

import { perKey } from "@beep/browser/PerKey"

import { member } from "@inventory/client/Member.atoms"
import { thisTab } from "@inventory/client/Tab.atoms"
import { kept } from "@inventory/review/Kept/Kept.atoms"

import { MemberRef } from "../Draft/values/MemberRef.value.ts"
import { keyOf, listOf, sameNotice } from "./Notices.rules.ts"
import type { Notice } from "./values/Notice.value.ts"
import { NoticesKept } from "./values/NoticesKept.value.ts"

/**
 * One tab's notices, kept in this browser under their key (`keyOf`).
 *
 * @category constructors
 */
export const noticesOf = perKey((key: string) =>
  kept({ key, schema: NoticesKept, defaultValue: (): NoticesKept => O.none() })
)

/** Where this tab's notices for the member signed in are kept; none while nobody is, or before its id is its own. */
const noticesHere = Atom.readable((get): O.Option<string> =>
  O.map(O.all({ of: get(member), tab: get(thisTab) }), ({ of, tab }) => keyOf(MemberRef.of(of), tab))
)

/**
 * What this tab says to the member signed in, until they dismiss it.
 *
 * @category constants
 */
export const notices = Atom.readable((get): ReadonlyArray<Notice> =>
  O.match(get(noticesHere), { onNone: (): ReadonlyArray<Notice> => [], onSome: (key) => listOf(get(noticesOf(key))) })
)

/**
 * The person dismissed one: it goes.
 *
 * @category constants
 */
export const dismissNotice = Atom.writable(
  (): void => undefined,
  (ctx, notice: Notice) => {
    O.map(ctx.get(noticesHere), (key) => {
      const left = ctx.get(noticesOf(key)).pipe(
        listOf,
        A.filter((one) => !sameNotice(one, notice))
      )
      ctx.set(noticesOf(key), A.isReadonlyArrayNonEmpty(left) ? O.some(left) : O.none())
    })
  }
)
