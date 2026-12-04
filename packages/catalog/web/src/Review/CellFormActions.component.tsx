/**
 * Save and remove buttons shared by the dimensions and vendors popovers.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"

import { readerWording } from "@inventory/client/Reader.atoms"
import { Button } from "@inventory/ui/components/button"

import { ReviewScreen, reviewScreen } from "./ReviewScreen.catalog.ts"

const c = ReviewScreen.cases
const actions = {
  Dimensions: { save: c.SaveDimensions.make({}), remove: c.RemoveDimensions.make({}) },
  Vendors: { save: c.SaveVendors.make({}), remove: c.RemoveVendors.make({}) }
}

export type CellFormActionsProps = {
  readonly subject: keyof typeof actions
  readonly onSave: (cell: string) => void
}

export function CellFormActions(props: CellFormActionsProps) {
  const say = useAtomValue(readerWording).say(reviewScreen)
  const { save, remove } = actions[props.subject]
  return (
    <div className="flex flex-wrap gap-2">
      <Button type="submit" variant="secondary" size="sm" className="max-md:h-11">
        {say(save)}
      </Button>
      <Button type="button" variant="outline" size="sm" className="max-md:h-11" onClick={() => props.onSave("")}>
        {say(remove)}
      </Button>
    </div>
  )
}
