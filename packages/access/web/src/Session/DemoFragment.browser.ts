/**
 * Reads an emailed demo link at browser startup.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as Str from "effect/String"

import { DemoEntry } from "@inventory/access-contract/Session/values/DemoEntry.value"
import { DemoTicket, demoPaths } from "@inventory/access-contract/Session/values/DemoTicket.value"

/**
 * Removes the demo fragment identified by {@link demoPaths} from the current history entry, even when the link was
 * cut short. The outer option distinguishes an ordinary visit from a demo link with missing or invalid proof.
 * {@link DemoTicket} validates the proof before a {@link DemoEntry} is returned.
 *
 * @category programs
 */
export const captureDemoFragment = (browser: Pick<Window, "location" | "history">): O.Option<O.Option<DemoEntry>> => {
  const { location, history } = browser
  const fragment = O.filter(O.fromNullishOr(location.hash), Str.startsWith(demoPaths.fragment))
  if (O.isNone(fragment)) return O.none()
  const entry = DemoTicket.decodeOption(Str.slice(demoPaths.fragment.length)(fragment.value)).pipe(
    O.map((ticket) => DemoEntry.make({ ticket }))
  )
  history.replaceState(history.state, "", location.pathname + location.search)
  return O.some(entry)
}
