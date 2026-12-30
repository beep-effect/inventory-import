/**
 * What a browser prepared for offline work would keep, in the words of its Prepare screen.
 *
 * @packageDocumentation
 */

import { useAtomRefresh, useAtomValue } from "@effect/atom-react"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import { Button } from "@inventory/ui/components/button"

import { browserKeeps } from "./Prepare.atoms.ts"

interface KeptProps {
  readonly inventory: boolean
  readonly sharing: boolean
}

const neverShares = "This rehearsal never shares your work, even after you reconnect."
const willShare =
  "A file you choose from now on is shared with colleagues who can see imports, once you are online and your access is confirmed. Nothing is added to the inventory until someone confirms it in the online Review."

/**
 * Everything a prepared browser keeps and shares, said before the person chooses.
 *
 * @category constructors
 */
export function Kept({ inventory, sharing }: KeptProps) {
  const shares = sharing ? willShare : neverShares
  if (inventory)
    return (
      <p>
        This browser will keep your file, column choices and edits for this organization. It will also keep a copy of
        the organization’s stored items, with their costs and vendors, to compare your file with. {shares}
      </p>
    )
  return (
    <p>
      This browser will keep your file, column choices and edits for this organization. {shares} Inventory comparisons
      are unavailable.
    </p>
  )
}

type KeptCopyProps = Pick<KeptProps, "sharing">

/**
 * What a browser that clears its data costs the person: with sharing, only what the server has not received.
 *
 * @category constructors
 */
export function KeptCopy({ sharing }: KeptCopyProps) {
  return sharing
    ? "Until your import is shared, the server has no copy to restore if the browser clears its data. A choice the import has not received is lost with it."
    : "If the browser clears its data, the server has no copy to restore."
}

/**
 * The person chooses only once the page can say what this browser would keep.
 *
 * @category constructors
 */
export function KeptUnknown() {
  const answer = useAtomValue(browserKeeps)
  const askAgain = useAtomRefresh(browserKeeps)
  if (answer.waiting || AsyncResult.isInitial(answer))
    return <Button disabled>Checking what this browser would keep…</Button>
  return (
    <>
      <p role="alert">The app could not find out what this browser would keep.</p>
      <Button onClick={askAgain}>Check again</Button>
    </>
  )
}
