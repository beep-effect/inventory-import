/**
 * What the Prepare page says where this member may import without a connection: what stays on the device, and the press.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"
import * as O from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import type { MemberKey } from "@inventory/kernel/Member"

import { Kept, KeptUnknown } from "./Kept.component.tsx"
import { browserKeeps, prepareBrowser } from "./Prepare.atoms.ts"
import { PrepareAction } from "./PrepareAction.component.tsx"
import { accountNote, chooseNote, lossNote } from "./SharedWords.data.ts"

interface OfferedProps {
  readonly member: MemberKey
}

/**
 * The terms of keeping an import on this device, then the button that prepares it once the site said what is kept.
 *
 * @category constructors
 */
export function Offered({ member }: OfferedProps) {
  const kept = AsyncResult.value(useAtomValue(browserKeeps))
  return (
    <>
      {O.isSome(kept) ? <Kept {...kept.value} /> : null}
      <p>
        Use a private profile. Anyone who controls it can read the stored files. Stay online on a shared terminal. The
        browser cannot learn about lost access while disconnected.
      </p>
      <p>
        Access lasts up to 24 hours and ends sooner if your session expires. After that, sign in online to reopen your
        work. Signing out clears this account’s local files. {lossNote} {chooseNote}
      </p>
      <p>{accountNote}</p>
      {O.isSome(kept) ? (
        <PrepareAction member={member} label="Prepare this browser" request={prepareBrowser} />
      ) : (
        <KeptUnknown />
      )}
    </>
  )
}
