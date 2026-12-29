---
type: Research
title: "The eight auth-screens reports, checked against their sources"
description: "A sceptic's pass on 2026-12-16 over reports 01 to 08 of this packet: the claims the plan rests on re-read in the code, the clones, the installed packages, the decision folders and GitHub, with what held, what was corrected in place and what could not be checked; then what no report covered (docs pages, clone parts, mail, server paths, files), and the open questions deduplicated, cut by recorded decisions and ranked."
---

# The eight auth-screens reports, checked against their sources

Written on 2026-12-16 from the worktree `.claude/worktrees/auth-ui` (branch `auth-ui/exploration`, at `42adec8bc8`).
The frontmatter has no `date` key: the documents check refuses one on a Research file (run here, see correction 1).

## How it was checked

- Each claim below was re-read at its file and line, or re-counted with a fresh search. Nothing was taken from the
  reports' summaries.
- `gh pr list` and `gh pr view` were run again, and `origin/main` was fetched.
- `bun run beep docs check` was run before and after the corrections.
- The docs index `https://better-auth-ui.com/llms.txt` was fetched (596 lines, 451 page links) and each page of its
  shadcn, Effect UI and EffectCN sections and the three top pages (161 pages) was searched for in the eight reports.
- Every file of `examples/start-shadcn-example/src/components/auth` (159), every file of the 22 folders of
  `packages/core/src/plugins` and every file of `packages/core/src/lib` was searched for by name in the eight reports.
- Every file of [packages/access/web/src](../../../packages/access/web/src) (100) and of
  [apps/inventory/src/server](../../../apps/inventory/src/server) (28) was searched for by name in report 01.
- One screenshot of report 02 was opened (`ours-dialog-username-d-light.png`). No dev server was started and nothing
  new was seen on screen.

## What changes for the plan

1. **`main` moved under the reports.** #2049 and #2062 merged on 2026-12-16 after the reports were written. `main` is
   at `ff9fbfc1fa`. Nineteen files changed under `packages/access/web`, `packages/access/contract` and
   `apps/inventory/src/web`: the People files, their tests, two contract files and two files of the app's `Runtime`
   folder. No sign-in, session, device, consent, shell, host, server or driver file changed. The advice "keep off People until they merge" is spent. Every People line number in reports 01, 02, 05, 07
   and 08 is of `42adec8bc8`. The branch must take `main` before a plan cites People lines.
2. **A sessions screen meets the fresh-session rule on its first read.** `GET /list-sessions` uses
   `freshSessionMiddleware` (`node_modules/better-auth/dist/api/routes/session.mjs`:353). The default is one day
   (`node_modules/better-auth/dist/context/create-context.mjs`:150) and the host sets no `freshAge` (search of
   [packages/access/host/src](../../../packages/access/host/src): 0 lines). A session lasts seven days
   ([AuthOptions.config.ts](../../../packages/access/host/src/AuthOptions.config.ts):427). So the list answers
   `SESSION_NOT_FRESH` for six days of every seven. Report 01's lean "sessions first" and report 04's fresh sign-in
   question are one decision, not two.
3. **The lean of report 02 for a forgotten password runs against two recorded decisions.** "An admin or operator
   issues a one-time reset" needs a route nobody serves. Operators "cannot change memberships or set a password"
   ([operators are a named list](../../../decisions/2026-12-05-operators-are-a-named-list-and-may-sign-in-as-a-person.md)),
   `/admin/set-user-password` is closed
   ([Operators.config.ts](../../../packages/access/host/src/Operators.config.ts):49-56), and an organization admin
   may not touch an account that "may belong to other organizations too"
   ([a lost second factor](../../../decisions/2026-12-05-a-lost-second-factor-is-recovery-codes-then-an-operator.md)).
4. **A QR code at enrolment needs no server change.** The answer of `/two-factor/enable` already carries the
   `otpauth` address; the screen reads the key out of it
   ([Authenticator.component.tsx](../../../packages/access/web/src/Session/Authenticator.component.tsx):95,
   [Authenticator.atoms.ts](../../../packages/access/web/src/Session/Authenticator.atoms.ts):37). Only the encoder
   is missing.
5. **The top-left dialog has a cause in the stylesheet.** The kit's comment says the popup is "centred by the popover
   box itself (`inset: 0; margin: auto`)"
   ([dialog.tsx](../../../packages/foundation/ui-system/ui/src/components/dialog.tsx):19-20). Tailwind's preflight
   sets `margin: 0` on every element (`node_modules/tailwindcss/preflight.css`:13) and no class puts it back
   ([PopupParts.data.ts](../../../packages/foundation/ui-system/ui/src/components/PopupParts.data.ts):31-33, 68-70).
   So it is not an artefact of the headless browser. No fix was tried.
6. **Staging is on PostgreSQL.** Report 01 did not check it.
   [PLAN.md](../../../goals/better-auth-plugins/PLAN.md):32 says step 20 is done, with
   [the staging receipt](../../../goals/better-auth-plugins/history/2026-12-15-staging-postgres.md). Production and
   previews stay on D1
   ([PostgreSQL serves integration, then staging](../../better-auth/decisions/2026-12-05-postgresql-serves-integration-then-staging.md)).
7. **The mail is part of the flow and no report read it.** Every code, whatever it is for, arrives as one plain
   sentence under the subject "Your Inventory sign-in code"
   ([SignInCodeDelivery.layer.ts](../../../apps/inventory/src/server/SignInCodeDelivery.layer.ts):27-31). See "Mail".

## Corrections made in place

