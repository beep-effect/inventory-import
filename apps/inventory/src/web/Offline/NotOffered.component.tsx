/**
 * What the Prepare page says where this member is not offered to import without a connection.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"
import * as O from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import type { MemberKey } from "@inventory/kernel/Member"

import { keepsWorkOf, renewBrowser } from "./Prepare.atoms.ts"
import { PrepareAction } from "./PrepareAction.component.tsx"

interface NotOfferedProps {
  readonly member: MemberKey
}

/**
 * The way back to work this browser still keeps, or the way to the online import.
 *
 * @category constructors
 */
export function NotOffered({ member }: NotOfferedProps) {
  const kept = AsyncResult.value(useAtomValue(keepsWorkOf(member)))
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
        You cannot prepare a new file: importing without a connection is turned off here, or needs edit access. This
        browser still keeps the work you prepared earlier. You can open it, send it or remove it.
      </p>
      <a href="/offline-import/" className="font-medium underline underline-offset-4">
        Open offline import
      </a>
      <p>If it says that a newer version of the app saved this work, get that version here first.</p>
      <PrepareAction member={member} label="Get the newest version" request={renewBrowser} />
    </>
  )
}
