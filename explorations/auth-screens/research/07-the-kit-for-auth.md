---
type: Research
title: What our kit offers for auth screens, and what is missing
description: A reading on 2026-12-16 (main at 42adec8bc8) of the kit, the form layer, the lints and ui-sdk's installed docs against the 21 parts an auth surface needs, each with where it is, who uses it, what ui-sdk gives, what better-auth-ui's shadcn components do, and what must be built and where.
---

# What our kit offers for auth screens, and what is missing

Date: 2026-12-16. This is research for the `auth-screens` packet. Nobody wrote app code. The request it serves is
in [CAPTURE.md](../CAPTURE.md).

## What was read, and how

| Source | Where | How much |
| --- | --- | --- |
| The kit | [packages/foundation/ui-system/ui/src](../../../packages/foundation/ui-system/ui/src) | every export list of `components/`; `otp-input`, `input`, `input-group`, `field`, `avatar`, `item`, `empty`, `skeleton`, `progress` read whole |
| The form layer | [Form.component.tsx](../../../packages/foundation/ui-system/form/src/Form.component.tsx), [ScalarForm.browser.ts](../../../packages/foundation/ui-system/form/src/ScalarForm.browser.ts) | both read whole; `Form.rules.ts` and `Form.runtime.ts` not read whole |
| The tables | [HeldTable.component.tsx](../../../packages/foundation/ui-system/data-table/src/HeldTable.component.tsx), [Clock.atoms.ts](../../../packages/foundation/ui-system/data-table/src/Clock.atoms.ts), [Timer.atoms.ts](../../../packages/foundation/ui-system/data-table/src/Timer.atoms.ts) | the props and the two atoms files; the rest of `data-table/src` not read |
| The rules | [docs/kit.md](../../../docs/kit.md), [docs/ui.md](../../../docs/ui.md), [docs/patterns.md](../../../docs/patterns.md) section 8, [docs/standards/forms.md](../../../docs/standards/forms.md), [docs/standards/building-screens.md](../../../docs/standards/building-screens.md) | kit.md and ui.md whole |
| The lints | [.oxlintrc.shadcn.jsonc](../../../.oxlintrc.shadcn.jsonc), [.oxlintrc.web.jsonc](../../../.oxlintrc.web.jsonc), [.oxlintrc.atoms.jsonc](../../../.oxlintrc.atoms.jsonc), [.oxlintrc.kit.json](../../../packages/foundation/ui-system/ui/.oxlintrc.kit.json) | whole, and run on a probe file (below) |
| The auth screens | [packages/access/web/src](../../../packages/access/web/src) (9821 lines) | the files named in the tables below |
| ui-sdk, installed | `node_modules/@ui-sdk/react/docs/llms.txt` (1917 lines, whole), the component pages named below, `node_modules/@ui-sdk/core/skills/ui-sdk/SKILL.md` and its three references (whole), `node_modules/@ui-sdk/core/docs/core.md` (the sections cited) | version `0.1.0-beta.24` ([package.json](../../../package.json) lines 137-138) |
| better-auth-ui | `examples/start-shadcn-example/src/components/auth` in the clone (159 files, 30055 lines), HEAD 11c508b | the files named below; `packages/effect-ui` and `examples/effectcn-example` not read |

Nothing here was seen on screen. No dev server was running, and no screenshot was taken. `bun run check` was not
run. The lints were run by hand on one probe file kept outside the repository.

## The short answer

- The kit already holds most of the plain parts: `Card`, `Field`, `Item`, `Empty`, `Skeleton`, `Avatar`,
  `AlertDialog`, `Dialog`, `Tabs`, `Menu`, `Select`, `Checkbox`, `Badge`, `Stepper`, `FileUpload`, `OTPInput`.
- The auth screens use few of them. `OTPInput`, `Tabs`, `Avatar` with an image, `Empty` and `InputGroup` have no
  consumer in `packages/access/web/src`. The package draws no icon at all.
- Five parts exist nowhere, in our code or in ui-sdk: a QR code, a copy button, a countdown, a typed confirmation
  and a strength rule. Each is a new small build.
- Three ui-sdk components that auth needs have no kit wrapper yet: Password Input, Meter and Image Cropper.
- The app has no settings page. Account settings are seven menu items that each open a dialog
  ([AppSidebar.component.tsx](../../../apps/inventory/src/web/Shell/AppSidebar.component.tsx) lines 283-299;
  [Pages.data.ts](../../../apps/inventory/src/web/Shell/Pages.data.ts) lines 35-39 lists five pages, none for
  settings).
- better-auth-ui's shadcn components cannot be copied as written. They hold state in React hooks (119 `useState` calls and
  51 `useEffect` calls in the 159 files; corrected by [report 09](09-claims-checked.md) from 181 and 89, which
  counted import lines too), use palette colours and hex fills, a raw file input and three libraries we do
  not have (`input-otp`, `uqr`, `bowser`). Their layout and their order of parts are what is worth porting.

## How the kit is built, and what adding a component costs

The kit is `@inventory/ui`: wrappers on ui-sdk parts, one file per ui-sdk entry
([docs/kit.md](../../../docs/kit.md) lines 418-420).

