/**
 * {@link Organization} shows the organization settings for the current membership.
 * This page is original to the inventory app.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"
import * as O from "effect/Option"

import type * as React from "react"

import { readerWording } from "@inventory/client/Reader.atoms"
import type { Member } from "@inventory/kernel/Member"
import { hasRole } from "@inventory/kernel/Role"
import { PageHeader, PageHeaderContent, PageHeaderTitle } from "@inventory/ui/PageHeader.component"

import { sessionView, signedInAsked } from "../Session/Session.atoms.ts"
import { organizationBook } from "./Organization.catalog.ts"
import { OrganizationName } from "./OrganizationName.component.tsx"
import { SingleSignOn } from "./SingleSignOn.component.tsx"

type OrganizationProps = {
  /** Sections the app adds for an admin below the access controls, such as the catalog's team channel. */
  readonly adminSections?: (member: Member) => React.ReactNode
}

/** Members see the current name. Only admins see {@link OrganizationName} controls, {@link SingleSignOn} on stages
 * that serve it, and the sections the app adds for them.
 * @category constructors
 */
export function Organization({ adminSections }: OrganizationProps) {
  const { actor, features } = useAtomValue(sessionView)
  const busy = useAtomValue(signedInAsked)
  const say = useAtomValue(readerWording).say(organizationBook)
  if (O.isNone(actor)) return null
  const { role, organizationId, organizationName } = actor.value
  const admin = hasRole(role, "admin")
  const sso = O.exists(features, (site) => O.contains(site.sso, true))
  return (
    <div className="flex h-full flex-col">
      <PageHeader>
        <PageHeaderContent>
          <PageHeaderTitle>{say("Title")}</PageHeaderTitle>
        </PageHeaderContent>
      </PageHeader>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div key={organizationId} className="mx-auto grid max-w-2xl gap-8 p-4 sm:p-6">
          {admin ? (
            <OrganizationName organizationId={organizationId} name={organizationName} busy={busy} />
          ) : (
            <section className="grid gap-2">
              <h2 className="font-semibold">{say("Name")}</h2>
              <p className="wrap-anywhere">{organizationName}</p>
            </section>
          )}
          {admin && sso ? <SingleSignOn organizationId={organizationId} busy={busy} /> : null}
          {admin && adminSections !== undefined ? adminSections(actor.value) : null}
        </div>
      </div>
    </div>
  )
}
