/**
 * The page for an account that is signed in but in no organization yet (one whose organization was not created): it
 * creates one, and the account becomes its admin.
 *
 * @packageDocumentation
 */

import { useAtom, useAtomSet, useAtomValue } from "@effect/atom-react"
import * as O from "effect/Option"

import * as React from "react"

import { reloadAction } from "@inventory/client/Toast.browser"
import { ReferenceLine } from "@inventory/ui/ReferenceLine.component"
import { Button } from "@inventory/ui/components/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@inventory/ui/components/card"
import { Field, FieldError, FieldGroup, FieldLabel } from "@inventory/ui/components/field"
import { Input } from "@inventory/ui/components/input"
import { Spinner } from "@inventory/ui/components/spinner"

import { organizationOnboardingWords } from "../Access/AuthWords.data.ts"
import { createOrganization, organizationName } from "./SignIn.atoms.ts"
import { refusalOf, reloadOffered } from "./SignIn.rules.ts"

/**
 * What the page takes: what to do once the organization is created, and how to sign out instead.
 *
 * @category models
 */
export type CreateOrganizationProps = { readonly onCreated: () => void; readonly onSignOut: () => void }

/** Signed in, but in no organization yet (an account whose organization was not created): create one.
 *
 * @category constructors
 */
export function CreateOrganization(props: CreateOrganizationProps) {
  const id = React.useId()
  const [name, setName] = useAtom(organizationName)
  const result = useAtomValue(createOrganization)
  const create = useAtomSet(createOrganization)
  const refused = refusalOf(result)
  return (
    <Card className="mx-auto w-full max-w-sm">
      <CardHeader>
        <CardTitle>
          <h1 className="text-xl font-semibold tracking-tight">Create your organization</h1>
        </CardTitle>
        <CardDescription>You will be its admin. Everything you add belongs to it.</CardDescription>
      </CardHeader>
      <CardContent>
        <form
          onSubmit={(event) => {
            event.preventDefault()
            create({ name, onCreated: props.onCreated })
          }}
        >
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor={`${id}-organization`}>Organization name</FieldLabel>
              <Input
                id={`${id}-organization`}
                autoComplete="organization"
                required
                maxLength={100}
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </Field>
            {O.match(refused, {
              onNone: () => null,
              onSome: (said) => (
                <FieldError>
                  {said.sentence}
                  <ReferenceLine reference={said.reference} />
                </FieldError>
              )
            })}
            <Field>
              {reloadOffered(result) ? (
                <Button type="button" onClick={reloadAction.onAction}>
                  {reloadAction.label}
                </Button>
              ) : (
                <Button type="submit" disabled={result.waiting}>
                  {result.waiting && <Spinner />}
                  Create organization
                </Button>
              )}
              <Button type="button" variant="ghost" onClick={props.onSignOut}>
                {organizationOnboardingWords.signOut}
              </Button>
            </Field>
          </FieldGroup>
        </form>
      </CardContent>
    </Card>
  )
}

type WaitForOrganizationProps = Pick<CreateOrganizationProps, "onSignOut">

/**
 * Show what happens next when the signed-in account needs its first membership.
 *
 * @category constructors
 */
export function WaitForOrganization({ onSignOut }: WaitForOrganizationProps) {
  return (
    <Card className="mx-auto w-full max-w-sm">
      <CardHeader>
        <CardTitle>
          <h1 className="text-xl font-semibold tracking-tight">{organizationOnboardingWords.waiting}</h1>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <Button type="button" variant="ghost" onClick={onSignOut}>
          {organizationOnboardingWords.signOut}
        </Button>
      </CardContent>
    </Card>
  )
}