| Step | Rule | Where |
| --- | --- | --- |
| Look first | "Look in the kit first"; a new wrapper is the third choice, after the kit and a named reference | kit.md lines 433-434; [building-screens.md](../../../docs/standards/building-screens.md) lines 10-16 |
| The file | `src/components/<name>.tsx`, named for ui-sdk's entry | kit.md lines 436-457 |
| The part | `styledPart(host)(part)` joins a ui-sdk part to its class list | [StyledPart.rules.ts](../../../packages/foundation/ui-system/ui/src/StyledPart.rules.ts) lines 34-43 |
| The classes | one row per part in a `*Parts.data.ts` table, for example the OTP rows | [ControlParts.data.ts](../../../packages/foundation/ui-system/ui/src/components/ControlParts.data.ts) lines 275-282 |
| The props | `Omit<React.ComponentProps<typeof XPart>, "className"> & { readonly className?: string }`; never pass `data-slot` to a ui-sdk part, use `data-name` | kit.md lines 436-457 |
| The export | one exact key in the kit's `package.json` (`"./components/otp-input"` is line 71) | [package.json](../../../packages/foundation/ui-system/ui/package.json) |
| The test | every part round-trips in one test | [KitParts.test.ts](../../../packages/foundation/ui-system/ui/test/KitParts.test.ts) line 40 |
| The laws | `readonly`, dual, no assertion, no Promise; "Never add it to a ledger" | kit.md lines 459-465 |
| State | "State is atoms, in the kit too" | kit.md lines 466-470 |
| A dependency | "A new dependency is a decision" | kit.md lines 478-479 |

A piece that is ours, not a wrapper, sits beside the wrappers as `src/<Name>.component.tsx`. The ones there today:
`PageHeader`, `StatusPill`, `ReadFailed`, `NotSet`, `ReferenceLine`, `Code`, `ProposedValue`, `AgentRun`, `Views`,
`TableSkeleton`, `TablePageSkeleton`, `StepsSkeleton`, `ThemeToggle`, `ListTable`. A QR code or a copy button would
be a piece of this kind, since ui-sdk has no entry to name the file for.

A screen imports only from `@inventory/ui/components/*`, never from ui-sdk. Two files are excepted by name
(kit.md lines 471-474). Which check enforces this was not found: not checked.

## How ui-sdk state meets our atoms

| Subject | What ui-sdk does | What we do | Evidence |
| --- | --- | --- | --- |
| A controlled part | `value` / `onValueChange`, `open` / `onOpenChange` on every stateful part | The atom holds the value: `const [open, setOpen] = useAtom(authenticatorOpen)`, then `<Dialog open={open} onOpenChange={setOpen}>` | `llms.txt` lines 293-321; [Authenticator.component.tsx](../../../packages/access/web/src/Session/Authenticator.component.tsx) lines 197-215 |
| Why a value changed | every change carries `reason`, `event`, `source` (which may be `agent`) and `cancel()` | Usable as is; an atom's setter can read them | `llms.txt` lines 323-369 |
| A controller | docs make it with `useState(() => createXController())` | Made at module scope or inside an atom; `useState` is refused | `llms.txt` lines 565 and 601; kit.md lines 466-470 |
| Following the page | docs use `useEffect` | A ref callback, held by `refs:check` | kit.md lines 466-470 |
| State of one instance in the kit | not ui-sdk's concern | `Atom.family` keyed by `React.useId()` | [stepper.tsx](../../../packages/foundation/ui-system/ui/src/components/stepper.tsx) lines 283-293 |
| Our own primitive | `definePrimitive` in core, `createParts` in React | Already done twice in the kit | [sortable.tsx](../../../packages/foundation/ui-system/ui/src/components/sortable.tsx) lines 82 and 160; [message-scroller.tsx](../../../packages/foundation/ui-system/ui/src/components/message-scroller.tsx) lines 27 and 83 |
| ui-sdk's own hooks, inside its parts | each part runs its machine with hooks inside `node_modules` | Not our code, so no lint reads it. This is how `PasswordInput` shows and hides with no atom of ours | `llms.txt` lines 1483-1600 |
| ui-sdk hooks we may not call | `useAsyncOptions`, `usePreference`, `useShortcut`, `useShortcutHint` | Refused by name | [.oxlintrc.atoms.jsonc](../../../.oxlintrc.atoms.jsonc) lines 46-60 |
| ui-sdk hooks we may call | `usePrimitive`, `usePart`, `createParts` | Not on the banned list | same file, lines 46-156 |
| Pending on a button | `onClick` returns a Promise and the button shows pending | Not usable: our code may not make a Promise | `components/button.md` lines 38-51; kit.md lines 459-465 |
| Pending on a confirm | `AlertDialogClose action` returns a Promise and keeps the dialog open | Same conflict. Ours closes and the atom reports | `components/alert-dialog.md` line 387 on |
| Confirm from anywhere | `confirm()` plus one `OverlayHost` | Nobody uses either today (grep empty) | `components/alert-dialog.md` lines 465-499 |

Two of our documents disagree on the kit. [docs/ui.md](../../../docs/ui.md) line 91 says the vendored kit "keeps its
own" hooks. kit.md lines 466-470 and [.oxlintrc.kit.json](../../../packages/foundation/ui-system/ui/.oxlintrc.kit.json)
say the atoms rule reads the kit's `src/components` and `src/hooks` whole. The lint file is what runs, so a new kit
component for auth is held to atoms.

## Forms: the two paths

