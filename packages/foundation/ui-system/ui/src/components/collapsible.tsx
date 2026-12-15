import {
  CollapsiblePanel as CollapsiblePanelPart,
  Collapsible as CollapsiblePart,
  CollapsibleTrigger as CollapsibleTriggerPart
} from "@ui-sdk/react/collapsible"

import { kitChoices } from "@inventory/ui/KitChoices.data"
import { nativeParts } from "@inventory/ui/NativeParts.data"

const CollapsibleTriggerHost = nativeParts.CollapsibleTrigger.bind({ CollapsibleTrigger: CollapsibleTriggerPart })
const CollapsiblePanelHost = nativeParts.CollapsiblePanel.bind({ CollapsiblePanel: CollapsiblePanelPart })

// ui-sdk's Collapsible, passed through: each part writes its own `data-slot` and `data-open`/`data-closed`. A trigger
// drawn as our Button (`render={<Button … />}`) carries Button's `data-slot="button"`. A panel that should animate
// reads `--collapsible-panel-height`; none does today.

function Collapsible({ ...props }: React.ComponentProps<typeof CollapsiblePart>) {
  return <CollapsiblePart defaultOpen={kitChoices.collapsible.initial === "Open"} {...props} />
}

function CollapsibleTrigger({ ...props }: React.ComponentProps<typeof CollapsibleTriggerPart>) {
  return <CollapsibleTriggerHost {...props} />
}

function CollapsiblePanel({ ...props }: React.ComponentProps<typeof CollapsiblePanelPart>) {
  return <CollapsiblePanelHost {...props} />
}

export {
  /**
   * Expand or hide a section while keeping its trigger visible.
   *
   * @category constructors
   */
  Collapsible,
  /**
   * Toggle the visibility of the associated section.
   *
   * @category constructors
   */
  CollapsibleTrigger,
  /**
   * Read the section shown when its trigger is expanded.
   *
   * @category constructors
   */
  CollapsiblePanel
}
