import { Label as LabelPart } from "@ui-sdk/react/label"

import { styledPart } from "@inventory/ui/StyledPart.rules"
import { controlParts } from "@inventory/ui/components/ControlParts.data"

// ui-sdk's Label: a native `label` that also names and reaches controls a native label cannot (a radio group, a
// slider). It writes `data-slot="label"` itself and keeps a double click from selecting its text.
const Label = styledPart(LabelPart)(controlParts.Label)

export {
  /**
   * Identify a form control by its label and focus the associated control when the label is clicked.
   *
   * @category constructors
   */
  Label
}
