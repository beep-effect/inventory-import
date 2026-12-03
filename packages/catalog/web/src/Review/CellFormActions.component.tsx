/**
 * Save and remove buttons shared by the dimensions and vendors popovers.
 *
 * @packageDocumentation
 */

import { Button } from "@inventory/ui/components/button"

export type CellFormActionsProps = {
  readonly subject: "dimensions" | "vendors"
  readonly onSave: (cell: string) => void
}

export function CellFormActions(props: CellFormActionsProps) {
  return (
    <div className="flex flex-wrap gap-2">
      <Button type="submit" variant="secondary" size="sm" className="max-md:h-11">
        {"Save " + props.subject}
      </Button>
      <Button type="button" variant="outline" size="sm" className="max-md:h-11" onClick={() => props.onSave("")}>
        {"Remove " + props.subject}
      </Button>
    </div>
  )
}
