/**
 * What the signed-in page says a prepared browser keeps, and the explicit press that starts the preparation.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Atom from "effect/reactivity/Atom"

import { perKey } from "@beep/browser/PerKey"

import { session, sessionView } from "@inventory/access-web/Session/Session.atoms"
import { request } from "@inventory/client/Http.browser"
import type { MemberKey } from "@inventory/kernel/Member"

import { prepare, renew } from "./Enrollment.browser.ts"
import { readIndex } from "./Index.browser.ts"

/**
 * Never start preparation as a side effect of reading the session.
 *
 * @category programs
 */
export const prepareBrowser = Atom.fn((member: MemberKey, get) => prepare({ member, view: get(sessionView) }))

/**
 * Gives this browser the newest offline page where the site prepares no more browsers.
 *
 * **Details**
 *
 * After a failure the server is asked who is signed in, so that a page whose session has ended says so.
 *
 * **Gotchas**
 *
 * Other tabs are not told, as they are after a sign-in. That would mark the session as another one, and the saved work
 * would stay shut on this device until the next online check.
 *
 * @category programs
 */
export const renewBrowser = Atom.fn((member: MemberKey, get) =>
  renew(member).pipe(Effect.onError(() => Effect.sync(() => get.refresh(session))))
)

/**
 * Whether this browser was prepared for the member. It may keep work or none, which only the offline page can tell. One
 * whose record cannot be read may have been prepared.
 *
 * @category getters
 */
export const wasPreparedOf = perKey((member: MemberKey) =>
  Atom.make(
    readIndex.pipe(
      Effect.map((index) => A.some(index.entries, (entry) => entry.member === member && !entry.clearing)),
      Effect.orElseSucceed(() => true)
    )
  )
)

const offered = (path: string) =>
  request(path, { method: "GET", redirect: "error" }).pipe(
    Effect.filterOrFail(
      ({ status }) => status === 204 || status === 404,
      () => "unanswered" as const
    ),
    Effect.map(({ status }) => status === 204)
  )

/**
 * Whether a browser prepared here also keeps the organization's stored items. A failure means the site did not say, and
 * must never be shown as a no.
 *
 * @category getters
 */
export const browserKeeps = Atom.make(
  offered("/api/inventory-comparison/available").pipe(Effect.map((inventory) => ({ inventory })))
)