| # | Report | Was | Is | Evidence |
| --- | --- | --- | --- | --- |
| 1 | 02, 03, 05 | frontmatter key `date: 2026-12-16` | key removed; the date stays in each description | `bun run beep docs check` exited 1 naming line 5 of the three files ("gives a Research the key `date`"). After the edit it exits 0. [DocumentType.schema.ts](../../../packages/tooling/tool/cli/src/commands/Docs/DocumentType.schema.ts):446-453 |
| 2 | 01, 05 | "#2049 and #2062 are open"; People work "starts from those branches" | both merged on 2026-12-16 (17:35 and 18:03 UTC); People work starts from `main` | `gh pr view 2049`, `2062`: `MERGED`. `git diff --stat 42adec8bc8 origin/main -- packages/access/web packages/access/contract apps/inventory/src/web`: 19 files, 1,322 insertions. Open now: #2065 (`PeopleRow.value.ts`, one People test), #2064, #2066, #2053 |
| 3 | 01 | the menu holds "up to 19 items"; "On a PostgreSQL stage four more appear" (read as 19 there) | 15 on local dev and 15 on a PostgreSQL stage; 19 only with every flag on at once, which report 02 drew | test accounts are offered only when `TEST_ACCOUNTS` is on (default: not production, [Auth.config.ts](../../../packages/access/host/src/Auth.config.ts):168) and the stage has no test password of its own ([SessionIdentity.adapter.ts](../../../packages/access/host/src/SessionIdentity.adapter.ts):128-132); staging has its own ([staging receipt](../../../goals/better-auth-plugins/history/2026-12-15-staging-postgres.md)) |
| 4 | 01 | "QR address" listed under "Closed on the server, so a screen needs a decision first" | only reading the address again after enrolment is closed; a QR code at enrolment needs no route | [Authenticator.component.tsx](../../../packages/access/web/src/Session/Authenticator.component.tsx):95 reads `details.totpURI` |
| 5 | 02 | consent: Deny and "Allow access" stay enabled | the button reads "Allow"; "Allow access" is the card's title | [Consent.screen.tsx](../../../packages/access/web/src/Consent/Consent.screen.tsx):57, :74-76 |
| 6 | 07 | `useState` 181, `useEffect` 89, `useMemo` 46, `useRef` 26, `useCallback` 13, `useSyncExternalStore` 6, `useReducer` 4 | those count the word, import lines included; the calls are 119, 51, 26, 14, 9, 3 and 2 (in 61, 38, 20, 12, 4, 3 and 2 files) | `grep -rhoE "\buseState(<[^>]*>)?\("` and the same for each hook over `examples/start-shadcn-example/src/components/auth`. The conclusion (nothing copies) holds |

## Claims checked

"Held" means the cited lines say what the report says, or a fresh count gave the same number.

