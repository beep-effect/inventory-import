/**
 * The signed-in sidebar, with the organization switcher, page links and account menu.
 * The one thing a reader must not break: switching organizations drops the old organization's import and filters.
 *
 * @packageDocumentation
 */

import { useAtomSet, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as Str from "effect/String"
import * as Atom from "effect/reactivity/Atom"

import type { LucideIcon } from "lucide-react"
import {
  CheckIcon,
  ChevronsUpDownIcon,
  HistoryIcon,
  LogOutIcon,
  MonitorIcon,
  MoonIcon,
  SunIcon,
  TableIcon,
  UploadIcon,
  UserRoundIcon,
  UsersIcon
} from "lucide-react"
import { toast } from "sonner"

import { LocaleTag, Shipped, readerTags } from "@beep/locale/LocaleTag"

import type { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import { chooseLanguage } from "@inventory/access-web/Session/Language.atoms"
import {
  readerLanguage,
  sessionView,
  signedInAsked,
  switchOrganization,
  switching
} from "@inventory/access-web/Session/Session.atoms"
import { signInAs, signOut } from "@inventory/access-web/Session/Session.browser"
import { toastCause, toastError } from "@inventory/client/Toast.browser"
import { linkTo, navigate } from "@inventory/ui/Route.browser"
import type { Theme } from "@inventory/ui/Theme.atoms"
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

import type { AppPath } from "@/Workspace.component"

import { BrandMark } from "./BrandMark.component.tsx"

/** A page the sidebar links to. `path` is its address; `icon` is all that shows when the sidebar is collapsed. */
export type AppPage = { readonly path: AppPath; readonly label: string; readonly icon: LucideIcon }

/** The app's pages, in the order the sidebar lists them. */
export const appPages: ReadonlyArray<AppPage> = [
  { path: "/", label: "Import", icon: UploadIcon },
  { path: "/items", label: "Items", icon: TableIcon },
  { path: "/activity", label: "Activity", icon: HistoryIcon },
  { path: "/people", label: "People", icon: UsersIcon }
]

/** The initials displayed for a name: the original first-letter, two-character and uppercase rules. */
const Initials = S.String.pipe(
  S.decodeTo(S.String, {
    decode: SchemaGetter.transform((name: string) =>
      pipe(
        Str.split(name, /\s+/),
        A.map((word) => Str.at(word, 0)),
        A.getSomes,
        A.join(""),
        Str.takeLeft(2)
      )
    ),
    encode: SchemaGetter.passthrough()
  }),
  S.decodeTo(S.String, { decode: SchemaGetter.toUpperCase(), encode: SchemaGetter.passthrough() }),
  S.annotate({ description: "The two initials shown in the signed-in person's avatar" })
)

const roleWords = { admin: "Admin", editor: "Editor", viewer: "Viewer" } as const

const themes: ReadonlyArray<{ readonly value: Theme; readonly label: string; readonly icon: LucideIcon }> = [
  { value: "Light", label: "Light", icon: SunIcon },
  { value: "Dark", label: "Dark", icon: MoonIcon },
  { value: "System", label: "System", icon: MonitorIcon }
]

/**
 * Where the page goes as the person switches organization. An import belongs to the organization being left: its address
 * would open on "not found", so the page goes back to the first screen. A search, a filter or a page of a table is of
 * that organization's too: the address keeps its page alone.
 *
 * @example addressInAnother({ pathname: "/items", search: "?search=oak" }) // "/items"
 */
export const addressInAnother = (at: { readonly pathname: string; readonly search: string }): string =>
  new URLSearchParams(at.search).has("import") ? "/" : at.pathname

/**
 * A switch of organization, said as it happens: a toast while the server checks the membership, gone when it has
 * answered, and the reason when the person is still in the organization they were in.
 */
const switchSaid = Atom.fn(
  Effect.fnUntraced(function* (
    target: { readonly id: string; readonly name: string; readonly from: string },
    get: Atom.FnContext
  ): Effect.fn.Return<void, never> {
    const switching = toast.loading(`Switching to ${target.name}`)
    const exit = yield* Effect.exit(get.setResult(switchOrganization, target.id))
    toast.dismiss(switching)
    if (Exit.isFailure(exit)) toastCause(exit.cause, { lead: O.some(`Still in ${target.from}.`) })
  })
)

/** Signing in as another test account, said as it happens. When it works the page reloads, so only a refusal is said. */
const signInSaid = Atom.fn(
  (target: {
    readonly email: AccountEmail
    readonly password: string
    readonly name: string
    readonly from: string
  }) => {
    const switching = toast.loading(`Signing in as ${target.name}`)
    return signInAs({ email: target.email, password: Redacted.make(target.password) }).pipe(
      Effect.catch((refused) =>
        Effect.sync(() => {
          toast.dismiss(switching)
          toastError(refused, { lead: O.some(`Still signed in as ${target.from}.`) })
        })
      )
    )
  }
)

/** Signing out; a refusal is said, and the person stays signed in. */
const signOutSaid = Atom.fn(() =>
  signOut.pipe(
    Effect.catch((refused) => Effect.sync(() => toastError(refused, { lead: O.some("You are still signed in.") })))
  )
)

/**
 * Which organization the person is working in, and their role there. With more than one they switch here: the
 * server changes the session's organization after checking membership, and everything on screen is asked for again.
 */
function OrganizationPicker() {
  const { actor: member, organizations } = useAtomValue(sessionView)
  const switchTo = useAtomSet(switchSaid)
  // Locked from the press until the session answers for the organization chosen (Benjamin, 2026-12-01).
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

const languageNames = {
  en: "English",
  es: "Español",
  [readerTags.mexicanSpanish]: "Español (México)",
  [readerTags.preview]: readerTags.preview
} satisfies Record<LocaleTag, string>

/** The signed-in person, their language and theme, and the accounts this build offers. */
function UserMenu() {
  const language = useAtomValue(readerLanguage)
  const choose = useAtomSet(chooseLanguage)
  const savingLanguage = useAtomValue(chooseLanguage).waiting
  const sessionPending = useAtomValue(signedInAsked)
  const { actor: member, email, features } = useAtomValue(sessionView)
  const theme = useAtomValue(themeChoice)
  const setTheme = useAtomSet(themeChoice)
  const signInTo = useAtomSet(signInSaid)
  const leave = useAtomSet(signOutSaid)
  const { isMobile } = useSidebar()
  if (O.isNone(member)) return null
  const actor = member.value
  // The test accounts other than the signed-in one, with the password they share: only while the server offers them.
  const offered = O.flatMap(features, (known) =>
    O.flatMap(known.testAccounts, (accounts) => {
      const others = A.filter(accounts.accounts, (account) => !O.contains(email, account.email))
      return A.isReadonlyArrayEmpty(others) ? O.none() : O.some({ password: accounts.password, others })
    })
  )
  const who = (
    <>
      <Avatar>
        <AvatarFallback>
          {O.match(S.decodeOption(Initials)(actor.name), { onNone: () => null, onSome: (initials) => initials })}
        </AvatarFallback>
      </Avatar>
      <span className="grid flex-1 text-left text-sm leading-tight">
        <span className="truncate font-medium">{actor.name}</span>
        <span className="truncate text-xs text-muted-foreground">
          {O.match(email, { onNone: () => null, onSome: Redacted.value })}
        </span>
      </span>
    </>
  )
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
                  <DropdownMenuRadioItem
                    key={entry.value}
                    value={entry.value}
                    onSelect={(event) => event.preventDefault()}
                  >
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
                  const choice = S.decodeUnknownOption(LocaleTag)(value)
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
            {O.match(offered, {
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
                            from: actor.name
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
            })}
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => leave()}>
              <LogOutIcon />
              Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  )
}

/**
 * The app's sidebar: the organization at the top, the pages, and the signed-in person at the foot. It folds to a
 * strip of icons (the rail, the header's button or Ctrl+B) and is a drawer on a phone.
 */
export function AppSidebar(props: { readonly current: AppPath }) {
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
