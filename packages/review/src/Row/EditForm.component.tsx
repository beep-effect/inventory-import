/**
 * One field for the value that is wrong: Enter saves, and the caller's rule checks the row again.
 *
 * @packageDocumentation
 */

import { useAtom } from "@effect/atom-react"
import * as O from "effect/Option"

import * as React from "react"

import { Button } from "@inventory/ui/components/button"
import { Field, FieldError, FieldLabel } from "@inventory/ui/components/field"
import { Input } from "@inventory/ui/components/input"

import { cellTextMax } from "../Draft/values/CellText.value.ts"
import { EditScope } from "./EditForm.atoms.ts"
import { readEdit, tooLong } from "./values/EditText.value.ts"

export type EditFormProps = {
  readonly label: string
  readonly value: string
  // literal-case: the installed button's own size words
  readonly size: "sm" | "touch"
  readonly onSave: (value: string) => void
}

/** One field for the value that is wrong. Enter saves; the row is checked again by the caller's rule. */
export function EditForm(props: EditFormProps) {
  return (
    <EditScope.Provider value={props.value}>
      <EditBody {...props} />
    </EditScope.Provider>
  )
}

function EditBody(props: EditFormProps) {
  const id = React.useId()
  const [value, setValue] = useAtom(EditScope.use())
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault()
        O.match(value.submission, { onNone: () => undefined, onSome: props.onSave })
      }}
    >
      <Field>
        <FieldLabel htmlFor={id}>{props.label}</FieldLabel>
        <Input
          id={id}
          value={value.text}
          autoFocus
          autoComplete="off"
          className="max-md:h-11"
          aria-invalid={tooLong(value) || undefined}
          onChange={(event) => setValue(readEdit(event.target.value))}
        />
        {tooLong(value) ? (
          <FieldError>A cell holds at most {cellTextMax.toLocaleString("en-US")} characters.</FieldError>
        ) : null}
      </Field>
      <Button type="submit" variant="secondary" size={props.size} disabled={O.isNone(value.submission)}>
        Save
      </Button>
    </form>
  )
}
