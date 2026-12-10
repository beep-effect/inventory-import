/**
 * The notes under a table: the fields it could not type, for the person writing it, and the fields a working table
 * left out, for the person reading it. One line each, in a person's words.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"

import type { UntypedField } from "@beep/table-schema/UntypedField.schema"

import { leftOutSentence, untypedFieldSentence } from "./UntypedNote.rules.ts"

/**
 * What a note takes: the fields it names.
 *
 * @category models
 */
export interface UntypedNoteProps {
  readonly fields: ReadonlyArray<UntypedField>
}

const Note = (props: UntypedNoteProps & { readonly heading: string; readonly line: (field: UntypedField) => string }) =>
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

/**
 * "Could not type", then one line for each field the adapter refused and what to do. Shown in place of a table that
 * could not be made. Nothing when every field was typed.
 *
 * @category components
 */
export const UntypedNote = (props: UntypedNoteProps) => (
  <Note fields={props.fields} heading="Could not type" line={untypedFieldSentence} />
)

type UntypedNoteLeftOutProps = UntypedNoteProps

/**
 * "Not shown", then one line for each field the table left out and why. Shown under a working table. Nothing when
 * the table left nothing out.
 *
 * @category components
 */
export const UntypedNoteLeftOut = (props: UntypedNoteLeftOutProps) => (
  <Note fields={props.fields} heading="Not shown" line={leftOutSentence} />
)
