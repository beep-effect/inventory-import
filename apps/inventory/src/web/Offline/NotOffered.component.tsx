/**
 * What the Prepare page says where this member is not offered to import without a connection.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"
import * as O from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import type { MemberKey } from "@inventory/kernel/Member"

import { renewBrowser, wasPreparedFor } from "./Prepare.atoms.ts"
import { PrepareAction } from "./PrepareAction.component.tsx"

interface NotOfferedProps {
  readonly member: MemberKey
}

/**
 * The way back to what a browser prepared earlier may still keep, or the way to the online import.
 *
 * @category constructors
 */
export function NotOffered({ member }: NotOfferedProps) {
  const kept = AsyncResult.value(useAtomValue(wasPreparedFor(member)))
  if (O.isNone(kept)) return null
  if (!kept.value)
    return (
      <p>
        You cannot prepare this browser: importing without a connection is turned off here, or needs edit access.
        Importing online works as usual. Nothing was stored on this device.
      </p>
    )
  return (
    <>
      <p>
        This browser was prepared earlier and may still keep work. Open offline import to see what is there and what you
        can do with it.
      </p>
      <a href="/offline-import/" className="font-medium underline underline-offset-4">
        Open offline import
      </a>
      <p>If it says that a newer version of the app saved this work, get that version here first.</p>
      <PrepareAction member={member} label="Get the newest version" request={renewBrowser} />
    </>
  )
}
