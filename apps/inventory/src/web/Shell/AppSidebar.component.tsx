/**
 * The signed-in sidebar, with the organization switcher, page links and account menu.
 * The one thing a reader must not break: switching organizations drops the old organization's import and filters.
 *
 * @packageDocumentation
 */

import { useAtomSet, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"

import { CheckIcon, ChevronsUpDownIcon, LogOutIcon, UserRoundIcon } from "lucide-react"

import { LocaleTag, Shipped } from "@beep/locale/LocaleTag"

import type { SignInFeatures } from "@inventory/access-contract/Session/values/SignInFeatures.value"
import type { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import { roleWords } from "@inventory/access-web/Access.data"
import { authenticatorOpen } from "@inventory/access-web/Session/Authenticator.atoms"
import { AuthenticatorDialog } from "@inventory/access-web/Session/Authenticator.component"
import { browserAccountsOpen } from "@inventory/access-web/Session/BrowserAccounts.atoms"
import { BrowserAccountsDialog } from "@inventory/access-web/Session/BrowserAccounts.component"
import { handoffOpen } from "@inventory/access-web/Session/BrowserHandoff.atoms"
import { BrowserHandoffDialog } from "@inventory/access-web/Session/BrowserHandoff.component"
import { changeEmailOpen } from "@inventory/access-web/Session/ChangeEmail.atoms"
import { ChangeEmailDialog } from "@inventory/access-web/Session/ChangeEmail.component"
import { chooseLanguage } from "@inventory/access-web/Session/Language.atoms"
import { passkeysOpen } from "@inventory/access-web/Session/Passkey.atoms"
import { PasskeySettings } from "@inventory/access-web/Session/Passkey.component"
import { readerLanguage, sessionView, signedInAsked, switching } from "@inventory/access-web/Session/Session.atoms"
import { usernameSettingsOpen } from "@inventory/access-web/Session/Username.atoms"
import { UsernameDialog } from "@inventory/access-web/Session/UsernameDialog.component"
import { verifyAddressOpen } from "@inventory/access-web/SignIn/VerifyAddress.atoms"
import { VerifyAddressDialog } from "@inventory/access-web/SignIn/VerifyAddressDialog.component"
import { linkTo, navigate } from "@inventory/ui/Route.browser"
import { theme as themeChoice } from "@inventory/ui/Theme.atoms"
import { Avatar, AvatarFallback } from "@inventory/ui/components/avatar"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from "@inventory/ui/components/dropdown-menu"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar
} from "@inventory/ui/components/sidebar"

import { BrandMark } from "./BrandMark.component.tsx"
import { signInSaid, signOutSaid, switchSaid } from "./Shell.atoms.ts"
import { appPages, languageNames, themes } from "./Shell.data.ts"
import { addressInAnother } from "./Shell.rules.ts"
import type { AppPath } from "./values/AppPath.value.ts"
import { Initials } from "./values/Initials.value.ts"

/**
 * Which organization the person is working in, and their role there. With more than one they switch here: the
 * server changes the session's organization after checking membership, and everything on screen is asked for again.
 */
function OrganizationPicker() {
  const { actor: member, organizations } = useAtomValue(sessionView)
  const switchTo = useAtomSet(switchSaid)
  // Keep the picker locked until the session confirms the chosen organization.
  // decision: 2026-12-01-switching-organization-locks-until-the-session-answers
  const locked = useAtomValue(switching)
  const { isMobile } = useSidebar()
  if (O.isNone(member)) return null
  const actor = member.value
  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild disabled={locked}>
            <SidebarMenuButton
              size="lg"
              disabled={locked}
              tooltip={actor.organizationName}
              aria-label={`${actor.organizationName}, ${roleWords[actor.role]}. Choose an organization`}
            >
              <span className="flex aspect-square size-8 items-center justify-center rounded-lg border bg-background">
                <BrandMark className="size-6" />
              </span>
              <span className="grid flex-1 text-left text-sm leading-tight">
                <span className="truncate font-medium">{actor.organizationName}</span>
                <span className="truncate text-xs text-muted-foreground">{roleWords[actor.role]}</span>
              </span>
              <ChevronsUpDownIcon className="ml-auto" />
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            className="w-(--radix-dropdown-menu-trigger-width) min-w-56"
            align="start"
            side={isMobile ? "bottom" : "right"}
            sideOffset={4}
          >
            <DropdownMenuGroup>
              <DropdownMenuLabel>Organizations</DropdownMenuLabel>
              {A.map(organizations, (organization) => (
                <DropdownMenuItem
                  key={organization.id}
                  disabled={locked}
                  onSelect={() => {
                    if (!locked && organization.id !== actor.organizationId) {
                      navigate(addressInAnother(window.location), { replace: false })
                      // The server checks the membership, so the switch is not shown before it answers: it says
                      // what it is doing, and the pages show their skeletons once it has.
                      switchTo({ id: organization.id, name: organization.name, from: actor.organizationName })
                    }
                  }}
                >
                  <span className="flex-1 truncate">{organization.name}</span>
                  <CheckIcon
                    aria-label={organization.id === actor.organizationId ? "Current" : undefined}
                    className={organization.id === actor.organizationId ? undefined : "invisible"}
                  />
                </DropdownMenuItem>
              ))}
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  )
}

