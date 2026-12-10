/**
 * The note under a working table for the person reading it: the fields it left out, one line each, in a person's
 * words.
 *
 * @packageDocumentation
 */

import type { UntypedField } from "@beep/table-schema/UntypedField.schema"

import { FieldsNote } from "./FieldsNote.component.tsx"
import { leftOutSentence } from "./UntypedNote.rules.ts"

/**
 * What {@link LeftOutNote} takes: the fields the table left out.
 *
 * @category models
 */
export interface LeftOutNoteProps {
  readonly fields: ReadonlyArray<UntypedField>
}

/**
 * "Not shown", then one line for each field the table left out and why. Shown under a working table. Nothing when
 * the table left nothing out.
 *
 * @category constructors
 */
export const LeftOutNote = (props: LeftOutNoteProps) => (
  <FieldsNote fields={props.fields} heading="Not shown" line={leftOutSentence} />
)
