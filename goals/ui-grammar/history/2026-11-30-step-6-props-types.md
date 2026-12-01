---
type: History
title: "Step 6, props-types: an exported component takes <Component>Props, declared in its file"
description: The props-types law and the finder change it carries (Benjamin's ruling that a capitalised function is a component whatever its body draws), what the law reads and leaves out, its ledgers by package with two real examples each, what was proven by breaking it, and what was not checked.
from: goals/ui-grammar
---

# props-types, 2026-11-30

One law of step 6 ([PLAN.md](../PLAN.md), "Step 6, the laws in order"), on the branch
`ui-grammar/step-6-props-types`, cut from main after the groundwork (pull request 390). The rule is Benjamin's of
2026-11-29
([four smaller conventions](../../../explorations/module-taxonomy/decisions/2026-11-29-four-smaller-conventions-join-the-ui-grammar.md)):
an exported component's props are a named type `<Component>Props` in the same file. It need not be exported.

## The finder, first

`internal/uiComponentsCode.ts` counted a component by JSX in its own body, `memo` or `forwardRef`. Benjamin ruled on
2026-11-30 that a capitalised function drawn as JSX is a component whether or not its body draws JSX, naming six:
`ThemeProvider`, `EventDate`, `ConfirmedDate`, `DecisionDate`, `ActiveCell`, `LotTrackedCell`. The ruling's words are
"drawn as JSX in its file, or exported from a `.component.tsx`", and three of the six are neither: `ThemeProvider` is
exported from `Theme.tsx` and drawn in the app, and `ActiveCell` and `LotTrackedCell` are handed to the table as
`cell`, never drawn in `ItemsPage.screen.tsx`. The finder reads the rule its six cases need, which Benjamin then
chose by dialog over the two narrower readings (2026-11-30, "every capitalised function at the top of a UI .tsx is a
component", in explorations/module-taxonomy/decisions):

- every capitalised function at the top of a `.tsx` (a declaration, or a `const` bound to an arrow or a function
  expression), whatever its body draws. On 2026-11-30 that adds exactly the six, nothing else: every other capitalised
  top-level function in a house `.tsx` already drew JSX;
- inside another function, one with JSX in its body or drawn in the file (`<Inner />`);
- `memo(…)` and `forwardRef(…)` around any function;
- a `const` bound to any other value that the file draws as JSX: declared `value`, with no props. That is the ten
  `lazyScreen` constants (five in `ItemsPage.screen.tsx` and `ImportPage.screen.tsx`, five in the app's
  `App.component.tsx` and `Workspace.component.tsx`) and the review kit's `PhoneDrawer` (`React.lazy`), each drawn
  where it is declared. `component-names` reads them (Benjamin's ruling of the same day on a lazy screen constant).
  This branch is wider than that ruling's words ("a module-level const made with lazyScreen(...) in a screen"): any
  depth, any file, any value drawn. At depth `any` the vendored kit gains `Comp` (`const Comp = asChild ? Slot :
  "span"`) and the `*Primitive` constants; that is for `component-names` to settle, and props-types never sees it;
- a default export with no name (`export default function (…)`, `export default (…) => …`) that draws JSX, found under
  the empty name, so no law passes it unread (a reviewer found it escaped every law). No house file has one.

What props-types does with a drawn value: nothing. It has no parameter, so it has no props type to refuse, and the
one exported among them (`PhoneDrawer`) passes.

The old test that called `export const Format = (n: number) => String(n)` no component now calls it `format`; a new
test says the capitalised `Format` is one. The question of the ruling's words against its six cases was put to
Benjamin, who chose the rule as built.

## What the law reads

Every `.tsx` git would commit in a UI package's `src/` and in an app's `src/web/` (`uiPackages`), `internal/`
included. Left out: tests (`isTest`), the kit's vendored `src/components/` and `src/hooks/`, `.ts` files, and every
package that is not UI. Of each file it reads the exported components (a named export, under any name, and the
default), by the name each is declared under. It does not read a component the file does not export, a re-export, or
a component with no parameter.

A props type passes when it is a type reference named `<Component>Props`, type arguments not read, and the file
declares that name at its top as a type alias or an interface, exported or not. It is refused, each with its own
sentence, when it is an inline type literal (`inline`), another type written in place, an intersection or a union
(`written`), a type of another name, `Omit<…>` and `React.ComponentProps<"div">` among them (`misnamed`), or
`<Component>Props` that the file does not declare (`elsewhere`). A default export with no name that takes props is
refused as `anonymous` and asked for a name. Where the type written in place or of another name is built on
`<Component>Props` itself (`PanelProps & { … }`, `Readonly<PanelProps>`), the sentence says to write what it adds in
the declaration of `<Component>Props`, never to alias it as itself, which would not compile.

## The ledgers: 59 components in 36 files

The first run on this branch found 59 places in 36 files. The critic recounted 58 in 35; the one more is
`ThemeProvider` in `packages/foundation/ui-system/ui/src/Theme.tsx`, which the finder change adds. Every other file
and number is the critic's.

| Package | Files | Components | Two of them |
| --- | --- | --- | --- |
| `packages/review` | 10 | 20 | `src/internal/parts.tsx` 8 (`ColumnText` at 305, inline); `src/ReviewRegion.component.tsx` 1 (`ReviewRegionProps`, declared in `internal/schema/props.ts`: `elsewhere`) |
| `packages/catalog/web` | 12 | 15 | `src/internal/CellForms.tsx` 2 (`DimensionsForm`, `VendorsForm` take `CellFormProps`: `misnamed`); `src/TableAssistant.screen.tsx` 1 (inline) |
| `packages/foundation/ui-system/ui` | 7 | 11 | `src/Skeletons.component.tsx` 3; `src/Theme.tsx` 1 (`ThemeProvider`, inline) |
| `packages/foundation/ui-system/form` | 1 | 6 | `src/FormHook.component.tsx` 6 (`TextField` at 159, `FormProblem`, `SubmitButton` among them) |
| `apps/inventory` | 4 | 4 | `src/web/components/app/AppShell.component.tsx` 1; `src/web/components/app/SignedIn.component.tsx` 1 |
| `packages/access/web` | 2 | 3 | `src/SignIn.screen.tsx` 2 (`SignIn`, `CreateOrganization`); `src/AuditEvents.screen.tsx` 1 |

The pilot passes: `PageHeader.component.tsx`, `Views.component.tsx` and `Notices/KeptNotices.component.tsx` hold no
place.

## What was proven

Each rule was broken once and its test seen to fail, then restored: the finder without its top-of-module rule (the
six), without its drawn value (`lazyScreen`), without a drawn nested function; the law passing an imported
`<Component>Props`, reading components it does not export, reading tests, not holding its ledger against main, and
passing a file its ledger does not list. After the review: the finder without its nameless default export, and the
sentence without its test for a type built on `<Component>Props`, each failed its test.

## Not checked

- No screen changes, so nothing was looked at on screen.
- The law takes no file arguments (`laws props-types <file>`), so no edit hook answers it at once; it runs in
  `bun run check` as the other ledgered laws do.
- CI's step that runs the ledgered laws again against the last passing push (`ci.yml`, eight laws by name) does not
  name it, as it does not name `refs` or `block-files`.