| Path | What it is | Used in auth by | Evidence |
| --- | --- | --- | --- |
| `@inventory/form` | TanStack Form 1.33.6 behind our fields: `FormTextField` (type text, email, password, date), `FormLongTextField`, `FormChoiceField`, `FormSwitchField`, `FormProblem`, `FormSubmitButton` | sign-in and sign-up ([SignInForms.component.tsx](../../../packages/access/web/src/SignIn/SignInForms.component.tsx) lines 133-136 and 185-188) | [Form.component.tsx](../../../packages/foundation/ui-system/form/src/Form.component.tsx) lines 62-75, 88-113, 164-201, 214-230, 247-271, 292-301 |
| Native form | A plain `<form>` with named boxes and browser validation, read once on submit by `readScalarForm(shape)` | 8 files of `packages/access/web/src`, among them the email code and the authenticator dialogs | [ScalarForm.browser.ts](../../../packages/foundation/ui-system/form/src/ScalarForm.browser.ts) lines 16-33; [forms.md](../../../docs/standards/forms.md) lines 10-22 |

Facts the plan needs:

- The form layer has no password field with show and hide, no one-time-code field and no checkbox field.
  `FormTextField` with `type="password"` is a plain box.
- Native validation stays for the small dialogs, by a recorded decision:
  [2026-12-09-change-email-keeps-native-validation](../../ideal-architecture/decisions/2026-12-09-change-email-keeps-native-validation.md).
- ui-sdk's `PasswordInput` and `OTPInput` both take `name` and `required` and join a native form. A partial code
  reports `tooShort` (`components/otp-input.md` lines 309-383). So both work with `readScalarForm` without a new
  form field. Not tried in the running app.
- A server error is shown with `Field invalid` and `FieldError match` (`components/field.md` lines 198-211). Our
  [field.tsx](../../../packages/foundation/ui-system/ui/src/components/field.tsx) lines 176-221 already passes
  `match` and takes `errors`.
- `FieldControl` is not for text boxes: "agents can't see or change it"
  (`node_modules/@ui-sdk/core/skills/ui-sdk/references/build-interface.md` line 86).
- Only `Form.component.tsx` may read TanStack's store ([.oxlintrc.atoms.jsonc](../../../.oxlintrc.atoms.jsonc)
  lines 66-74). A new bound field belongs in that file or in `@inventory/form`, not in a screen.
- better-auth-ui uses the same library (`createFormHook`, `form.AppField` in its `auth-form.tsx`). Its field
  layouts map onto ours. Its hooks around them do not.

## The lints and laws that will refuse things

| Check | What it refuses | Where it reads |
| --- | --- | --- |
| `@shadcn/lint` | restyling a kit component beyond layout classes, raw colours, arbitrary values, inline styles, classes built at run time, unknown classes; it reads every string | [.oxlintrc.shadcn.jsonc](../../../.oxlintrc.shadcn.jsonc); four rules are off in the kit's `components` folder, raw colours and unknown classes still fail there |
| `react/forbid-elements` | `button`, `input`, `select`, `textarea`, `label`, the table parts, `hr`, `progress`, `dialog`, `details`, `fieldset`, `kbd` | [.oxlintrc.web.jsonc](../../../.oxlintrc.web.jsonc) lines 36-118 |
| The atoms rule | `useEffect`, `useLayoutEffect`, `useInsertionEffect`, `useState`, `useReducer`, `useMemo`, `useCallback`, `useContext`, `useSyncExternalStore`, `useImperativeHandle`, `use`, `useOptimistic`, `useActionState`, `useFormStatus`, `useFormState`; TanStack store and query hooks | [.oxlintrc.atoms.jsonc](../../../.oxlintrc.atoms.jsonc) lines 79-156; screens through [packages/access/web/.oxlintrc.json](../../../packages/access/web/.oxlintrc.json), the kit through `.oxlintrc.kit.json` |
| `refs:check` | a `ref` that is not a DOM ref or a stable callback | [docs/ui.md](../../../docs/ui.md) lines 84-91; not run here |
| Laws on UI files | component names, `<Component>Props`, event prop names, where an atom is built, atom names, locale formatting, direction classes, the words | [docs/laws.md](../../../docs/laws.md) lines 837-962; [docs/map.md](../../../docs/map.md) lines 66-80 |
| House laws | `readonly`, dual, no assertion, no Promise, no `try`, no `switch`, no disable comment | kit.md lines 459-465 |

The probe. One file outside the repository held the constructs better-auth-ui uses. Each lint was run on it from
the worktree root with `bunx oxlint --disable-nested-config --deny-warnings -c <config>`.

| Construct, as better-auth-ui writes it | Lint | Result |
| --- | --- | --- |
| `"bg-amber-500"` in a map of strings (the strength meter) | shadcn | refused, `no-raw-colors` |
| `fill="#f44336"` on an SVG path (the Google mark) | shadcn | refused, `no-raw-colors`: "Use currentColor with a text color class, or var(--color-<token>)" |
| `style={{ width }}` | shadcn | refused, `no-inline-styles` |
| `w-[37px]` | shadcn | refused, `no-arbitrary-values` |
| `<Button className="px-9 text-destructive">` | shadcn | refused twice, `no-restyle` |
| `<Button className="w-full">`, `<Progress className="h-1">` | shadcn | passed |
| `className="fill-black"`, `className="fill-foreground"`, `fill="currentColor"` | shadcn | passed |
| `<input type="file">`, `<button>` | web | refused |
| `<form>`, `<meter>`, `<output>`, `<svg>` | web | passed |
| `React.useState`, `React.useEffect` | atoms | refused |
| `React.useRef` | atoms | passed here; `refs:check` owns refs and was not run |

Two things follow. A QR code can be drawn as an `<svg>` with `fill-black` on a `bg-white` field, if those two
classes are wanted against the "colour from tokens" rule ([docs/ui.md](../../../docs/ui.md) lines 26-30): the lint
lets them through, the rule is a question for review. A provider mark in its brand colours needs either new theme
tokens or `var(--color-<token>)`; a one-colour mark with `fill="currentColor"` passes today.

