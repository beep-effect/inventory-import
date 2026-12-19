/**
 * Admins register OpenID Connect connections with {@link SingleSignOn} and verify each saved connection's domain
 * with {@link DomainProof}.
 *
 * @packageDocumentation
 */

import { useAtom, useAtomRefresh, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import { readerWording } from "@inventory/client/Reader.atoms"
import { Button } from "@inventory/ui/components/button"
import { Field, FieldLabel } from "@inventory/ui/components/field"
import { Input } from "@inventory/ui/components/input"

import { DomainProof } from "./DomainProof.component.tsx"
import { settingsOf } from "./Organization.atoms.ts"
import { organizationBook } from "./Organization.catalog.ts"
import { connectionPattern, domainPattern, readProvider } from "./Organization.form.ts"

interface SingleSignOnProps {
  readonly organizationId: string
  readonly busy: boolean
}

/** Decode the OIDC form with {@link readProvider} and register the connection through {@link settingsOf}.
 * Use {@link DomainProof} to continue domain verification for a saved connection.
 * @category constructors
 */
export function SingleSignOn({ organizationId, busy }: SingleSignOnProps) {
  const settings = settingsOf(organizationId)
  const connections = useAtomValue(settings.connections)
  const completed = useAtomValue(settings.completed)
  const reload = useAtomRefresh(settings.connections)
  const [result, register] = useAtom(settings.register)
  const [id, setId] = useAtom(settings.providerId)
  const say = useAtomValue(readerWording).say(organizationBook)
  const disabled = busy || result.waiting
  const added = AsyncResult.isSuccess(result) && !result.waiting
  return (
    <section aria-labelledby="sso-title" className="grid min-w-0 gap-4 border-t pt-6">
      <h2 id="sso-title" className="font-semibold">
        {say("Sso")}
      </h2>
      {added ? <p role="status">{say("Added")}</p> : null}
      {AsyncResult.match(connections, {
        onInitial: () => <p role="status">{say("Loading")}</p>,
        onFailure: () => (
          <div className="grid justify-items-start gap-2">
            <p role="alert">{say("LoadFailed")}</p>
            <Button variant="outline" size="touch" onClick={reload} disabled={connections.waiting}>
              {say("Retry")}
            </Button>
          </div>
        ),
        onSuccess: ({ value }) =>
          A.map(value, (connection) => (
            <section className="grid min-w-0 gap-2 rounded-md border p-4" key={connection.providerId}>
              <h3 className="font-medium wrap-anywhere">{connection.domain}</h3>
              <p className="text-sm wrap-anywhere text-muted-foreground">{connection.providerId}</p>
              <DomainProof connection={connection} busy={busy} />
            </section>
          ))
      })}
      <form
        method="post"
        className="grid min-w-0 gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          if (disabled) return
          const form = event.currentTarget
          O.map(readProvider(form), (value) => register(value))
        }}
      >
        <h3 className="font-medium">{say("Add")}</h3>
        <p className="text-sm text-muted-foreground">{say("Details")}</p>
        <Field>
          <FieldLabel htmlFor="sso-provider">{say("ProviderId")}</FieldLabel>
          <Input
            className="min-h-11"
            id="sso-provider"
            name="providerId"
            required
            pattern={connectionPattern}
            maxLength={44}
            autoCapitalize="none"
            spellCheck={false}
            autoComplete="off"
            value={id}
            onChange={(event) => setId(event.currentTarget.value)}
            readOnly={disabled}
            aria-describedby="sso-hint"
          />
          <p id="sso-hint" className="text-sm text-muted-foreground">
            {say("IdHint")}
          </p>
          <p className="text-sm">{say("Redirect")}</p>
          <code className="text-sm wrap-anywhere select-all">
            {globalThis.location?.origin}/api/auth/sso/callback/{id}
          </code>
        </Field>
        <div key={completed} className="grid min-w-0 gap-4">
          <Field>
            <FieldLabel htmlFor="sso-domain">{say("Domain")}</FieldLabel>
            <Input
              className="min-h-11"
              id="sso-domain"
              name="domain"
              required
              pattern={domainPattern}
              autoComplete="off"
              spellCheck={false}
              autoCapitalize="none"
              readOnly={disabled}
            />
          </Field>
          {A.map(
            [
              { name: "issuer", label: say("Issuer") },
              { name: "authorizationEndpoint", label: say("Authorization") },
              { name: "tokenEndpoint", label: say("Token") },
              { name: "jwksEndpoint", label: say("Keys") },
              { name: "userInfoEndpoint", label: say("UserInfo") }
            ],
            ({ name, label }) => (
              <Field key={name}>
                <FieldLabel htmlFor={`sso-${name}`}>{label}</FieldLabel>
                <Input
                  className="min-h-11"
                  id={`sso-${name}`}
                  name={name}
                  type="url"
                  pattern="https://.+"
                  required
                  autoComplete="off"
                  readOnly={disabled}
                />
              </Field>
            )
          )}
          <Field>
            <FieldLabel htmlFor="sso-client">{say("ClientId")}</FieldLabel>
            <Input
              className="min-h-11"
              id="sso-client"
              name="clientId"
              required
              autoComplete="off"
              spellCheck={false}
              autoCapitalize="none"
              readOnly={disabled}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="sso-secret">{say("Secret")}</FieldLabel>
            <Input
              className="min-h-11"
              id="sso-secret"
              name="clientSecret"
              type="password"
              required
              autoComplete="new-password"
              readOnly={disabled}
            />
          </Field>
        </div>
        <RegistrationAction disabled={disabled} waiting={result.waiting} failed={AsyncResult.isFailure(result)} />
      </form>
    </section>
  )
}

function RegistrationAction({
  disabled,
  waiting,
  failed
}: {
  readonly disabled: boolean
  readonly waiting: boolean
  readonly failed: boolean
}) {
  const say = useAtomValue(readerWording).say(organizationBook)
  return (
    <>
      {" "}
      {!waiting && failed ? (
        <p role="alert" className="text-destructive">
          {say("RegisterFailed")}
        </p>
      ) : null}
      <Button className="justify-self-start" size="touch" type="submit" disabled={disabled}>
        {say(waiting ? "Registering" : "Register")}
      </Button>
    </>
  )
}
