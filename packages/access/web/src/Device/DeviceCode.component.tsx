/**
 * Confirm the account before claiming a device code. If the lookup started by {@link submitDevice} fails,
 * {@link DeviceCode} keeps the form available for retry.
 * @packageDocumentation
 */

// better-auth-ui source https://github.com/better-auth-ui/better-auth-ui/blob/11c508bc31d618060e5ee8108fdbceeab3a3b50b/examples/start-shadcn-example/src/components/auth/device-authorization/device-authorization.tsx

import { useAtomSet, useAtomValue } from "@effect/atom-react"
import { identity } from "effect/Function"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { readScalarForm } from "@inventory/form/ScalarForm.browser"
import { Button } from "@inventory/ui/components/button"
import { Field, FieldLabel } from "@inventory/ui/components/field"
import { Input } from "@inventory/ui/components/input"

import { grantLabels, grantLocked } from "../Consent/Grant.atoms.ts"
import { linkedCode, submitDevice } from "./Device.atoms.ts"
// Better Auth accepts formatted codes on lookup. The organization hook looks up the exact stored code on approval.
const enteredCode = S.NonEmptyString.pipe(
  S.decode(
    SchemaTransformation.transform({
      decode: (value: string) => {
        const normalized = Str.replace(value, /[^a-zA-Z0-9]/g, "")
        return Str.isEmpty(normalized) ? value : normalized
      },
      encode: identity
    })
  ),
  S.decodeTo(S.NonEmptyString, { decode: SchemaGetter.toUpperCase(), encode: SchemaGetter.passthrough() })
)

const readCode = readScalarForm(
  S.Struct({
    code: S.RedactedFromValue(enteredCode).annotateKey({ description: "The code displayed by the device" })
  })
)

interface DeviceCodeProps {
  readonly busy: boolean
  readonly failed: boolean
}
/** Keep the entered code available for retry when the lookup started by {@link submitDevice} is refused.
 * @category constructors
 */
export function DeviceCode({ busy, failed }: DeviceCodeProps) {
  const linked = useAtomValue(linkedCode)
  const submit = useAtomSet(submitDevice)
  const say = useAtomValue(grantLabels)
  const locked = useAtomValue(grantLocked)
  return (
    <form
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault()
        O.map(readCode(event.currentTarget), ({ code }) => code.pipe(O.some, submit))
      }}
    >
      <Field>
        <FieldLabel htmlFor="device-code">{say("Code")}</FieldLabel>
        <Input
          id="device-code"
          name="code"
          className="h-11"
          defaultValue={O.match(linked, { onNone: () => "", onSome: Redacted.value })}
          autoComplete="one-time-code"
          required
          disabled={busy}
          aria-describedby="device-help"
        />
      </Field>
      <p id="device-help" className="text-sm text-muted-foreground">
        {say("Hint")}
      </p>
      {failed && !busy ? <p role="alert">{say("Unreadable")}</p> : null}
      <Button type="submit" size="touch" disabled={busy || locked}>
        {say(busy ? "Loading" : "Continue")}
      </Button>
    </form>
  )
}
