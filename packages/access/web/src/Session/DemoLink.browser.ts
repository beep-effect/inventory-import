/**
 * Translate private demo sign-in refusals into the {@link DemoSignIn} outcomes the page shows.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { makeDemoBrowser } from "@beep/better-auth/Client"
import type { BetterAuthRefused } from "@beep/better-auth/ClientSchema"

import { DemoEntry } from "@inventory/access-contract/Session/values/DemoEntry.value"
import { DemoMailbox } from "@inventory/access-contract/Session/values/DemoMailbox.value"
import { AccountOnlySession, DemoSession } from "@inventory/access-contract/Session/values/DemoSession.value"
import { demoPaths } from "@inventory/access-contract/Session/values/DemoTicket.value"
import { request } from "@inventory/client/Http.browser"

import { DemoSignIn } from "./values/DemoSignIn.value.ts"

const demo = makeDemoBrowser<DemoEntry, DemoMailbox, DemoSession | AccountOnlySession>({
  request,
  paths: demoPaths,
  entry: DemoEntry,
  mailbox: DemoMailbox,
  session: S.Union([DemoSession, AccountOnlySession])
})

const refusalOf = (error: BetterAuthRefused | "InvalidLink") => {
  if (error === "InvalidLink") return DemoSignIn.Enum.InvalidLink
  if (O.isNone(error.status)) return DemoSignIn.Enum.Unavailable
  const status = error.status.value
  if (status === 409) return DemoSignIn.Enum.AccountOpen
  if (status === 429) return DemoSignIn.Enum.SlowDown
  if (status >= 400 && status < 500) return DemoSignIn.Enum.InvalidLink
  return DemoSignIn.Enum.Unavailable
}

/**
 * Redeem a {@link DemoEntry} for the workspace's {@link DemoSession} or report a {@link DemoSignIn} refusal.
 *
 * @category programs
 */
export const redeemDemoLink = (entry: DemoEntry) => demo.redeem(entry).pipe(Effect.mapError(refusalOf))

/**
 * Request a sign-in email for a {@link DemoMailbox}. The response says only that the request was accepted.
 * Refusals use {@link DemoSignIn}.
 *
 * @category programs
 */
export const requestDemoLink = (mailbox: DemoMailbox) =>
  demo.request(mailbox).pipe(Effect.mapError(refusalOf), Effect.asVoid)