| Report | Claim | Verdict | Evidence read here |
| --- | --- | --- | --- |
| 01 | 100 files, 9,821 lines in `packages/access/web/src` | held at `42adec8bc8`; 102 files on `main` | `find`, `wc`; `git ls-tree origin/main` |
| 01 | Pages are `/`, `/items`, `/activity`, `/people`, `/model-calls`; no account route | held | [Pages.data.ts](../../../apps/inventory/src/web/Shell/Pages.data.ts):34-40 |
| 01 | Seven settings dialogs behind the avatar menu | held | [AppSidebar.component.tsx](../../../apps/inventory/src/web/Shell/AppSidebar.component.tsx):283-310, :321-333 |
| 01 | Menu of 15 items locally, 19 on a PostgreSQL stage | corrected (3) | see above |
| 01 | D1 site passes `signInCodes: O.none()` | held | [WorkerApp.layer.ts](../../../apps/inventory/src/server/WorkerApp.layer.ts):104-113 |
| 01 | The PostgreSQL allowlist and its two prefixes; plugin prefixes on integration only | held | [TrialSignIn.route.ts](../../../packages/access/host/src/TrialSignIn.route.ts):62-144, :155 |
| 01 | `/list-sessions`, `/revoke-session`, `/revoke-sessions`, `/change-password` served on PostgreSQL; `/revoke-other-sessions`, `/list-accounts` not | held | the same file, :107-110 |
| 01 | Eleven `SignInFeatures` flags | held | [SessionIdentity.adapter.ts](../../../packages/access/host/src/SessionIdentity.adapter.ts):133-148 |
| 01 | Zero browser lines for sessions, change password, API keys, consents, operators | held | `grep` over `packages/access/web/src`, `apps/inventory/src/web`: "banned", "impersonat" 0 lines; the driver's interface has no such method ([BetterAuthClient.service.ts](../../../packages/drivers/better-auth/src/BetterAuthClient.service.ts):136-201) |
| 01 | `/update-user`, member and invitation routes, `/organization/delete` closed | held | [AuthOptions.config.ts](../../../packages/access/host/src/AuthOptions.config.ts):504-512, :606 |
| 01 | Two-factor, passkey, username and operator paths closed | held | [Authenticator.config.ts](../../../packages/access/host/src/Authenticator.config.ts):184-191, [Passkey.config.ts](../../../packages/access/host/src/Passkey.config.ts):30, [Username.config.ts](../../../packages/access/host/src/Username.config.ts):146, [Operators.config.ts](../../../packages/access/host/src/Operators.config.ts):49-56 |
| 01 | "QR address" needs a decision | corrected (4) | see above |
| 01 | No reset link unless `emailCode` | held | [OtherSignInMethods.component.tsx](../../../packages/access/web/src/SignIn/OtherSignInMethods.component.tsx):40-42 |
| 01 | Three `Book` catalogues; one React hook call | held | `grep "satisfies Book<"`: 3 files; [CreateOrganization.screen.tsx](https://github.com/beep-effect/inventory-import/blob/fbfa23dbde635fd6d86fe0ccc2ae46ef0806b0ff/packages/access/web/src/SignIn/CreateOrganization.screen.tsx):37 |
| 01 | `docs/auth.md` and `docs/standards/sign-in.md` are stale | held | [docs/auth.md](../../../docs/auth.md):232-236, [sign-in.md](../../../docs/standards/sign-in.md):21 |
| 01 | Six open pull requests, two on People | corrected (2) | see above |
| 01 | 16 active goals; person-session holds "new laws and new vendored libraries" | held | `grep -l "^status: active" goals/*/SPEC.md`: 16; [SPEC.md](../../../goals/person-session/SPEC.md):20-22 |
| 01 | Whether staging is on PostgreSQL: "not checked" | now checked: it is | [PLAN.md](../../../goals/better-auth-plugins/PLAN.md):32 |
| 02 | Every dialog opens at the top-left corner | held, with its cause | the screenshot shows the Username dialog at 0,0, 512 wide; cause in "What changes for the plan", 5 |
| 02 | Commit `60e3cdedf8` removed the fixed centred classes | held | `git show 60e3cdedf8`: the line with `top-[50%] left-[50%]` is removed |
| 02 | The accounts dialog closes when the page is stale | held | [BrowserAccounts.component.tsx](../../../packages/access/web/src/Session/BrowserAccounts.component.tsx):113-116 |
| 02 | Consent keeps its buttons lit with no client | held; label corrected (5) | [Consent.screen.tsx](../../../packages/access/web/src/Consent/Consent.screen.tsx):71-76 |
| 02 | "check its inbox" shows before anything is sent | held | [EmailCodeFlow.component.tsx](https://github.com/beep-effect/inventory-import/blob/42adec8bc8286d01da0018d8aa8b7c080837e31d/packages/access/web/src/SignIn/EmailCodeFlow.component.tsx):147-149 |
| 02 | Tap targets must be 44 px | held | [phone.md](../../../docs/standards/phone.md):26 |
| 02 | Measurements (rects, 44 px, contrast, focus), the 503 on draft removal | could not check | no dev server was run here |
| 03 | The card is `max-w-sm`; the page route is one centred div; no block | held | `examples/start-shadcn-example/src/components/auth/sign-in.tsx`:140; `src/routes/auth/$path.tsx`:31 |
| 03 | 13 result reasons and 6 actions | held | `packages/core/src/lib/auth-result.ts`:10-31 |
| 03 | The strength meter uses palette colours | held | `password-strength-meter.tsx`:16-21 (`bg-amber-500`, `bg-sky-500`, `bg-emerald-500`) |
| 03 | A cancelled passkey or popup says nothing | held | `packages/core/src/lib/auth-error-message.ts`:71-86 |
| 03 | The view is an atom; the client sets `twoFactorPage` | held | [SignIn.atoms.ts](../../../packages/access/web/src/SignIn/SignIn.atoms.ts):60, [browserClient.ts](../../../packages/drivers/better-auth/src/internal/browserClient.ts):47 |
| 03 | "Request another code" drops the address | held | [EmailCodeSignIn.screen.tsx](../../../packages/access/web/src/SignIn/EmailCodeSignIn.screen.tsx):33 |
| 03 | The challenge is a bare `main` with a raw anchor | held | [Authenticator.component.tsx](../../../packages/access/web/src/Session/Authenticator.component.tsx):222-253 |
| 03 | Measurements on the live demos and Storybook | could not check | not opened here |
| 04 | Sessions last 7 days, freshness is one day, passkey add and `/list-sessions` and `/unlink-account` need a fresh session | held | `session.mjs`:334-353, `account.mjs`:277, `@better-auth/passkey/dist/index.mjs`:172, `create-context.mjs`:150 |
| 04 | `/change-password` is refused only while impersonating | held | [Operators.config.ts](../../../packages/access/host/src/Operators.config.ts):376-393 |
| 04 | The session contract has no operator mark | held | search of `packages/access/contract/src` for "operator" and "impersonat": 0 lines; the lookup has both ([SessionLookup.port.ts](../../../packages/kernel/src/SessionLookup.port.ts):72-80) |
| 04 | The operator plugin serves six endpoints and no list of users | held | [Operators.config.ts](../../../packages/access/host/src/Operators.config.ts):364-371 |
| 04 | better-auth-ui has no impersonation banner | held | `admin/` holds four files, one of them `stop-impersonating.tsx`; no "banner" in them |
| 04 | Keys have no screen by a recorded answer | held | [keys have no screen yet](../../../decisions/2026-12-05-keys-have-no-screen-yet.md) |
| 05 | Nothing for SCIM in the clone | held | search of every `.ts`, `.tsx`, `.mdx`: 0 files |
| 05 | The consent is stored against the active organization | held | [McpIssuer.config.ts](../../../packages/access/host/src/McpIssuer.config.ts):83-89 |
| 05 | "revoking consent and removing the member each end its access" | held | [SPEC.md](../../../goals/better-auth-plugins/SPEC.md):115 |
| 05 | Raw resource keys in the roles panel | held | [Groups.component.tsx](../../../packages/access/web/src/People/Groups.component.tsx):51, :254 |
| 05 | An SSO settings panel is an open product question | held | [step 13 walks work-account sign-in](../../../goals/better-auth-plugins/decisions/2026-12-12-step-13-walks-work-account-sign-in.md) |
| 05 | Dash needs a package we do not install | held | [package.json](../../../package.json):103-113 has no `@better-auth/infra` |
| 05 | #2049 and #2062 are open | corrected (2) | see above |
| 06 | effect-ui pins `effect` 4.2.0; ours is 4.2.1 | held | `packages/effect-ui/package.json`:26, :30; [package.json](../../../package.json):145 |
| 06 | Three npm versions, all 2026-12-16 | held | `npm view @better-auth-ui/effect-ui time`: 07:47, 07:51, 08:13 UTC |
| 06 | 33 source files, 5,233 lines, 52 `Command.Service` | held | `find`, `wc`, `grep` over `packages/effect-ui/src` |
| 06 | Only `apps/docs` and `apps/taxonomy` import `effect/ui` | held | search: 2 and 7 files |
| 06 | No `.state.ts` in the access web package | held | `find packages -name "*.state.ts"`: two under `catalog/web`, none under `access/web` |
| 06 | 115 refusal codes, 19 with their own sentence | held | [AuthRefusalCode.value.ts](../../../packages/access/contract/src/Session/values/AuthRefusalCode.value.ts), [AuthWords.data.ts](../../../packages/access/web/src/Access/AuthWords.data.ts):171-193 |
| 06 | 272 tagged unions in 115 files of the example | could not check | not recounted |
| 07 | `OTPInput` is in the kit with no consumer | held | search of `packages`, `apps`: only the kit's own two files |
| 07 | No kit wrapper for password-input, meter, image-cropper, file-input, segmented-control, listbox, timeline | held, and the list is longer | 20 ui-sdk component pages have no kit file; see "ui-sdk parts with no wrapper" |
| 07 | Hook counts in the shadcn example | corrected (6) | see above |
| 07 | The kit is held to atoms; `docs/ui.md` says otherwise | held | [kit.md](../../../docs/kit.md):466-470 against [ui.md](../../../docs/ui.md):89-91 |
| 07 | `input-otp`, `uqr`, `bowser` are not installed | held | the shadcn examples list `input-otp` and `bowser`; `packages/core/package.json`:267 lists `uqr`; none is in our `package.json` |
| 08 | A `date` key fails the documents check | held | run here, correction 1 |
| 08 | Refusals are "Red line, no title" by decision | held | [how sign-in shows a refusal](../../../decisions/2026-11-29-how-sign-in-shows-a-refusal.md) |
| 08 | Native validation was chosen for the change-email step | held | [change email keeps native validation](../../ideal-architecture/decisions/2026-12-09-change-email-keeps-native-validation.md) |
| 06, 07, 08 | 0 of 197 research files carry `date` | held; 01 says 245 | both counts are right: 197 under `explorations/`, 245 tracked files of `type: Research`; none carries the key |
| 08 | The decision tables (90 root decisions and three folders) | could not check in full | 32 decisions were read here through their question, answer and rationale; the rest by title |

## What no report covered

### The docs index against the reports

The index has 451 page links: shadcn 60, HeroUI 60, React 86, Effect UI 21, EffectCN 77, Solid 85, Zaidan 59, and
three of its own. The 161 pages of the shadcn, Effect UI and EffectCN sections and the three top pages were
searched for by subject.

| Pages | In a report | Verdict here |
| --- | --- | --- |
| The 20 email template pages (ten templates, shadcn and EffectCN) | no (report 03 lists them under "Not checked") | covered in "Mail" below |
| `/docs/shadcn/concepts/testing.md` (social sign-in against a local mock OAuth server) | no | a test idea, see "Seeing social sign-in without a live provider" |
| `/docs/agent-skills.md` | no | not applicable: skills that tell an agent how to install better-auth-ui (TanStack Intent, skills.sh); we install nothing |
| `/docs/migrations/1-7.md` | no | not applicable: a guide for people who already use 1.6 |
| `/docs/shadcn/integrations/tanstack-start.md`, `nextjs.md` | no | not applicable: we have neither router |
| `/docs/effect-ui/reference/optional-plugins.md` | not by name; report 06 covers its content (captcha header, SSO, Dash, Billing) | nothing new |
| `/docs/effectcn/plugins/organization/adapter-reference.md` | no | one idea, see "Capability told with the read" |
| The other 134 pages | yes, by subject | none missing |
| React (86), Solid (85), HeroUI (60), Zaidan (59) | not read by any report | React hooks and Solid break the state law; HeroUI and Zaidan are other kits. Their operation lists add nothing the shadcn pages lack. Not read here either |

### The plugin folders of `packages/core/src/plugins` against the tables

All 22 folders have a row in a report. The files no report names are the TanStack Query option builders, the query
and mutation keys, the localization records and the client plugin definitions: a second state model, not ported.

| Folder | Files | Report and row | Mark there |
| --- | --- | --- | --- |
| `admin` | 10 | 04 | not applicable (no users route); one detail: stop impersonating |
| `agent-auth` | 7 | 04; 05 C7, C8 | take the design, one detail |
| `anonymous` | 6 | 03 | not applicable |
| `api-key` | 14 | 04; 05 | closed by decision |
| `billing` | 7 | 04; 05 | closed by decision |
| `dash` | 7 | 04; 05 | not applicable (package not installed) |
| `delete-user` | 4 | 04 | not applicable (not configured) |
| `device-authorization` | 8 | 04; 05 C6 | take the design |
| `email-otp` | 12 | 03; 04 | take the design |
| `last-login-method` | 4 | 03 | take one detail |
| `magic-link` | 8 | 03 | not applicable |
| `multi-session` | 11 | 04 | already ours, one detail |
| `oauth-provider` | 16 | 05 C1 to C5 | take the design (consent, connected applications) |
| `one-tap` | 4 | 03 | already ours |
| `organization` | 41 | 05 O1 to O27 | teams and roles: take the design |
| `passkey` | 14 | 03; 04 | autofill: take the design |
| `phone-number` | 11 | 03 | not applicable (decision) |
| `siwe` | 7 | 03 | not applicable |
| `sso` | 14 | 03; 05 O22 to O24 | take the design if Benjamin wants the screen |
| `theme` | 3 | 04 | already ours, one detail |
| `two-factor` | 14 | 03; 04 | take the design |
| `username` | 9 | 03; 04 | already ours |

Of the 159 shadcn files, three are named in no report: `phone-number/change-phone-number.tsx` (239 lines),
`phone-number/remove-phone-number-dialog.tsx` (63) and `siwe/wallet-accounts.tsx` (199). All three belong to plugins
the server does not compose.

### Parts of the clone no report read

| Part | What it is | Use to us |
| --- | --- | --- |
| `examples/start-shadcn-baseui-example` | the same 159 files on Base UI. 16 differ from the Radix example: `asChild` (12 uses) becomes `render={...}` (9 uses) | the nearest markup to ours: our kit composes with `render` (7 uses in our auth and shell code, 0 `asChild`). Read this variant, not the Radix one, when a design is taken |
| `examples/start-shadcn-aria-example`, `next-shadcn-example` | the same 159 files on React Aria, and on Next.js | none |
| `packages/core/src/server.ts`, `src/server/queries` | server-side reads of the session, account info, linked accounts and sessions for server rendering | none: we render in the browser |
| `packages/core/src/lib` files named in no report: `auth-query-keys.ts`, `auth-mutation-keys.ts`, `auth-query-options.ts`, `setup-mutation-invalidation.ts`, `create-auth-plugin.ts`, `auth-request-data.ts`, `throwing-fetch-options.ts`, `deep-partial.ts`, `object-record.ts`, `auth-server.ts` | TanStack Query plumbing and small type helpers | none |
| `packages/react/src/components/icons` | 35 provider marks, Google and Microsoft among them | report 07 covers the two we need |
| `packages/react/src/components/auth/email` | 12 files, 3,883 lines of React Email templates | see "Mail" |
| `tools/testing/real-auth`, `tools/ui-lint`, `tools/skills`, `tools/shadcn` | their test backend and their own repository checks | none |
| `packages/heroui`, `packages/solid`, `packages/react-native`, `examples/expo-example` | other kits and platforms | none |

### Mail

The mail a person receives is a step of every code flow. No report read ours or theirs.

| Ours | Evidence |
| --- | --- |
| One message for all four code kinds (sign-in, password reset, address check, address change): subject "Your Inventory sign-in code", body "Your Inventory sign-in code is 123456. It expires in five minutes." Plain text, English only | [SignInCodeDelivery.layer.ts](../../../apps/inventory/src/server/SignInCodeDelivery.layer.ts):27-31, :79; the four kinds all end in `delivery.deliver` ([AuthOptions.config.ts](../../../packages/access/host/src/AuthOptions.config.ts):912-927) |
| A person who asked to reset a password or change an address reads "sign-in code" | the same lines |
| No mail tells a person their password, address, passkey or authenticator changed | the delivery has two methods, `deliver` and `deliverInvitation` (the same file, :78-84) |
| An invitation message exists though no screen sends one | :28, :33-42; [the invitation credit is withdrawn](../../../goals/better-auth-plugins/decisions/2026-12-16-the-invitation-delivery-credit-is-withdrawn.md) |

| Their template | Lines | Applies |
| --- | --- | --- |
| `otp-email.tsx` | 318 | the one that matches: a heading, the code, "This code expires in {n} minutes.", "If you didn't request this email, you can safely ignore it." Its words name the purpose only as "Verify your email" |
| `password-changed.tsx`, `email-changed.tsx`, `new-device.tsx` | 377, 378, 449 | notices we do not send; each would be a product decision |
| `email-verification.tsx`, `reset-password.tsx`, `magic-link.tsx`, `change-email-confirmation.tsx` | 347, 340, 346, 359 | not applicable: links, and ours go by code |
| `delete-account-verification.tsx`, `organization-invitation.tsx` | 334, 451 | not applicable: closed on our server |

All of them need `react-email`, which is not installed. What ports is the order of parts and the sentence that tells
a person who did not ask to ignore the mail. The words are Benjamin's.

### Our server: what report 01 did not list

| Path or file | What it is | Screen |
| --- | --- | --- |
| `POST /api/model/access/admin` ([Model.route.ts](../../../apps/inventory/src/server/Model.route.ts):61) | a named operator founds an organization on the access model | none, and decided: the operator's CLI of move 9 reuses the route ([a named operator's session reaches AdminApi](../../alchemy-domain/decisions/2026-12-15-a-named-operators-session-reaches-admin-api.md)). It bears on where an operators page would live |
| `GET /api/v1/identity/members`, `GET /api/v1/identity/me` ([Access.contract.ts](../../../packages/access/contract/src/Access.contract.ts):73-89) | every member of the caller's organization; the acting member | read by the app, no screen of their own |
| `GET /api/v1/people/write-path` (:135) | whether People writes go to the model | read by People since #2049 |
| The coarse limit: 30 requests in 60 seconds for each address, then 429 ([AddressLimit.service.ts](../../../apps/inventory/src/server/AddressLimit.service.ts)) | in front of sign-in, sign-up and the model | the sentence is "Too many attempts. Wait a minute, then try again." ([AuthWords.data.ts](../../../packages/access/web/src/Access/AuthWords.data.ts):17). Not seen on screen by any report |
| Better Auth's own limits: 10 a minute on sign-in, 5 on sign-up ([AuthOptions.config.ts](../../../packages/access/host/src/AuthOptions.config.ts):637-650); 3 code sends a minute (`node_modules/better-auth/dist/plugins/email-otp/index.mjs`:72-76) | a 429 with the header `X-Retry-After` in seconds (`node_modules/better-auth/dist/api/rate-limiter/index.mjs`:64-70) | answers report 07's "not checked": the server does send a retry time, so a resend countdown can show the real one |
| A banned account | `BANNED_USER` is not among our 115 codes and no word for it exists (search of `packages/access/web/src` and `packages/access/contract/src` for "banned": 0 lines) | a banned person reads the step's fallback sentence. The words are a product decision |
| [MemberSocket.layer.ts](../../../apps/inventory/src/server/MemberSocket.layer.ts), [SameOrigin.layer.ts](../../../apps/inventory/src/server/SameOrigin.layer.ts), [Security.rules.ts](../../../apps/inventory/src/server/Security.rules.ts), [TurnstileFrame.rules.ts](../../../apps/inventory/src/server/TurnstileFrame.rules.ts), [UsernameDirectory.layer.ts](../../../apps/inventory/src/server/UsernameDirectory.layer.ts) | live reads, the cross-site lock, response headers and redirect targets, the Turnstile frame, the username registry | no screen; a port touches none of them |

