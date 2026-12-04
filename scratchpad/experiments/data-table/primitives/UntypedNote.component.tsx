/**
 * The note under a table: the fields the table could not type, one line each, in a person's words.
 *
 * @packageDocumentation
 * @since 0.0.0
 */
import * as A from "effect/Array"

import type { UntypedField } from "../table/UntypedField.schema.ts"
import { untypedFieldSentence } from "./UntypedNote.rules.ts"

/**
 * What {@link UntypedNote} takes: the fields the adapter refused.
 *
 * @category models
 * @since 0.0.0
 */
export interface UntypedNoteProps {
  readonly fields: ReadonlyArray<UntypedField>
}

/**
 * "Could not type", then one line for each refused field. Nothing when every field was typed.
 *
 * @category components
 * @since 0.0.0
 */
export const UntypedNote = (props: UntypedNoteProps) =>
  A.isReadonlyArrayEmpty(props.fields) ? null : (
    <section aria-label="Could not type" className="flex flex-col gap-1 text-sm text-muted-foreground">
      <h2 className="font-medium">Could not type</h2>
      <ul className="flex flex-col gap-1">
        {A.map(props.fields, (field) => (
          <li key={A.join(field.path, ".")}>{untypedFieldSentence(field)}</li>
        ))}
      </ul>
    </section>
  )
