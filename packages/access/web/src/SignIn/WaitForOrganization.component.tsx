/**
 * What a signed-in account in no organization reads on a stage where an operator or an admin adds it to one.
 *
 * @packageDocumentation
 */

import { Button } from "@inventory/ui/components/button"
import { Card, CardContent, CardHeader, CardTitle } from "@inventory/ui/components/card"

import { organizationOnboardingWords } from "../Access/AuthWords.data.ts"

/**
 * What {@link WaitForOrganization} takes: how to sign out instead of waiting.
 *
 * @category models
 */
export type WaitForOrganizationProps = { readonly onSignOut: () => void }

/**
 * Use {@link organizationOnboardingWords} to show what happens next when the signed-in account needs its first
 * membership.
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
