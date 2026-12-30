/**
 * What the signed-in page says a prepared browser keeps, and the explicit press that starts the preparation.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Atom from "effect/reactivity/Atom"

import { sessionView } from "@inventory/access-web/Session/Session.atoms"
import { request } from "@inventory/client/Http.browser"
import type { MemberKey } from "@inventory/kernel/Member"

import { prepare } from "./Enrollment.browser.ts"

/**
 * Never start preparation as a side effect of reading the session.
 *
 * @category programs
 */
export const prepareBrowser = Atom.fn((member: MemberKey, get) => prepare({ member, view: get(sessionView) }))

const offered = (path: string) =>
  request(path, { method: "GET", redirect: "error" }).pipe(
    Effect.filterOrFail(
      ({ status }) => status === 204 || status === 404,
      () => "unanswered" as const
    ),
    Effect.map(({ status }) => status === 204)
  )

/**
 * Whether a browser prepared here also keeps the organization's stored items, and whether its draft will be shared. A
 * failure means the site did not say, and must never be shown as a no.
 *
 * @category getters
 */
export const browserKeeps = Atom.make(
  Effect.all(
    { inventory: offered("/api/inventory-comparison/available"), sharing: offered("/api/draft-sharing/available") },
    { concurrency: "unbounded" }
  )
)
