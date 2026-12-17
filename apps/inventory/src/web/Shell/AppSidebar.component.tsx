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

import { CheckIcon, ChevronsUpDownIcon, LogOutIcon, SettingsIcon } from "lucide-react"

import { LocaleTag, Shipped } from "@beep/locale/LocaleTag"

import type { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import { roleWords } from "@inventory/access-web/Access.data"
import { chooseLanguage } from "@inventory/access-web/Session/Language.atoms"
import { readerLanguage, sessionView, signedInAsked, switching } from "@inventory/access-web/Session/Session.atoms"
import { settingsLabels } from "@inventory/access-web/Session/Settings.atoms"
import { purchasingAvailable } from "@inventory/client/Purchasing.atoms"
import { linkTo, navigate } from "@inventory/ui/Route.browser"
import { theme as themeChoice } from "@inventory/ui/Theme.atoms"
import { Avatar, AvatarFallback } from "@inventory/ui/components/avatar"
import {
  Menu,
  MenuContent,
  MenuGroup,
  MenuGroupLabel,
  MenuItem,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuTrigger
} from "@inventory/ui/components/menu"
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

import { purchasingPages, settingsPages } from "./Pages.data.ts"
import { pageLabel, qualificationView, signOutSaid, switchSaid } from "./Shell.atoms.ts"
import { languageNames, themes } from "./Shell.data.ts"
import { addressInAnother, offeredPages } from "./Shell.rules.ts"
import { AppPath } from "./values/AppPath.value.ts"
import { Initials } from "./values/Initials.value.ts"

/**
 * Which organization the person is working in, and their role there. With more than one they switch here: the
 * server changes the session's organization after checking membership, and everything on screen is asked for again.
 */
function OrganizationPicker() {
  const say = useAtomValue(settingsLabels)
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
        <Menu>
          <MenuTrigger
            disabled={locked}
            render={
              <SidebarMenuButton
                size="lg"
                disabled={locked}
                tooltip={actor.organizationName}
                aria-label={`${actor.organizationName}, ${say(roleWords[actor.role])}. ${say("ChooseOrganization")}`}
              />
            }
          >
            <span className="flex aspect-square size-8 items-center justify-center rounded-lg border bg-background">
              {O.match(Initials.decodeOption(actor.organizationName), {
                onNone: () => null,
                onSome: (initials) => <bdi>{initials}</bdi>
              })}
            </span>
            <span className="grid flex-1 text-left text-sm leading-tight">
              <span className="truncate font-medium">{actor.organizationName}</span>
              <span className="truncate text-xs text-muted-foreground">{say(roleWords[actor.role])}</span>
            </span>
            <ChevronsUpDownIcon className="ml-auto" />
          </MenuTrigger>
          <MenuContent
            className="w-(--anchor-width) min-w-56"
            align="start"
            side={isMobile ? "bottom" : "right"}
            sideOffset={4}
          >
            <MenuGroup>
              <MenuGroupLabel>{say("Organizations")}</MenuGroupLabel>
              {A.map(organizations, (organization) => (
                <MenuItem
                  key={organization.id}
                  className="min-h-11"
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
                    aria-label={organization.id === actor.organizationId ? say("CurrentOrganization") : undefined}
                    className={organization.id === actor.organizationId ? undefined : "invisible"}
                  />
                </MenuItem>
              ))}
            </MenuGroup>
          </MenuContent>
        </Menu>
      </SidebarMenuItem>
    </SidebarMenu>
  )
}

/** Preferences applied from the open account menu. */
function AccountPreferences() {
  const say = useAtomValue(settingsLabels)
  const language = useAtomValue(readerLanguage)
  const choose = useAtomSet(chooseLanguage)
  const savingLanguage = useAtomValue(chooseLanguage).waiting
  const sessionPending = useAtomValue(signedInAsked)
  const theme = useAtomValue(themeChoice)
  const setTheme = useAtomSet(themeChoice)
  return (
    <>
      <MenuGroup>
        <MenuGroupLabel>{say("Theme")}</MenuGroupLabel>
        <MenuRadioGroup
          value={theme}
          onValueChange={(next) => {
            const chosen = A.findFirst(themes, (entry) => entry.value === next)
            if (O.isSome(chosen)) setTheme(chosen.value.value)
          }}
        >
          {A.map(themes, (entry) => (
            // Choosing a theme keeps the menu open, so the person sees the change and can pick again.
            <MenuRadioItem className="min-h-11" key={entry.value} value={entry.value} closeOnSelect={false}>
              <entry.icon />
              {say(entry.value)}
            </MenuRadioItem>
          ))}
        </MenuRadioGroup>
      </MenuGroup>
      <MenuSeparator />
      <MenuGroup>
        <MenuGroupLabel>{say("Language")}</MenuGroupLabel>
        <MenuRadioGroup
          value={language}
          onValueChange={(value) => {
            const choice = LocaleTag.decodeUnknownOption(value)
            if (O.isSome(choice)) choose(choice.value)
          }}
        >
          {A.map(import.meta.env.DEV ? LocaleTag.literals : Shipped.literals, (tag) => (
            <MenuRadioItem
              className="min-h-11"
              key={tag}
              value={tag}
              lang={tag}
              disabled={savingLanguage || sessionPending}
              closeOnSelect={false}
            >
              {languageNames[tag]}
            </MenuRadioItem>
          ))}
        </MenuRadioGroup>
      </MenuGroup>
    </>
  )
}

