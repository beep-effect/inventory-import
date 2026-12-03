/**
 * The access screens' session as one module for a test of a fresh page: its atoms, its browser calls and its stored
 * key's name, each file imported after the same `vi.resetModules`, so the atoms and the setup the app gave the session
 * are of one page.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"

/** The session's atoms, browser calls and data, as one module. */
export type SessionFiles = typeof import("@inventory/access-web/Session/Session.atoms") &
  typeof import("@inventory/access-web/Session/Session.browser") &
  typeof import("@inventory/access-web/Session/Session.data")

/** Imports the session's files afresh (after the caller's `vi.resetModules`) and gives them as one module. */
export const importSession: Effect.Effect<SessionFiles> = Effect.all(
  [
    Effect.promise(() => import("@inventory/access-web/Session/Session.atoms")),
    Effect.promise(() => import("@inventory/access-web/Session/Session.browser")),
    Effect.promise(() => import("@inventory/access-web/Session/Session.data"))
  ],
  { concurrency: "unbounded" }
).pipe(Effect.map(([atoms, browser, data]) => ({ ...atoms, ...browser, ...data })))
