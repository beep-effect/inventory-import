/**
 * {@link OrganizationName} renames the active organization in place.
 *
 * @packageDocumentation
 */

import { useAtom, useAtomValue } from "@effect/atom-react"
import * as O from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import { readerWording } from "@inventory/client/Reader.atoms"
import { Button } from "@inventory/ui/components/button"
import { Field, FieldLabel } from "@inventory/ui/components/field"
import { Input } from "@inventory/ui/components/input"

import { settingsOf } from "./Organization.atoms.ts"
import { organizationBook } from "./Organization.catalog.ts"
import { readName } from "./Organization.form.ts"

interface OrganizationNameProps {
  readonly organizationId: string
  readonly name: string
  readonly busy: boolean
}

/** Read a name with {@link readName} and send it through {@link settingsOf} only while the membership is
 * confirmed.
 * @category constructors
 */
export function OrganizationName({ organizationId, name, busy }: OrganizationNameProps) {
  const [result, rename] = useAtom(settingsOf(organizationId).rename)
  const say = useAtomValue(readerWording).say(organizationBook)
  const disabled = busy || result.waiting
  return (
    <form
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault()
        if (disabled) return
        O.map(readName(event.currentTarget), (value) => rename(value.name))
      }}
    >
      <Field>
        <FieldLabel htmlFor="organization-name">{say("Name")}</FieldLabel>
        <Input
          key={name}
          defaultValue={name}
          className="min-h-11"
          name="name"
          id="organization-name"
          required
          pattern=".*\S.*"
          autoComplete="organization"
          readOnly={disabled}
        />
      </Field>
      <Button className="justify-self-start" variant="outline" size="touch" type="submit" disabled={disabled}>
        {say(result.waiting ? "Saving" : "Save")}
      </Button>
      {!result.waiting && AsyncResult.isSuccess(result) ? <p role="status">{say("Saved")}</p> : null}
      {!result.waiting && AsyncResult.isFailure(result) ? (
        <p role="alert" className="text-destructive">
          {say("RenameFailed")}
        </p>
      ) : null}
    </form>
  )
}
