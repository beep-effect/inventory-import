/**
 * The note under a table for the person writing it: the fields it could not type, one line each, in a person's words.
 *
 * @packageDocumentation
 */

import type { UntypedField } from "@beep/table-schema/UntypedField.schema"

import { FieldsNote } from "./FieldsNote.component.tsx"
import { untypedFieldSentence } from "./UntypedNote.rules.ts"

/**
 * What a note takes: the fields it names.
 *
 * @category models
 */
export interface UntypedNoteProps {
  readonly fields: ReadonlyArray<UntypedField>
}

/**
 * "Could not type", then one line for each field the adapter refused and what to do. Shown in place of a table that
 * could not be made. Nothing when every field was typed.
 *
 * @category constructors
 */
export const UntypedNote = (props: UntypedNoteProps) => (
  <FieldsNote fields={props.fields} heading="Could not type" line={untypedFieldSentence} />
)
