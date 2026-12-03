/**
 * The mark beside a value someone other than the person proposed.
 *
 * @packageDocumentation
 */

import { ProposedValueSource } from "@inventory/ui/ProposedValue.component"

import type { MarkSource } from "../Draft/values/MarkSource.value.ts"

/** A mark's source as the shared mark takes it: `Unknown` is a source the caller did not name. */
const markSource = (by: MarkSource): "Rule" | "Model" | undefined => (by === "Unknown" ? undefined : by)

/** What `FixMark` is given. */
export type FixMarkProps = { readonly by: MarkSource }

/** The mark beside a value someone other than the person proposed: who it was, as the caller said. */
export function FixMark(props: FixMarkProps) {
  return <ProposedValueSource source={markSource(props.by)} />
}
