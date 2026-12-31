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
}

const willShare =
  "A file you choose from now on is shared with colleagues who can see imports, once you are online and your access is confirmed. Nothing is added to the inventory until someone confirms it in the online Review."

/**
 * Everything a prepared browser keeps and shares, said before the person chooses.
 *
 * @category constructors
 */
export function Kept({ inventory }: KeptProps) {
  if (inventory)
    return (
      <p>
        This browser will keep your file, column choices and edits for this organization. It will also keep a copy of
        the organization’s stored items, with their costs and vendors, to compare your file with. {willShare}
      </p>
    )
  return (
    <p>
      This browser will keep your file, column choices and edits for this organization. {willShare} Inventory
      comparisons are unavailable.
    </p>
  )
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
