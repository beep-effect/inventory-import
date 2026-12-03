/**
 * Save and remove buttons shared by the dimensions and vendors popovers.
 *
 * @packageDocumentation
 */

import { Button } from "@inventory/ui/components/button"

const subjectLabel = { Dimensions: "dimensions", Vendors: "vendors" }

export type CellFormActionsProps = {
  readonly subject: keyof typeof subjectLabel
  readonly onSave: (cell: string) => void
}

export function CellFormActions(props: CellFormActionsProps) {
  return (
    <div className="flex flex-wrap gap-2">
      <Button type="submit" variant="secondary" size="sm" className="max-md:h-11">
        {"Save " + subjectLabel[props.subject]}
      </Button>
      <Button type="button" variant="outline" size="sm" className="max-md:h-11" onClick={() => props.onSave("")}>
        {"Remove " + subjectLabel[props.subject]}
      </Button>
    </div>
  )
}
