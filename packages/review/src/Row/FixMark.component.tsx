/**
 * The mark beside a value someone other than the person proposed.
 *
 * @packageDocumentation
 */

import { ProposedValueSource } from "@inventory/ui/ProposedValue.component"

import { MarkSource } from "../Draft/values/MarkSource.value.ts"
import { RegionControl } from "../Region/RegionControls.catalog.ts"
import { useControls } from "../Region/RegionReader.hook.ts"

/**
 * What `FixMark` is given.
 *
 * @category models
 */
export type FixMarkProps = { readonly by: MarkSource }

/**
 * The mark beside a value someone other than the person proposed: who it was, as the caller said.
 *
 * @category constructors
 */
export function FixMark(props: FixMarkProps) {
  const say = useControls()
  const c = RegionControl.cases
  return MarkSource.match(props.by, {
    Rule: () => <ProposedValueSource source="Rule" words={{ hidden: say(c.ReadByRule.make({})) }} />,
    Model: () => (
      <ProposedValueSource
        source="Model"
        words={{ hidden: say(c.SuggestedByModel.make({})), tip: say(c.ModelSourceTip.make({})) }}
      />
    ),
    Unknown: () => <ProposedValueSource source={undefined} />
  })
}