Composed and named in no report as a plugin: `lastLoginMethod` and Better Auth's `i18n`
([AuthOptions.config.ts](../../../packages/access/host/src/AuthOptions.config.ts):763-775). The first is covered by its
screen in report 03. The second translates refusal messages the screens never show.

### Our web package: the 44 files report 01 does not name

None is a screen a person could miss. Grouped:

| Group | Files |
| --- | --- |
| Runtimes and the way to the API | `Access.runtime.ts`, `Access/AccessForms.runtime.ts`, `Access/PageContext.runtime.ts`, `Session/Session.runtime.ts`, `internal/identity.ts` |
| The session's browser half and stale-page values | `Session/Session.browser.ts` (305 lines: storage flags, the word to other tabs, sign-in and sign-out), `Session/Session.data.ts`, `Session/SessionDecode.rules.ts`, `Session/values/OrganizationSwitch.value.ts`, `SessionRefused.value.ts`, `StaleAnotherMember.value.ts`, `StaleNoSession.value.ts`, `StalePage.value.ts` |
| Words and rules | `Access/AuthWords.rules.ts`, `Access/values/AuthStep.value.ts`, `Access/FailureLine.component.tsx`, `SignIn/SignIn.rules.ts`, `SignIn/EmailCode.rules.ts`, `SignIn/EmailCodeFlow.rules.ts`, `Session/Attempt.rules.ts` |
| Atoms of screens the report does name | `Session/BrowserHandoff.atoms.ts`, `Language.atoms.ts`, `Passkey.atoms.ts`, `Username.atoms.ts`, `SignIn/WorkAccountSignIn.atoms.ts`, `People/AddPerson.atoms.ts`, `AuditEvents/AuditEvents.atoms.ts` |
| Parts of screens the report does name | `SignIn/EmailCodeSignIn.screen.tsx`, `VerifyAddress.screen.tsx`, `VerifyAddressDialog.component.tsx`, `SignInViewPanel.component.tsx`, `SignInSubmit.component.tsx`, `LastLoginHint.component.tsx`, `TestAccountsCard.component.tsx`, `Turnstile.browser.ts`, `OrganizationSlug.browser.ts`, `Device/DeviceActions.component.tsx`, `People/AddPerson.component.tsx`, `AuditEvents/AuditEventsTable.component.tsx` |
| Values | `SignIn/values/OrganizationNameRefused.value.ts`, `ShownForm.value.ts`, `SignInView.value.ts`, `People/values/PersonRow.value.ts`, `RoleChange.value.ts` |

