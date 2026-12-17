/**
 * Personal settings and the administrator’s organization settings.
 *
 * @packageDocumentation
 */

// better-auth-ui source https://github.com/better-auth-ui/better-auth-ui/blob/11c508bc31d618060e5ee8108fdbceeab3a3b50b/examples/start-shadcn-example/src/components/auth/settings/settings.tsx#L24

import { useAtomSet, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"

import { ArrowLeftIcon } from "lucide-react"

import { FreshSignInDialog } from "@inventory/access-web/Session/FreshSignIn.component"
import { sessionView } from "@inventory/access-web/Session/Session.atoms"
import { settingsLabels } from "@inventory/access-web/Session/Settings.atoms"
import { linkTo } from "@inventory/ui/Route.browser"
import { Button } from "@inventory/ui/components/button"

import { AppShell } from "./AppShell.component.tsx"
import type { settingsPages } from "./Pages.data.ts"
import { SettingsSection } from "./SettingsSection.component.tsx"
import { signOutSaid } from "./Shell.atoms.ts"
import { offeredSettings } from "./Shell.rules.ts"

type SettingsProps = { readonly section: (typeof settingsPages)[number]["label"] }

/**
 * Each section is a link so reload, Back and opening a new tab have the same destination.
 *
 * @category constructors
 */
export function Settings({ section }: SettingsProps) {
  const { actor, email, features } = useAtomValue(sessionView)
  const say = useAtomValue(settingsLabels)
  const leave = useAtomSet(signOutSaid)
  const apps = O.exists(features, (site) => O.contains(site.connectedApps, true))
  const pages = offeredSettings({ role: O.map(actor, (member) => member.role), apps })
  return (
    <AppShell
      title={say("Settings")}
      actions={
        <a className="inline-flex min-h-11 items-center gap-2 text-sm font-medium" {...linkTo("/", O.none())}>
          <ArrowLeftIcon className="size-4" />
          {say("Back")}
        </a>
      }
    >
      <div className="mx-auto grid max-w-3xl gap-6">
        <header className="grid gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">{say("Settings")}</h1>
          {O.isSome(email) ? (
            <p className="text-sm wrap-anywhere text-muted-foreground">{Redacted.value(email.value)}</p>
          ) : null}
        </header>
        <nav aria-label={say("Settings")} className="flex flex-wrap gap-1 border-b">
          {A.map(pages, (page) => (
            <a
              key={page.path}
              aria-current={section === page.label ? "page" : undefined}
              className="inline-flex min-h-11 items-center border-b-2 border-transparent px-3 text-sm font-medium text-muted-foreground hover:text-foreground aria-[current=page]:border-primary aria-[current=page]:text-foreground"
              {...linkTo(page.path, O.none())}
            >
              {page.label === "Organization" ? page.label : say(page.label)}
            </a>
          ))}
        </nav>
        <div key={section} className="grid min-w-0 gap-8">
          {A.some(pages, (page) => page.label === section) ? (
            <SettingsSection section={section} />
          ) : (
            <p>{say("Unavailable")}</p>
          )}
        </div>
        <footer className="border-t pt-4">
          <Button variant="outline" size="touch" className="h-auto min-h-11 whitespace-normal" onClick={() => leave()}>
            {say("SignOut")}
          </Button>
        </footer>
      </div>
      <FreshSignInDialog />
    </AppShell>
  )
}