## The inventory: 21 parts

### What we have today

| # | Part | Do we have it | Where | Who uses it in auth |
| --- | --- | --- | --- | --- |
| 1 | Settings page shell with sections | No | No route. Seven `MenuItem`s open dialogs: [AppSidebar.component.tsx](../../../apps/inventory/src/web/Shell/AppSidebar.component.tsx) lines 283-299 | The kit has the pieces: `PageHeader`, [tabs.tsx](../../../packages/foundation/ui-system/ui/src/components/tabs.tsx) (0 consumers anywhere), [card.tsx](../../../packages/foundation/ui-system/ui/src/components/card.tsx), `FieldSet` and `FieldGroup` |
| 2 | Settings row | Pieces only | [item.tsx](../../../packages/foundation/ui-system/ui/src/components/item.tsx) (`Item`, `ItemMedia`, `ItemContent`, `ItemTitle`, `ItemDescription`, `ItemActions`, `ItemGroup`, `ItemSeparator`); `Field orientation="horizontal"` or `"responsive"` in [field.tsx](../../../packages/foundation/ui-system/ui/src/components/field.tsx) | `Item` once: [TestAccountsCard.component.tsx](../../../packages/access/web/src/SignIn/TestAccountsCard.component.tsx) line 51 |
| 3 | Password box with show and hide | No | Plain `field.TextField type="password"`: [SignInForms.component.tsx](../../../packages/access/web/src/SignIn/SignInForms.component.tsx) lines 133-136, 185-188 | Sign-in, sign-up, reset; `ConfirmSecret` in [Authenticator.component.tsx](../../../packages/access/web/src/Session/Authenticator.component.tsx) lines 47-84 |
| 4 | Strength meter | No | Nothing (grep empty). The kit has [progress.tsx](../../../packages/foundation/ui-system/ui/src/components/progress.tsx) only | Nobody |
| 5 | One-time-code input | In the kit, unused | [otp-input.tsx](../../../packages/foundation/ui-system/ui/src/components/otp-input.tsx): `OTPInput`, `OTPInputGroup`, `OTPInputSlot`, `OTPInputSeparator` | Nobody. The screens use a plain `Input` with `pattern="[0-9]{6}"`: [EmailCodeFlow.component.tsx](https://github.com/beep-effect/inventory-import/blob/42adec8bc8286d01da0018d8aa8b7c080837e31d/packages/access/web/src/SignIn/EmailCodeFlow.component.tsx) lines 66-80, [EmailCodeSignInSteps.component.tsx](https://github.com/beep-effect/inventory-import/blob/42adec8bc8286d01da0018d8aa8b7c080837e31d/packages/access/web/src/SignIn/EmailCodeSignInSteps.component.tsx) lines 67-81. No gallery page draws `OTPInput`: not seen on screen |
| 6 | Resend with countdown | Resend only | A "Request another code" button with no wait shown: `EmailCodeSignInSteps.component.tsx` lines 90-92, `EmailCodeFlow.component.tsx` lines 115-119 | Email code sign-in, verify address |
| 7 | QR code | No | No encoder in `package.json` or `bun.lock` (grep for `uqr` and `qrcode` empty) | The authenticator shows the key as text: `Authenticator.component.tsx` line 99 |
| 8 | Copy-once secret | No | No clipboard helper for screens: [packages/foundation/browser/browser/src](../../../packages/foundation/browser/browser/src) has Dom, Focus, PageRuntime, PerKey, Storage, Window. Clipboard code exists only inside the data grid | The key is `<code className="break-all select-all">`: `Authenticator.component.tsx` line 99 |
| 9 | Recovery-code sheet | A bare list | `<ul className="grid grid-cols-2 gap-1 font-mono">`, no copy, download or print: `Authenticator.component.tsx` lines 101-105. [SaveFile.browser.ts](../../../packages/foundation/ui-system/ui/src/SaveFile.browser.ts) line 22 saves CSV only | Authenticator setup |
| 10 | Session or device row with icon | No | No sessions list in `packages/access/web/src` (grep empty). `Item` with `ItemMedia variant="icon"` and [badge.tsx](../../../packages/foundation/ui-system/ui/src/components/badge.tsx) exist | Nobody. Passkeys are bare `<ul><li>` rows: [Passkey.component.tsx](../../../packages/access/web/src/Session/Passkey.component.tsx) lines 51-93 |
| 11 | Provider buttons with marks | Words only | Outline full-width `Button`s with no mark: [SocialSignIn.component.tsx](../../../packages/access/web/src/SignIn/SocialSignIn.component.tsx) lines 42-50, 57-65. The providers are a `LiteralKit(["google","microsoft"])` in [SocialSignIn.catalog.ts](../../../packages/access/web/src/SignIn/SocialSignIn.catalog.ts) | Sign-in |
| 12 | Avatar with upload | Avatar only | [avatar.tsx](../../../packages/foundation/ui-system/ui/src/components/avatar.tsx): `Avatar`, `AvatarImage`, `AvatarFallback`, `AvatarBadge`, `AvatarGroup`, `AvatarGroupCount`. [file-upload.tsx](../../../packages/foundation/ui-system/ui/src/components/file-upload.tsx) exists (950 lines) | Initials only, in the shell: `AppSidebar.component.tsx` lines 264-268. No image, no upload |
| 13 | Danger zone | No | Nothing (no delete-account UI). `Card`, `Button variant="destructive"`, `AlertDialog` exist | The nearest: the operator reset in [RecoveryHistory.component.tsx](../../../packages/access/web/src/Session/RecoveryHistory.component.tsx) lines 48-64 |
| 14 | Confirm by typing | No | [alert-dialog.tsx](../../../packages/foundation/ui-system/ui/src/components/alert-dialog.tsx) has no typed gate | Plain confirms: [SignOutDialog.component.tsx](../../../packages/access/web/src/Session/SignOutDialog.component.tsx), [PeopleTable.component.tsx](../../../packages/access/web/src/People/PeopleTable.component.tsx) lines 199-202 |
| 15 | Re-authentication prompt | In one place | `ConfirmSecret`, private to `Authenticator.component.tsx` lines 47-84 | The authenticator dialog only |
| 16 | Stepper for enrolment | In the kit, not used here | [stepper.tsx](../../../packages/foundation/ui-system/ui/src/components/stepper.tsx) (751 lines, built on ui-sdk Tabs: kit.md lines 60-63) | Only the catalogue's Import. Enrolment is a nested match on the attempt in `Authenticator.component.tsx` |
| 17 | Account switcher | Yes, as a dialog | [BrowserAccounts.component.tsx](../../../packages/access/web/src/Session/BrowserAccounts.component.tsx): a `<ul>`, each row a filled "Switch to" and an outline "Sign out" (lines 38-47), plus a filled "Sign in to another account" (lines 95-103). No avatar | The sidebar menu. Several filled buttons on one surface, against [docs/ui.md](../../../docs/ui.md) line 39 |
| 18 | Role and permission picker | Yes, plain | Role: a `Select` with `aria-label` naming the person, `PeopleTable.component.tsx` lines 137-160. Permissions: ghost buttons "Take away" and "Put back", [Groups.component.tsx](../../../packages/access/web/src/People/Groups.component.tsx) lines 245-284; defined roles as `<p>` lines, 287-296 | People |
| 19 | Consent scope list | One sentence | "is asking to read the items of this organization", Deny and Allow: [Consent.screen.tsx](../../../packages/access/web/src/Consent/Consent.screen.tsx) lines 31-39, 71-76 | OAuth consent |
| 20 | Empty states | In the kit, unused here | [empty.tsx](../../../packages/foundation/ui-system/ui/src/components/empty.tsx): `Empty`, `EmptyHeader`, `EmptyMedia`, `EmptyTitle`, `EmptyDescription`, `EmptyContent` | Nobody in access. "No passkeys registered." is a `<p>`: `Passkey.component.tsx` lines 51-93 |
| 21 | Skeletons | In the kit, mostly unused here | [skeleton.tsx](../../../packages/foundation/ui-system/ui/src/components/skeleton.tsx); house `TableSkeleton`, `TablePageSkeleton`, `StepsSkeleton`, `PageHeaderSkeleton` | 2 files in access. Loading is mostly `<p role="status">Loading ...</p>` (`Authenticator.component.tsx` line 179, `RecoveryHistory.component.tsx` line 138), against docs/ui.md lines 64-67 |

### What ui-sdk gives, and what better-auth-ui does

ui-sdk pages are under `node_modules/@ui-sdk/react/docs/components/`. better-auth-ui paths are under
`examples/start-shadcn-example/src/components/auth/` in its clone unless they start with `packages/`.

| # | Part | ui-sdk gives | better-auth-ui does |
| --- | --- | --- | --- |
| 1 | Settings shell | Tabs with links, the query string or route tabs (`tabs.md` lines 628-636, 702-718, 724-726); manual activation (lines 231-236) | Tabs per area, one route each: `settings/settings.tsx` lines 67-140. Each tab is a stack of cards: `settings/security/security-settings.tsx` lines 25-36 |
| 2 | Settings row | Nothing by that name; Field and its parts (`field.md`) | A `Card` with the field in `CardContent` and the submit in `CardFooter`: `settings/account/change-email.tsx` lines 61-117 |
| 3 | Password box | Password Input: `PasswordInput` > `PasswordInputControl` + `PasswordInputToggle` (`password-input.md` lines 48-60). It hides again on submit, reset and page hide (lines 607, 640-642), reports caps lock (lines 202-204), keeps focus in the box (lines 676-678). **Not wrapped by our kit** | `InputGroup` + a button with Eye and EyeOff, state in `useState`, in 10 files: `settings/security/change-password.tsx` lines 284-325 |
| 4 | Strength meter | Meter: `Meter` > `MeterLabel`, `MeterValue`, `MeterTrack` > `MeterIndicator` (`meter.md`). "the component does not impose a password policy" (`password-input.md` line 89). **Not wrapped** | `password-strength-meter.tsx` (80 lines): four segments in palette colours (`bg-amber-500`, `bg-sky-500`, `bg-emerald-500`, lines 16-21). The rule is `packages/core/src/lib/password-strength.ts` (111 lines). "The score never gates submission" |
| 5 | One-time code | OTP Input: one native input behind the slots, `autocomplete="one-time-code"` (`otp-input.md` line 66), paste strips separators, `onValueCommit` when full (lines 272-274), `createOTPInputController()` with `clear` and `focus` (lines 398-414). Wrapped | `otp-field.tsx` (98 lines) on the `input-otp` library, with `pasteTransformer` and `onComplete` |
| 6 | Resend countdown | No component. `core.md` lines 2122-2150 shows a countdown controller as an example | `lib/auth/use-resend-cooldown.ts` (40 lines): `useState` + `useEffect` + `setInterval`, 60 seconds. Used in `email-otp/email-otp.tsx` lines 87, 282-286 and `two-factor/two-factor-challenge.tsx` lines 93, 337-341 |
| 7 | QR code | Nothing | Inline SVG from `createQrCodeSvgData` (`packages/core/src/lib/qr-code.ts`, 57 lines, on `uqr`): `two-factor/enable-two-factor-dialog.tsx` lines 293-306, with a lint disable comment: "QR codes need black modules on a white field" (line 299) |
| 8 | Copy-once secret | No component. `core.md` lines 398-428 builds a copy button with `definePrimitive`; `announce("Copied")` at lines 3813-3832 | A read-only `InputGroupInput` + copy button: `api-key/new-api-key-dialog.tsx` lines 80-106. `packages/react/src/hooks/use-copy-to-clipboard.ts` (64 lines, hooks and a timeout) |
| 9 | Recovery codes | Nothing. `data-agent-hidden` is meant for them ("like recovery codes", `agent-ready.md` lines 22-25) | `two-factor/backup-codes.tsx` (105 lines): two columns in mono, Copy, Download and Print. Helpers in `packages/core/src/lib/text-file.ts` (94 lines) |
| 10 | Session row | Avatar, Menu; nothing for a device | `Item` + `ItemMedia` icon (phone or monitor, read with `bowser`) + a "current" `Badge` + revoke: `settings/security/active-session.tsx` lines 76-122. Its own `timeAgo` on `Intl.RelativeTimeFormat` |
| 11 | Provider buttons | Button | Outline `Button` + mark + a "last used" badge: `provider-button.tsx` lines 99-123. 36 mark files in `packages/react/src/components/icons/`; `google.tsx` and `microsoft.tsx` use hex fills |
| 12 | Avatar upload | Avatar as a button (`avatar.md` lines 126-141), File Input, Image Cropper. **File Input and Image Cropper not wrapped** | A hidden raw `<input type="file">` behind a menu (Upload, Delete), resize, then upload: `settings/account/change-avatar.tsx` lines 95-150. No cropper |
| 13 | Danger zone | Nothing by that name | A red heading, then `Card className="border-destructive"` and an `AlertDialog` that asks for the password: `delete-user/danger-zone.tsx` lines 24-30, `delete-user/delete-account.tsx` lines 112-202 |
| 14 | Confirm by typing | Alert Dialog, `createConfirm<Payload>()` (`alert-dialog.md` line 501 on). No typed gate | **None found.** `organization/delete-organization-dialog.tsx` lines 66-106 is a plain confirm |
| 15 | Re-authentication | Dialog; "Opening from Anywhere" with a controller (`dialog.md` line 898) | It does not ask in place. `reauthentication.tsx` (88 lines) signs the person out and sends them to sign-in |
| 16 | Enrolment steps | No stepper component. "A stepper is a list of buttons with one tab stop, and the current step has `aria-current="step"`" (`node_modules/@ui-sdk/core/skills/ui-sdk/references/patterns.md` line 246) | No stepper. `type EnrollmentStep = "password" \| "verify" \| "backupCodes"` in `useState`: `two-factor/enable-two-factor-dialog.tsx` lines 45, 76 |
| 17 | Account switcher | Menu, Avatar | A menu item with the person's avatar, name and address: `multi-session/switch-account-submenu-item.tsx` lines 36-47; `user/user-button.tsx` (258 lines) |
| 18 | Role and permission picker | Select, Checkbox, Listbox, Segmented Control | Checkboxes or a select in a dialog: `organization/edit-member-roles-dialog.tsx` lines 152-215. A table of roles with permission facets: `organization/organization-roles.tsx` (918 lines) |
| 19 | Consent scopes | Nothing by that name | A `<ul>` of tick + label + description, the redirect line, policy links, Cancel and Allow: `oauth-provider/oauth-consent.tsx` lines 190-223, 283-305 |
| 20 | Empty states | Nothing by that name | `Empty` + icon + title + description + an action: `api-key/api-keys-empty.tsx` lines 26-43 |
| 21 | Skeletons | Nothing by that name | A skeleton in the row's own shape: `passkey/passkey-skeleton.tsx`; a skeleton around an invisible input in the settings cards |

### What must be built, and where

"Kit" means `@inventory/ui`. "Screen part" means a `.component.tsx` in `packages/access/web/src`. The placements
are proposals for the plan, drawn from the rules above; none is decided.

| # | Part | Build | Package | Kind |
| --- | --- | --- | --- | --- |
| 1 | Settings shell | A settings screen with sections, and its route. Whether it replaces the seven dialogs is Benjamin's (below) | Route and nav in `apps/inventory/src/web/Shell`; the screen in access web | Screen |
| 2 | Settings row | One row: title, one line of help, the value, one action. Compose `Item` or a horizontal `Field` | access web | Screen part. A kit piece only if a second slice needs it |
| 3 | Password box | A wrapper `components/password-input.tsx` on ui-sdk's Password Input, its export key and its `KitParts` rows. Then a bound `FormPasswordField` | Kit, then `@inventory/form` | Kit component and form field |
| 4 | Strength meter | A wrapper `components/meter.tsx`. A pure strength rule with tests. A small part that joins them, in token colours | Kit (wrapper); the rule in a `.rules.ts` of the access slice | Kit component, rule, screen part |
| 5 | One-time code | Use `OTPInput` in the code steps in place of the plain `Input`. A controller held in an atom to clear it after a wrong code. First, draw it once to look at it | access web | Screen change. A bound field only if a TanStack form needs one |
| 6 | Resend countdown | An atom that counts down from the last send, and the button that reads it. [Clock.atoms.ts](../../../packages/foundation/ui-system/data-table/src/Clock.atoms.ts) line 33 is the pattern, but it reads the time each minute, too coarse for seconds | access web (`.atoms.ts` and a part) | Screen part |
| 7 | QR code | An encoder (a new dependency, or our own code) and an SVG piece | Kit, as a house piece | Kit component. The dependency is a decision (kit.md lines 478-479) |
| 8 | Copy-once secret | A clipboard helper in a `.browser.ts`, a copy button that says "Copied" to a screen reader, and a read-only box around it. `data-agent-secret` on the value | Helper in `@beep/browser` or the kit; the button in the kit | Kit component |
| 9 | Recovery codes | The list with Copy, Download and Print, and `data-agent-hidden`. A text save beside `saveCsv` | access web; the save helper in the kit | Screen part |
| 10 | Session row | A sessions list: icon, device words, last seen, "This browser", End. A pure rule that reads a user-agent string | access web | Screen part and rule. Whether the server lists sessions for the screen: not checked |
| 11 | Provider marks | A mark per provider beside the words, keyed by the existing provider literals | access web, or the kit if marks are shared | Screen part. The colours are a decision (below) |
| 12 | Avatar upload | An avatar that opens a picker, then stores the image. Reuse `FileUpload` or wrap ui-sdk File Input; a cropper is optional | Kit (wrappers), access web (the part) | Both. Where the image is stored on the server: not checked |
| 13 | Danger zone | A last section with a destructive action and its confirm | access web | Screen part |
| 14 | Confirm by typing | An `AlertDialog` whose confirm is off until the typed words match, the match in a pure rule | Kit if shared with other slices, else access web | Kit component or screen part |
| 15 | Re-authentication | Lift `ConfirmSecret` out of the authenticator into one shared prompt | access web | Screen part |
| 16 | Enrolment steps | Either the kit `Stepper`, or a `.state.ts` machine with one view per step (docs/ui.md lines 107-115) | access web | Screen part |
| 17 | Account switcher | Rows as `Item` with `Avatar`, one filled button on the surface | access web | Screen change |
| 18 | Role and permission picker | Permissions as a checkbox group per resource in place of the ghost buttons | access web | Screen change |
| 19 | Consent scopes | A list of scopes, each with its words, once the consent carries more than one scope | access web | Screen part. What scopes the server sends: not checked |
| 20 | Empty states | Use `Empty` where a list has no rows | access web | Screen change |
| 21 | Skeletons | A skeleton in each row's shape in place of the loading sentences | access web | Screen change |

## Kit components an auth screen can use today

Consumers were counted by import in `packages/access/web/src`.

| Kit file | Exports, short | Imports in access | Elsewhere |
| --- | --- | --- | --- |
| `button` | `Button` (variants with destructive, outline, ghost) | 24 | everywhere |
| `input` | `Input` | 13 | many |
| `field` | `Field`, `FieldLabel`, `FieldDescription`, `FieldError`, `FieldGroup`, `FieldSet`, `FieldLegend`, `FieldSeparator`, `FieldContent`, `FieldTitle` | 13 | many |
| `dialog` | 9 parts | 8 | many |
| `card` | `Card`, `CardHeader`, `CardTitle`, `CardDescription`, `CardAction`, `CardContent`, `CardFooter` | 7 | many |
| `toast` | `toast`, `Toaster` | 2 | many |
| `spinner` | `Spinner` | 2 | some |
| `skeleton` | `Skeleton` | 2 | some |
| `select` | Select parts | 2 | some |
| `label` | `Label` | 2 | some |
| `checkbox` | Checkbox parts | 2 | some |
| `alert-dialog` | 10 parts; `AlertDialogClose value="confirm"` is the primary | 2 | ReviewImport, ResultTakeBack, RemoveImport |
| `separator` | `Separator` | 1 | some |
| `item` | 10 parts | 1 | 4 other files |
| `otp-input` | 4 parts | 0 | **nobody** |
| `tabs` | `Tabs`, `TabsList`, `TabsTab`, `TabsPanel` | 0 | **nobody** |
| `avatar` | 6 parts | 0 | the shell, initials only |
| `empty` | 6 parts | 0 | Usage, ReviewFilters |
| `input-group` | `InputGroup`, `InputGroupAddon`, `InputGroupButton`, `InputGroupText`, `InputGroupInput`, `InputGroupTextarea` | 0 | 4 files |
| `badge` | `Badge` | 0 | some |
| `alert` | `Alert` (default, destructive) | 0 | some |
| `progress` | `Progress` | 0 | ReviewQueue, UploadProgress |
| `menu` | 17 parts | 0 | the shell |
| `drawer` | 10 parts | 0 | 3 files of review |
| `stepper` | 12 parts and `useStepper` | 0 | catalogue Import |
| `file-upload` | FileUpload parts | 0 | catalogue UploadBox |
| `switch`, `radio`, `toggle`, `collapsible`, `kbd`, `popover`, `tooltip`, `hover-card`, `scroll-area`, `button-group`, `command` | as named | 0 | various |
| `accordion`, `combobox` | as named | 0 | **nobody** |

Icons: `lucide-react` is a dependency of the root and of the kit ([package.json](../../../package.json) line 152).
`packages/access/web/package.json` does not list it, and no file of `packages/access/web/src` draws an icon or an
`<svg>`.

## ui-sdk components the kit does not wrap

From the pages in `node_modules/@ui-sdk/react/docs/components/` with no file in the kit's `components` folder:

| Bears on auth | Not on auth |
| --- | --- |
| `password-input`, `meter`, `image-cropper`, `file-input`, `segmented-control`, `listbox`, `timeline` | `autocomplete`, `color-picker`, `date-input`, `date-picker`, `number-input`, `preferences`, `rating`, `time-input`, `token-input`, `toolbar`, `tree`, `trigger-menu`, `waterfall` |

ui-sdk ships no QR code, no copy or clipboard component, no countdown and no stepper component. Its clone at
`~/YeeBois/references/ui-inspiration/ui-sdk` is one version ahead (beta.25) with the same component
folders.

## The agent bridge

The shell installs ui-sdk's agent bridge on `?agent` and refuses any step that confirms
([AgentBridge.browser.ts](../../../apps/inventory/src/web/Shell/AgentBridge.browser.ts) lines 27-33). What that means
for auth parts (`node_modules/@ui-sdk/core/skills/ui-sdk/references/agent-ready.md` lines 21-25):

- Password and one-time-code fields are already secret to an agent, if they are ui-sdk's parts. A plain `Input`
  with `inputMode="numeric"` is not marked: not checked how the bridge treats it.
- A copy-once secret wants `data-agent-secret`. Recovery codes want `data-agent-hidden`.
- A destructive confirm wants `data-agent-confirm`, as `SignOutDialog.component.tsx` line 64 has.
- `minLength` does not stop a value an agent sets, so the server's check is the check.

## What cannot be copied from better-auth-ui as written

| What it does | Count or place | Why it fails here | What we write |
| --- | --- | --- | --- |
| React state and effect hooks | `useState` 181, `useEffect` 89, `useMemo` 46, `useRef` 26, `useCallback` 13, `useSyncExternalStore` 6, `useReducer` 4 in the 159 files. Corrected by [report 09](09-claims-checked.md): these count the word, import lines included; the calls are 119, 51, 26, 14, 9, 3 and 2 | the atoms rule | atoms; a `.state.ts` machine for a flow |
| Palette colours | `password-strength-meter.tsx` lines 16-21 | `no-raw-colors` | the theme's `success`, `warning`, `danger`, `info` tokens ([theme.css](../../../packages/foundation/ui-system/ui/src/theme.css) lines 199-242) |
| Hex fills in marks | `packages/react/src/components/icons/google.tsx`, `microsoft.tsx` | `no-raw-colors` | `currentColor`, or new tokens |
| Lint disable comments | `enable-two-factor-dialog.tsx` line 299, `reauthentication.tsx` | no disable comment | a design the lint accepts |
| A raw `<input type="file">` and a ref | `settings/account/change-avatar.tsx` lines 95-150 | `forbid-elements`, `refs:check` | `FileUpload`, or a File Input wrapper |
| `input-otp` | `otp-field.tsx` | a second library for a part we have | `OTPInput` |
| `uqr`, `bowser` | `packages/core/src/lib/qr-code.ts`, `active-session.tsx` | new dependencies | a decision each, or our own rule |
| shadcn `dropdown-menu`, `input-otp`, `radio-group`, `table` imports | 18, 2, 3 and 8 files | different component names and parts | `menu`, `otp-input`, `radio`, `HeldTable` or `ListTable` |
| Promise-based handlers | throughout | the Promise ban | Effect in a runtime atom |

What does carry over: the order and grouping of the settings cards, the row shapes (session, passkey, API key), the
recovery-code sheet's three actions, the consent screen's layout, the empty states' words and the strength rule's
logic (as data, rewritten as a pure rule). The licence is MIT.

## Needs Benjamin

1. **A settings page, or the dialogs kept.** Today seven menu items open seven dialogs. A page with sections is
   what better-auth-ui builds and what a sessions list or a danger zone needs room for.
2. **A QR code for authenticator setup, and how.** A small encoder dependency, our own encoder, or the text key
   only as now. kit.md lines 478-479 makes the dependency his.
3. **Provider marks: brand colours or one colour.** Brand colours need new theme tokens. One colour passes the
   lint today.
4. **A password strength meter at all.** If yes, its levels use token colours, and it never blocks a submit
   unless he says so.
5. **Avatar upload: in or out of this packet, and with a cropper or not.**
6. **Confirm by typing: which actions earn it.** Neither reference does it. It adds effort for the person.

## Not checked

- Nothing was seen on screen. `OTPInput` has never been drawn by any screen or gallery page here.
- `bun run check`, `bun run beep docs check`, `refs:check` and the UI laws were not run on anything.
- `bun run beep laws doc-links` was started on this file and stopped at 100 seconds with no result, while another
  session's check held the machine. Each link here was tested by hand for a file that exists: all resolve.
- Which check enforces "screens import the kit, never ui-sdk".
- Whether the server offers a sessions list, an avatar store, more than one consent scope or a retry-after time
  for a resend.
- `packages/effect-ui` and `examples/effectcn-example` in the better-auth-ui clone, and its docs site.
- ui-sdk's pages for toast, drawer, menu, meter, image cropper and file input beyond their lead and composition.
- Most of `Form.rules.ts`, `Form.runtime.ts` and `data-table/src`.
- Dark-theme contrast of any part proposed here.
- The frontmatter carries no `date` key: no research file in this repository has one, and the `Research` shape in
  [DocumentType.schema.ts](../../../packages/tooling/tool/cli/src/commands/Docs/DocumentType.schema.ts) lines 446-453
  is closed over `type`, `title`, `description`, `tags` and the term fields. The date is in the description.
