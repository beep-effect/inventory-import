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
import { ScrollArea } from "@inventory/ui/components/scroll-area"

import { inSentence, valueText, whyShown } from "../Draft/DraftWords.rules.ts"
import { cellTextMax } from "../Draft/values/CellText.value.ts"
import { RegionControl } from "../Region/RegionControls.catalog.ts"
import { useControls } from "../Region/RegionReader.hook.ts"
import type { CellEditor } from "../Region/ReviewRegion.rules.ts"
import type { Fix } from "../Region/values/Fix.value.ts"
import { EditScope } from "./EditForm.atoms.ts"
import { Overlay } from "./Overlay.component.tsx"
import { Reason } from "./Reason.component.tsx"
import { EditText } from "./values/EditText.value.ts"

/**
 * The field label, current text, button size and callbacks for a cell edit.
 *
 * @category models
 */
export type EditFormProps = {
  readonly label: string
  readonly value: string
  // literal-case: the installed button's own size words
  readonly size: "sm" | "touch"
  readonly onSave: (value: string) => void
}

/**
 * One field for the value that is wrong. Enter saves; the row is checked again by the caller's rule.
 *
 * @category constructors
 */
export function EditForm(props: EditFormProps) {
  return (
    <EditScope.Provider value={props.value}>
      <EditBody label={props.label} size={props.size} onSave={props.onSave} />
    </EditScope.Provider>
  )
}

function EditBody(props: Omit<EditFormProps, "value">) {
  const say = useControls()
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
          aria-invalid={EditText.shape.tooLong(value) || undefined}
          onChange={(event) => setValue(EditText.codec.read(event.target.value))}
        />
        {EditText.shape.tooLong(value) ? (
          <FieldError>{say(RegionControl.cases.MaxCell.make({ count: cellTextMax }))}</FieldError>
        ) : null}
      </Field>
      <Button type="submit" variant="secondary" size={props.size} disabled={O.isNone(value.submission)}>
        {say(RegionControl.cases.SaveCell.make({}))}
      </Button>
    </form>
  )
}

/**
 * The editor that opens from a row's action.
 *
 * @category models
 */
export type EditFormPanelProps = EditFormProps & {
  readonly name: string
  readonly own: O.Option<CellEditor>
  readonly ask: O.Option<string>
  readonly guess: O.Option<Fix>
  readonly onAccept: () => void
}

/**
 * The editor for a row, in a popover on a wide screen and a sheet on a phone.
 *
 * @category constructors
 */
export function EditFormPanel(props: EditFormPanelProps) {
  const { name, label: field, own, ask, guess, size, value, onSave, onAccept } = props
  const say = useControls()
  const c = RegionControl.cases
  const desk = size === "sm"
  const { title, label } = O.match(own, {
    onNone: () => {
      const title = say(c.FieldForName.make({ field, name }))
      return O.match(ask, {
        onNone: () => ({ title, label: say(c.SetField.make({ field: inSentence(field) })) }),
        onSome: (label) => ({ title, label })
      })
    },
    onSome: ({ title, label }) => ({ title, label })
  })
  return (
    <Overlay
      title={title}
      about={say(c.TypeToImport.make({ field, name }))}
      {...(desk ? { align: "end" } : {})}
      {...(desk && O.isSome(own) ? { className: "w-96" } : {})}
      trigger={
        desk ? (
          <Button variant="secondary" size="xs" className="min-w-32 shrink" data-first-action="">
            <span className="truncate">{label}</span>
            <span className="sr-only">{` ${say(c.ForName.make({ name }))}`}</span>
          </Button>
        ) : (
          <Button size="touch" data-first-action="">
            {label}
          </Button>
        )
      }
    >
      {(close) => {
        const save = (next: string) => {
          close()
          onSave(next)
        }
        return O.match(own, {
          onNone: () => (
            <span className="flex flex-col gap-3">
              {O.match(guess, {
                onNone: () => null,
                onSome: (present) => (
                  <span className="flex flex-col gap-1.5">
                    <span className={desk ? "text-xs text-muted-foreground" : "text-sm text-muted-foreground"}>
                      {O.isSome(present.why.scoreLabel) ? <Reason fix={present} brief /> : whyShown(present.why).basis}
                    </span>
                    <Button
                      variant="outline"
                      size={size}
                      className={desk ? "h-auto min-h-8" : "h-auto min-h-11"}
                      onClick={() => {
                        close()
                        onAccept()
                      }}
                    >
                      <span className={desk ? "py-1.5 whitespace-normal" : "py-2.5 whitespace-normal"}>
                        {say(c.UseSuggested.make({ value: valueText(present, present.to) }))}
                      </span>
                    </Button>
                  </span>
                )
              })}
              <EditForm label={field} size={size} value={value} onSave={save} />
            </span>
          ),
          onSome: (present) => {
            const form = present.render(save)
            return desk ? (
              <ScrollArea className="max-h-96">
                <div className="p-0.5 pe-3">{form}</div>
              </ScrollArea>
            ) : (
              form
            )
          }
        })
      }}
    </Overlay>
  )
}