/** The signed-in person's name and address. */
type UserMenuWhoProps = { readonly name: string; readonly email: O.Option<AccountEmail> }

/** The signed-in person as the menu shows them: initials, name and address. */
function UserMenuWho({ name, email }: UserMenuWhoProps) {
  return (
    <>
      <Avatar aria-hidden="true">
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

/** The signed-in person, their language and theme, and the accounts this build offers. */
function UserMenu() {
  const { actor: member, email } = useAtomValue(sessionView)
  const say = useAtomValue(settingsLabels)
  const leave = useAtomSet(signOutSaid)
  const { isMobile } = useSidebar()
  if (O.isNone(member)) return null
  const actor = member.value
  const who = <UserMenuWho name={actor.name} email={email} />
  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <Menu>
          <MenuTrigger
            render={<SidebarMenuButton size="lg" tooltip={actor.name} aria-label={`${actor.name}. ${say("Menu")}`} />}
          >
            {who}
            <ChevronsUpDownIcon className="ml-auto" />
          </MenuTrigger>
          <MenuContent
            className="w-(--anchor-width) min-w-56"
            side={isMobile ? "bottom" : "right"}
            align="end"
            sideOffset={4}
          >
            {/* The person's name heads everything in the menu, so it labels one group around all of it. */}
            <MenuGroup>
              <MenuGroupLabel>
                <span className="flex items-center gap-2 font-normal">{who}</span>
              </MenuGroupLabel>
              <MenuSeparator />
              <AccountPreferences />
              <MenuSeparator />
              <MenuItem className="min-h-11" onSelect={() => navigate(settingsPages[0].path, { replace: false })}>
                <SettingsIcon />
                {say("Settings")}
              </MenuItem>
              <MenuItem className="min-h-11" onSelect={() => leave()}>
                <LogOutIcon />
                {say("SignOut")}
              </MenuItem>
            </MenuGroup>
          </MenuContent>
        </Menu>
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

/** Keep one exercise mounted while the member moves between its pages. */
function SupplierQualification(props: AppSidebarProps) {
  const available = useAtomValue(purchasingAvailable)
  const view = useAtomValue(qualificationView)
  const { isMobile, setOpenMobile } = useSidebar()
  if (!available) return null
  const inside = AppPath.is["/qualification"](props.current)
  const close = () => setOpenMobile(false)
  return (
    <SidebarGroup>
      <SidebarGroupLabel>Supplier qualification</SidebarGroupLabel>
      <nav aria-label="Supplier qualification">
        <SidebarMenu>
          {A.map(purchasingPages, (page) => {
            const active = inside && page.hash === view.page.hash
            const hash = `${page.hash}/${view.selected}`
            const link = inside ? { href: hash, onClick: close } : linkTo(`/qualification${hash}`, O.some(close))
            return (
              <SidebarMenuItem key={page.hash}>
                <SidebarMenuButton
                  isActive={active}
                  tooltip={page.label}
                  size={isMobile ? "lg" : "default"}
                  render={<a {...link} aria-current={active ? "page" : undefined} aria-label={page.label} />}
                >
                  <page.icon />
                  <span>{page.label}</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            )
          })}
        </SidebarMenu>
      </nav>
    </SidebarGroup>
  )
}

/**
 * The app's sidebar: the organization at the top, the pages, and the signed-in person at the foot. It folds to a
 * strip of icons (the rail, the header's button or Ctrl+B) and is a drawer on a phone.
 *
 * @category constructors
 */
export function AppSidebar(props: AppSidebarProps) {
  const label = useAtomValue(pageLabel)
  const { isMobile, setOpenMobile } = useSidebar()
  const { actor } = useAtomValue(sessionView)
  // Only the pages offered to the member's role: an admin's page is not listed for a viewer or an editor.
  const pages = O.map(actor, (member) => member.role).pipe(offeredPages)
  return (
    <>
      <Sidebar collapsible="icon">
        <SidebarHeader>
          <OrganizationPicker />
        </SidebarHeader>
        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupLabel>Pages</SidebarGroupLabel>
            <nav aria-label="Pages">
              <SidebarMenu>
                {A.map(pages, (page) => (
                  <SidebarMenuItem key={page.path}>
                    <SidebarMenuButton
                      isActive={page.path === props.current}
                      tooltip={label(page)}
                      // In the phone's drawer a link is a finger's height, like every other control there.
                      size={isMobile ? "lg" : "default"}
                      render={
                        <a
                          aria-current={page.path === props.current ? "page" : undefined}
                          // On a phone the sidebar is a drawer over the page: going somewhere closes it.
                          {...linkTo(
                            page.path,
                            O.some(() => setOpenMobile(false))
                          )}
                        />
                      }
                    >
                      <page.icon />
                      <span>{label(page)}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </nav>
          </SidebarGroup>
          <SupplierQualification current={props.current} />
        </SidebarContent>
        <SidebarFooter>
          <UserMenu />
        </SidebarFooter>
        <SidebarRail />
      </Sidebar>
    </>
  )
}