`Session/Attempt.rules.ts` matters to a port: it is why a refused try keeps what the person typed, and a state
machine that replaces the loose atoms must keep that.

### ui-sdk parts with no wrapper

Report 07 names seven. The installed docs have 20 component pages with no file in the kit: autocomplete,
color-picker, date-input, date-picker, file-input, image-cropper, listbox, meter, number-input, password-input,
preferences, rating, segmented-control, time-input, timeline, token-input, toolbar, tree, trigger-menu, waterfall
(`node_modules/@ui-sdk/react/docs/components` against
[the kit's components](../../../packages/foundation/ui-system/ui/src/components)). For auth, beyond report 07's list,
`timeline` fits a recovery or session history. The rest do not bear on auth.

### Two ideas from pages no report read

- **Capability told with the read.** The EffectCN organization adapter returns `creationEligibility` beside the
  list it reads, as advice the server still enforces
  (`apps/docs/content/docs/effectcn/plugins/organization/adapter-reference.mdx`). We already do this once: the
  account-recovery answer says `canReview`
  ([RecoveryHistory.component.tsx](../../../packages/access/web/src/Session/RecoveryHistory.component.tsx):167). It is
  a third option for report 01's flags question: a screen's own read says what it may offer, and `SignInFeatures`
  stays for the signed-out page.
- **Seeing social sign-in without a live provider.** Their testing page points a provider at `oauth2-mock-server`
  through Better Auth's Generic OAuth plugin, in tests only
  (`apps/docs/content/shared/ui/concepts/testing.mdx`). We have neither (search of `package.json` and the host:
  0 lines). Today the Google and Microsoft buttons are seen only on the integration stage, and the live sign-ins are
  Benjamin's to run
  ([agents run Stripe and Dub, Benjamin runs the sign-ins](../../../goals/better-auth-plugins/decisions/2026-12-14-agents-run-stripe-and-dub-benjamin-runs-the-sign-ins.md)).
  It would be a new dev dependency and a test-only plugin.

## The open questions

The eight reports hand up 49 questions. With duplicates merged, the answered ones dropped and two new ones added,
34 remain.

### Dropped: a recorded decision or Benjamin's capture already answers

| Question | From | Answered by |
| --- | --- | --- |
| Should signing out end one account or all? | 02 | [Sign out of all accounts on this browser](../../../decisions/2026-12-05-sign-out-all-accounts-on-this-browser.md): the menu's action signs out all, with that label. Ending one account is already in the accounts dialog |
| Do API keys get a screen? | 01, 04, 05, 06, 08 | [Keys have no screen yet](../../../decisions/2026-12-05-keys-have-no-screen-yet.md): "No screen in this step". A page is a reversal only he can make |
| Do OAuth or MCP clients get a screen? | 05, 08 | [An organization admin registers an MCP client through the API](../../../decisions/2026-12-05-an-organization-admin-registers-an-mcp-client-through-the-api.md): "Admin API only" |
| A billing page? | 01 | [The billing page comes with the plans](../../../decisions/2026-12-05-the-billing-page-comes-with-the-plans.md) |
| Name change and avatar upload? | 01, 07 | `/update-user` is closed on purpose ([AuthOptions.config.ts](../../../packages/access/host/src/AuthOptions.config.ts):601-606), and a username was added "without reopening the general profile update" ([members claim their own sign-in usernames](../../../decisions/2026-12-05-members-claim-their-own-sign-in-usernames.md)) |
| Invitations? | 01, 06 | [The invitation delivery credit is withdrawn](../../../goals/better-auth-plugins/decisions/2026-12-16-the-invitation-delivery-credit-is-withdrawn.md): "No screen of the app sends invitations" |
| An emailed code as second factor or way back? | 03 | [A lost second factor is recovery codes, then an operator](../../../decisions/2026-12-05-a-lost-second-factor-is-recovery-codes-then-an-operator.md) |
| Port, depend or copy? | 06, 08 | his capture asks for a port "over to our own standards" ([CAPTURE.md](../CAPTURE.md)), and effect/ui is out by two decisions ([effect/ui is not used](../../alchemy-domain/decisions/2026-12-03-effect-ui-is-not-used.md), [React first, effect/ui when stable](../../builder-runtime/decisions/2026-12-09-the-description-and-react-first-and-effect-ui-when-stable.md)). The capture is not a decision file: the packet should record it as its first decision, without asking again |
| Where does a founding operator work? | (new) | the CLI of move 9 ([a named operator's session reaches AdminApi](../../alchemy-domain/decisions/2026-12-15-a-named-operators-session-reaches-admin-api.md)) |

### Constrained, not answered

- **Forgotten password on D1.** An operator or admin reset is closed by decision (see "What changes for the plan",
  3). The options left are: wait for PostgreSQL, say on the page who to ask, or turn mail on for D1.
- **A result card for a failed provider return.** A sign-in refusal is "Red line, no title" by decision
  ([how sign-in shows a refusal](../../../decisions/2026-11-29-how-sign-in-shows-a-refusal.md)). A card with a title
  would be a change of that for one class of refusal. A sentence per reason in the red line needs no new decision.
- **Teams and roles moving off People.** A team is a group "that admins manage on People"
  ([a team is a group](../../../decisions/2026-12-05-a-team-is-a-group-and-a-defined-role-sits-under-the-three.md)).
  Views under People agree with it; moving them to an organization page would not.
- **Showing the typed address in a code step.** The sentence may not say a code was sent
  ([only a verified account resets by code](../../../decisions/2026-12-05-only-a-verified-account-resets-its-password-by-code.md)).
- **Two organizations with one name.** Self-service creation closes per stage once an operator founds there
  ([create-organization closes per stage](../../../decisions/2026-12-16-create-organization-closes-per-stage-with-words-for-a-new-account.md)),
  so the question reaches only stages where creation is still open.

### Ranked by consequence

Rank 1 sets the size of the goal, ranks 2 to 6 set its shape, and the rest are choices inside it.

| # | Question | From | Options | Lean | Why it ranks here |
| --- | --- | --- | --- | --- | --- |
| 1 | Which capabilities with a server and no screen get a screen in this goal? | 01, 04, 06, 08 | Sessions and change password; those plus connected applications; those plus an operators area; none, only redo what exists | Sessions and change password, plus connected applications | Sets the size. Keys, clients, billing, invitations and name change are already answered "no". Delete account, linked accounts and SSO are asked below |
| 2 | Where do a person's account settings live? | 01, 02, 04, 07 | One settings page with sections and its section in the address; a page for security and sessions with theme and language left in the menu; keep the dialogs | A page, with theme, language and sign out left in the menu | Every other screen hangs off it. Also decides where an account with no organization reaches its settings (it has no sidebar today) |
| 3 | When the server asks for a fresh sign-in, how does a person prove it is them? | 04, and 2 above | A prompt in place (password, passkey or email code); sign out and back in; set `freshAge` to the session's length | A prompt in place | Without it a sessions list is refused for six days of seven, and adding a passkey already is. Signing out would end every account on the browser |
| 4 | A forgotten password where no mail is sent (production and previews today) | 01, 02 | Wait for the PostgreSQL stages; say on the sign-in page who to ask; turn mail on for D1 | Say who to ask now | The only gap that locks a person out. The admin-reset option is closed by decision |
| 5 | Are the existing multi-step flows re-modelled as `<Stem>.state.ts` machines, or only those the port rewrites? | 06, 08 | Every existing flow; only the rewritten screens; new flows only | Only the rewritten screens | Decides how much security-sensitive code moves in one pull request |
| 6 | How does a screen know its stage serves a capability? | 01, and the adapter reference | A flag in `SignInFeatures` for each capability that differs by stage; the screen's own read says what it may offer; no flag, a 404 shows as a refusal | A flag only where stages differ | Three stage classes serve three route sets; a ported screen calls routes that answer 404 otherwise. Changes the contract |
| 7 | Where do the operator's acts live, and how is a session an operator opened shown? | 04 | An operators page for named operators plus a banner; inside settings plus a banner; only the banner and Stop | Only the banner and Stop in this goal | The decision promises the session "is marked" and no screen shows it. The browser's contract lacks the mark, so even the banner is a contract change |
| 8 | Does the second factor become a step inside sign-in, in place of the page load to `/?verify=authenticator`? | 03, 06 | A step inside sign-in; keep the navigation | A step inside sign-in | Changes the driver's sign-in from void to an outcome, and what a person sees after the password |
| 9 | Does the driver gain outcome cases for what is not a refusal (challenge required, prompt cancelled, fresh sign-in needed)? | 06 | Keep `BetterAuthRefused` and add those cases; outcome unions throughout; leave it | Keep it and add the cases | Follows from 3 and 8; ours already says more than theirs on a refusal |
| 10 | Where does a member see and end what outside callers hold? | 05 | A connected-applications section (consents only); one place that also lists agents; change the consent page's sentence | A section for consents | The consent page says "You can revoke it later." and nothing revokes. If 1 says no, the sentence must change |
| 11 | May a person turn their authenticator off, or get new recovery codes? | 01, 04 | Stay closed; new codes only; both | New codes only | Both routes are closed. A person who used most of ten codes has only an operator |
| 12 | What frame do the device and consent pages get? | 02 | A small frame naming the account and organization, with a way to switch; the full shell; none | The small frame | The grant is stored against the active organization and the page does not say which |
| 13 | Does an organization get a page for its name, and does SSO live there? | 05 | A page: admins rename, others read; with SSO connections and domain check on stages that serve SSO; nothing | A page for the name; SSO asked with it | Rename is open by decision with no screen. The SSO panel was left "an open product question for Benjamin" |
| 14 | Does each signed-out view get its own address? | 03 | An address per view; keep the view in memory | An address per view | A refresh in the reset step returns to the password form today. Same mechanism as the settings sections in 2 |
| 15 | Do the auth words move into catalogues with Spanish filled? | 08 | Every sentence; only rewritten screens; later | Only rewritten screens | A Spanish reader sees English on sign-in today; the decided sentences stay word for word either way |
| 16 | A QR code at enrolment, and its encoder | 06, 07 | Add `uqr` behind a rule file; write our own; text key with a copy button | Add the encoder | No server change is needed. A new dependency is his by [kit.md](../../../docs/kit.md):478-479, and black on white is outside the theme's tokens |
| 17 | Is the top-left dialog fixed now, on its own, and what is a dialog on a phone? | 02 | Fix centring in the kit now, decide phone sheets here; fix inside the goal; centre everywhere, no sheet | Fix it now | It is a fault of every dialog in the app since 2026-12-09, with a known cause. Only the phone sheet is a choice |
| 18 | Is People one page or views for people, teams and roles? | 05 | Three views under People; one page with sections; move teams and roles to the organization page | Three views under People | The third option runs against the decision that teams are managed on People |
| 19 | A strength hint on a new-password box | 03, 06, 07 | Advice only, in token colours; refuse a weak one; none | Advice only | A threshold on screen the server does not enforce |
| 20 | May a person see linked Google and Microsoft sign-ins, and unlink one? | 04 | Read only; allow unlink but never the last way in; no card | Read only | `/list-accounts` is served on D1 only, so it also needs 6 |
| 21 | Where does the MIT notice for ported material live? | 06 | One notice file plus a line in each ported file; the file only; the lines only | Both | Needed before the first ported file is committed |
| 22 | Does the code mail say what the code is for? | (new) | One mail per purpose, in the reader's language; keep one mail and reword it neutrally; leave it | One mail per purpose | A person resetting a password reads "sign-in code". The words are his |
| 23 | Where is a failed provider return said? | 03 | A sentence per reason in the red line; a result card with one next action | A sentence per reason | The card changes a decided presentation |
| 24 | May a code step show the typed address back, in conditional words? | 03 | Show it; keep the sentence without it | Show it | Catches a typo before the wait; wording is his |
| 25 | Does "Sign in on another browser" stay a typed 32-character code? | 02 | Add a copy button; add a copy button and a link or QR that carries the code; drop the feature | A copy button | A link changes who can redeem; that part is a security choice |
| 26 | What does a banned account read at sign-in? | (new) | Its own sentence; the fallback as now | Its own sentence | Operators may ban by decision and no word exists |
| 27 | May two organizations carry one name? | 02 | Refuse a name in use; allow and tell them apart; allow as now | Allow as now | Reaches only stages where self-service creation is still open |
| 28 | Provider marks: one colour or brand colours? | 07 | `currentColor`; brand colours through new tokens; words only | `currentColor` | The lint refuses hex fills |
| 29 | How is the last-used method marked? | 03 | A badge on the control; the sentence under it | A badge | Wording on screen only |
| 30 | How is an organization told apart in the switcher? | 05 | Initials in a square; the same mark; an uploaded logo | Initials | Small; a logo needs storage |
| 31 | Email-first sign-in where SSO is served? | 03 | Keep the work-account view and keep the typed address; email-first | Keep the view | Adds a step for everyone on those stages |
| 32 | A button that opens the person's mail provider | 03 | None; a short list of our own; the third-party dataset | None in this goal | A dependency or a list to keep for one button |
| 33 | Does any action ask the person to type words to confirm? | 07 | None; delete account or organization only; every destructive action | None | Moot unless 1 adds a destructive action |
| 34 | Does person-session's hold cover the building? | 01, 08 | No: a hand port adds no law and no vendored library; yes, building waits; research goes on, building waits | No | He asked for an implementation goal on 2026-12-16 with the hold in force. A port by hand meets neither held thing |

Two smaller choices fall out of the pages no report read and need no dialog round now: notice mails (password or
address changed, a new device) are out of this goal unless he asks, and the mock OAuth provider for tests is a
dependency to raise only if the Google and Microsoft buttons are redrawn.

## Not checked

- Nothing new was seen on screen. Report 02's measurements, focus readings and console errors stand on its own run.
- The live demos, the Storybook and the hosted demo of better-auth-ui were not opened.
- Report 06's count of 272 tagged unions and its inventory of machines were not recounted.
- Report 08's decision tables were not re-read row by row; 32 decisions were read through their question, answer and
  rationale.
- The React, Solid, HeroUI and Zaidan docs sections (290 pages) were not read.
- No request was sent to any server. The fresh-session refusal of `/list-sessions` is read from the installed source,
  not provoked.
- That the dialog would centre once the margin is restored was not tried.
- What a banned account actually reads at sign-in was not seen; the missing code is read from the files.
- The People files on `main` after #2049 and #2062 were read by search only (where the cited lines moved to), not
  reviewed.
- `bun run check` was not run; only `bun run beep docs check`.