/** Preferences applied from the open account menu. */
function AccountPreferences() {
  const language = useAtomValue(readerLanguage)
  const choose = useAtomSet(chooseLanguage)
  const savingLanguage = useAtomValue(chooseLanguage).waiting
  const sessionPending = useAtomValue(signedInAsked)
  const theme = useAtomValue(themeChoice)
  const setTheme = useAtomSet(themeChoice)
  return (
    <>
      <DropdownMenuGroup>
        <DropdownMenuLabel>Theme</DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={theme}
          onValueChange={(next) => {
            const chosen = A.findFirst(themes, (entry) => entry.value === next)
            if (O.isSome(chosen)) setTheme(chosen.value.value)
          }}
        >
          {A.map(themes, (entry) => (
            // Choosing a theme keeps the menu open, so the person sees the change and can pick again.
            <DropdownMenuRadioItem key={entry.value} value={entry.value} onSelect={(event) => event.preventDefault()}>
              <entry.icon />
              {entry.label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuGroup>
      <DropdownMenuSeparator />
      <DropdownMenuGroup>
        <DropdownMenuLabel>Language</DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={language}
          onValueChange={(value) => {
            const choice = LocaleTag.decodeUnknownOption(value)
            if (O.isSome(choice)) choose(choice.value)
          }}
        >
          {A.map(import.meta.env.DEV ? LocaleTag.literals : Shipped.literals, (tag) => (
            <DropdownMenuRadioItem
              key={tag}
              value={tag}
              lang={tag}
              disabled={savingLanguage || sessionPending}
              onSelect={(event) => event.preventDefault()}
            >
              {languageNames[tag]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuGroup>
    </>
  )
}

/** Additional accounts offered only by a development site. */
function TestAccountChoices({ from }: { readonly from: string }) {
  const { email, features } = useAtomValue(sessionView)
  const signInTo = useAtomSet(signInSaid)
  // The test accounts other than the signed-in one, with the password they share: only while the server offers them.
  const offered = O.flatMap(features, (known) =>
    O.flatMap(known.testAccounts, (accounts) => {
      const others = A.filter(accounts.accounts, (account) => !O.contains(email, account.email))
      return A.isReadonlyArrayEmpty(others) ? O.none() : O.some({ password: accounts.password, others })
    })
  )
  return O.match(offered, {
    onNone: () => null,
    onSome: ({ password, others }) => (
      <>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuLabel>Sign in as a test account</DropdownMenuLabel>
          {A.map(others, (account) => (
            <DropdownMenuItem
              key={Redacted.value(account.email)}
              onSelect={() => {
                signInTo({
                  email: account.email,
                  password,
                  name: account.name,
                  from
                })
              }}
            >
              <UserRoundIcon />
              <span className="grid min-w-0 flex-1 leading-tight">
                <span className="truncate">{account.name}</span>
                <span className="truncate text-xs text-muted-foreground">
                  {A.join(
                    A.map(
                      account.memberships,
                      (membership) => `${roleWords[membership.role]}, ${membership.organizationName}`
                    ),
                    "; "
                  )}
                </span>
              </span>
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </>
    )
  })
}

/** Which of the optional sign-in settings this site offers. */
const offersOf = (features: O.Option<SignInFeatures>) => ({
  authenticator: O.exists(features, (site) => O.contains(site.authenticator, true)),
  passkeys: O.exists(features, (site) => O.contains(site.passkey, true)),
  emailCode: O.exists(features, (site) => O.contains(site.emailCode, true))
})

/** The signed-in person's name and address. */
type UserMenuWhoProps = { readonly name: string; readonly email: O.Option<AccountEmail> }

/** The signed-in person as the menu shows them: initials, name and address. */
function UserMenuWho({ name, email }: UserMenuWhoProps) {
  return (
    <>
      <Avatar>
        <AvatarFallback>
          {O.match(Initials.decodeOption(name), { onNone: () => null, onSome: (initials) => initials })}
        </AvatarFallback>
      </Avatar>
      <span className="grid flex-1 text-left text-sm leading-tight">
        <span className="truncate font-medium">{name}</span>
        <span className="truncate text-xs text-muted-foreground">
          {O.match(email, { onNone: () => null, onSome: Redacted.value })}
        </span>
      </span>
    </>
  )
}

/** Which optional sign-in settings the site offers. */
type UserMenuSettingsProps = { readonly offers: ReturnType<typeof offersOf> }

/** The menu's sign-in settings, each opening its dialog, the optional ones only where the site offers them. */
function UserMenuSettings({ offers }: UserMenuSettingsProps) {
  const openAuthenticator = useAtomSet(authenticatorOpen)
  const openPasskeys = useAtomSet(passkeysOpen)
  const openAccounts = useAtomSet(browserAccountsOpen)
  const openHandoff = useAtomSet(handoffOpen)
  const openUsername = useAtomSet(usernameSettingsOpen)
  return (
    <>
      {offers.authenticator ? (
        <DropdownMenuItem onSelect={() => openAuthenticator(true)}>Authenticator app</DropdownMenuItem>
      ) : null}
      {offers.passkeys ? <DropdownMenuItem onSelect={() => openPasskeys(true)}>Passkeys</DropdownMenuItem> : null}
      <DropdownMenuItem onSelect={() => openAccounts(true)}>Accounts on this browser</DropdownMenuItem>
      <DropdownMenuItem onSelect={() => openHandoff(true)}>Sign in on another browser</DropdownMenuItem>
      <DropdownMenuItem onSelect={() => openUsername(true)}>Sign-in username</DropdownMenuItem>
      {offers.emailCode ? <UserMenuEmailSettings /> : null}
    </>
  )
}

/** The menu's email settings, offered where the site sends sign-in codes by email: verify it, or change it. */
function UserMenuEmailSettings() {
  const openVerify = useAtomSet(verifyAddressOpen)
  const openChangeEmail = useAtomSet(changeEmailOpen)
  return (
    <>
      <DropdownMenuItem onSelect={() => openVerify(true)}>Verify email</DropdownMenuItem>
      <DropdownMenuItem onSelect={() => openChangeEmail(true)}>Email address</DropdownMenuItem>
    </>
  )
}

/** The member the settings are for, the site's sign-in features and which of them it offers. */
type UserMenuDialogsProps = {
  readonly member: string
  readonly features: O.Option<SignInFeatures>
  readonly offers: ReturnType<typeof offersOf>
}

/** The dialogs the menu's settings open, the optional ones only where the site offers them. */
function UserMenuDialogs({ member, features, offers }: UserMenuDialogsProps) {
  return (
    <>
      <BrowserAccountsDialog />
      <BrowserHandoffDialog />
      <UsernameDialog />
      {offers.emailCode ? <VerifyAddressDialog /> : null}
      {offers.emailCode ? <ChangeEmailDialog /> : null}
      {offers.passkeys ? <PasskeySettings key={member} member={member} /> : null}
      {offers.authenticator ? <AuthenticatorDialog key={member} features={features} /> : null}
    </>
  )
}

/** The signed-in person, their language and theme, and the accounts this build offers. */
function UserMenu() {
  const { actor: member, email, features } = useAtomValue(sessionView)
  const leave = useAtomSet(signOutSaid)
  const offers = offersOf(features)
  const { isMobile } = useSidebar()
  if (O.isNone(member)) return null
  const actor = member.value
  const who = <UserMenuWho name={actor.name} email={email} />
  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton
              size="lg"
              tooltip={actor.name}
              aria-label={`${actor.name}. Theme and sign out`}
              aria-description="Choose your language."
            >
              {who}
              <ChevronsUpDownIcon className="ml-auto" />
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            className="w-(--radix-dropdown-menu-trigger-width) min-w-56"
            side={isMobile ? "bottom" : "right"}
            align="end"
            sideOffset={4}
          >
            <DropdownMenuLabel>
              <span className="flex items-center gap-2 font-normal">{who}</span>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <AccountPreferences />
            <TestAccountChoices from={actor.name} />
            <DropdownMenuSeparator />
            <UserMenuSettings offers={offers} />
            <DropdownMenuItem onSelect={() => leave()}>
              <LogOutIcon />
              Sign out of all accounts on this browser
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <UserMenuDialogs member={actor.id} features={features} offers={offers} />
      </SidebarMenuItem>
    </SidebarMenu>
  )
}

/**
 * The current workspace path used to select the active sidebar link.
 *
 * @category models
 */
export type AppSidebarProps = { readonly current: AppPath }

/**
 * The app's sidebar: the organization at the top, the pages, and the signed-in person at the foot. It folds to a
 * strip of icons (the rail, the header's button or Ctrl+B) and is a drawer on a phone.
 *
 * @category constructors
 */
export function AppSidebar(props: AppSidebarProps) {
  const { isMobile, setOpenMobile } = useSidebar()
  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <OrganizationPicker />
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Pages</SidebarGroupLabel>
          <nav aria-label="Pages">
            <SidebarMenu>
              {A.map(appPages, (page) => (
                <SidebarMenuItem key={page.path}>
                  <SidebarMenuButton
                    asChild
                    isActive={page.path === props.current}
                    tooltip={page.label}
                    // In the phone's drawer a link is a finger's height, like every other control there.
                    size={isMobile ? "lg" : "default"}
                  >
                    <a
                      aria-current={page.path === props.current ? "page" : undefined}
                      // On a phone the sidebar is a drawer over the page: going somewhere closes it.
                      {...linkTo(
                        page.path,
                        O.some(() => setOpenMobile(false))
                      )}
                    >
                      <page.icon />
                      <span>{page.label}</span>
                    </a>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </nav>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        <UserMenu />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}
