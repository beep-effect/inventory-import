/**
 * A note under a table that names fields: a heading, then one line for each field. Nothing when there is no field.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"

import type { UntypedField } from "@beep/table-schema/UntypedField.schema"

/**
 * What {@link FieldsNote} takes: the fields it names, its heading and the line it says of each.
 *
 * @category models
 */
export interface FieldsNoteProps {
  readonly fields: ReadonlyArray<UntypedField>
  readonly heading: string
  readonly line: (field: UntypedField) => string
}

/**
 * The heading, then one line for each field; nothing when there is no field.
 *
 * @category constructors
 */
export const FieldsNote = (props: FieldsNoteProps) =>
  A.isReadonlyArrayEmpty(props.fields) ? null : (
    <section aria-label={props.heading} className="flex flex-col gap-1 text-sm text-muted-foreground">
      <h2 className="font-medium">{props.heading}</h2>
      <ul className="flex flex-col gap-1">
        {A.map(props.fields, (field) => (
          <li key={A.join(field.path, ".")}>{props.line(field)}</li>
        ))}
      </ul>
    </section>
  )
