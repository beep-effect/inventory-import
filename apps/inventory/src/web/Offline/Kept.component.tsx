/**
 * What a browser prepared for offline work would keep, in the words of its Prepare screen.
 *
 * @packageDocumentation
 */

import { useAtomRefresh, useAtomValue } from "@effect/atom-react"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import { Button } from "@inventory/ui/components/button"

import { inventoryKept } from "./Prepare.atoms.ts"

interface KeptProps {
  readonly inventory: boolean
}

/**
 * Everything a prepared browser keeps, said before the person chooses.
 *
 * @category constructors
 */
export function Kept({ inventory }: KeptProps) {
  if (inventory)
    return (
      <p>
        This browser will keep your file, column choices and edits for this organization. It will also keep a copy of
        the organization’s stored items, with their costs and vendors, to compare your file with. This rehearsal never
        shares your work, even after you reconnect.
      </p>
    )
  return (
    <p>
      This browser will keep your file, column choices and edits for this organization. This rehearsal never shares your
      work, even after you reconnect. Inventory comparisons are unavailable.
    </p>
  )
}

/**
 * The person chooses only once the page can say what this browser would keep.
 *
 * @category constructors
 */
export function KeptUnknown() {
  const answer = useAtomValue(inventoryKept)
  const askAgain = useAtomRefresh(inventoryKept)
  if (answer.waiting || AsyncResult.isInitial(answer))
    return <Button disabled>Checking what this browser would keep…</Button>
  return (
    <>
      <p role="alert">The app could not find out what this browser would keep.</p>
      <Button onClick={askAgain}>Check again</Button>
    </>
  )
}
