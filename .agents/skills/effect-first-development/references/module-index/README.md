# Effect module index

Generated from effect 4.2.1 by `bun run beep effect-idioms index --write`. Do not edit by hand.

Every public module of the installed `effect` package and every installed `@effect/*` package, grouped by the need it answers, so finding the module for a need is one lookup: `bun run beep effect-idioms lookup resilience`. A module that answers several needs is listed in each of their slices.

To regenerate after an Effect bump, run `bun run beep effect-idioms index --write` and commit the result. The needs of each module, the excluded modules and the repo homes come from the curated tables in `packages/tooling/tool/cli/src/commands/EffectIdioms/EffectModuleNeeds.data.ts`; the generator fails while an installed module is in neither the needs nor the exclusion table, or a table names a module that is not installed. `bun run beep effect-idioms index --check` fails when these files differ from what the installed packages would generate, and the repo-cli test `EffectIdiomsIndex.test.ts` makes the same comparison.

A summary is the first sentence of the module's leading documentation comment in its installed `src` file. An `@effect/*` package whose `src/index.ts` has no prose falls back to its `package.json` description; a module with neither shows (no summary shipped). The Repo home column names the `@beep/*` workspace package the repo uses for that need instead of, or on top of, the Effect module.

| Need | Slice | Modules |
| --- | --- | --- |
| time & scheduling | [time.md](time.md) | 9 |
| resilience (retry, timeout, rate limit, circuit breaker) | [resilience.md](resilience.md) | 5 |
| concurrency & coordination | [concurrency.md](concurrency.md) | 22 |
| caching & request batching | [caching.md](caching.md) | 13 |
| collections & graphs | [collections.md](collections.md) | 17 |
| mutable state & transactions (Ref, Tx*) | [mutable-state.md](mutable-state.md) | 28 |
| numbers, money & sizes | [numbers.md](numbers.md) | 6 |
| text, formats & encoding | [text.md](text.md) | 37 |
| comparison, hashing & identity | [comparison.md](comparison.md) | 16 |
| streaming | [streaming.md](streaming.md) | 16 |
| files, processes & terminal | [files-processes.md](files-processes.md) | 22 |
| network, HTTP & RPC | [network.md](network.md) | 110 |
| storage (sql, persistence, eventlog) | [storage.md](storage.md) | 42 |
| config & secrets | [config.md](config.md) | 10 |
| crypto | [crypto.md](crypto.md) | 25 |
| observability | [observability.md](observability.md) | 26 |
| CLI | [cli.md](cli.md) | 16 |
| AI | [ai.md](ai.md) | 30 |
| distributed (cluster, workflow, workers) | [distributed.md](distributed.md) | 58 |
| modeling (Schema, Brand, Match, Option, Result) | [modeling.md](modeling.md) | 39 |
| wiring & runtime (Layer, Context, Scope) | [wiring.md](wiring.md) | 16 |
| testing | [testing.md](testing.md) | 11 |

## Excluded modules

| Module | Reason |
| --- | --- |
| `@effect/tsgo` | The Effect language service binary and its lint presets: editor and CI tooling, no runtime module. |
| `effect/HKT` | Type-level plumbing for higher-kinded generic code; no program need imports it directly. |
| `effect/NonEmptyIterable` | Type-level marker for non-empty iterables; it ships no runtime operations to look up. |
| `effect/Pipeable` | The shared `pipe` method protocol every Effect data type already implements. |
| `effect/Types` | Compile-time utility types; no runtime need. |
| `effect/Unify` | Type-level unification protocol for Effect's own data types. |
| `effect/Utils` | Generator and variance internals behind `gen` APIs; documented as not for application code. |
| `effect/schema/SchemaCompiler/runtime` | Runtime support imported only by modules the schema AOT compiler generates. |
| `effect/ui/Command` | Effect's own UI framework (effect/ui, new in 4.2); the app renders with React and @effect/atom-react (docs/ui.md). |
| `effect/ui/Component` | Effect's own UI framework (effect/ui, new in 4.2); the app renders with React and @effect/atom-react (docs/ui.md). |
| `effect/ui/Feature` | Effect's own UI framework (effect/ui, new in 4.2); the app renders with React and @effect/atom-react (docs/ui.md). |
| `effect/ui/Head` | Effect's own UI framework (effect/ui, new in 4.2); the app renders with React and @effect/atom-react (docs/ui.md). |
| `effect/ui/MessageLog` | Effect's own UI framework (effect/ui, new in 4.2); the app renders with React and @effect/atom-react (docs/ui.md). |
| `effect/ui/Mount` | Effect's own UI framework (effect/ui, new in 4.2); the app renders with React and @effect/atom-react (docs/ui.md). |
| `effect/ui/Query` | Effect's own UI framework (effect/ui, new in 4.2); the app renders with React and @effect/atom-react (docs/ui.md). |
| `effect/ui/QueryPersistence` | Effect's own UI framework (effect/ui, new in 4.2); the app renders with React and @effect/atom-react (docs/ui.md). |
| `effect/ui/Renderer` | Effect's own UI framework (effect/ui, new in 4.2); the app renders with React and @effect/atom-react (docs/ui.md). |
| `effect/ui/Route` | Effect's own UI framework (effect/ui, new in 4.2); the app renders with React and @effect/atom-react (docs/ui.md). |
| `effect/ui/Router` | Effect's own UI framework (effect/ui, new in 4.2); the app renders with React and @effect/atom-react (docs/ui.md). |
| `effect/ui/RouterStack` | Effect's own UI framework (effect/ui, new in 4.2); the app renders with React and @effect/atom-react (docs/ui.md). |
| `effect/ui/Subscription` | Effect's own UI framework (effect/ui, new in 4.2); the app renders with React and @effect/atom-react (docs/ui.md). |
| `effect/ui/UiAtom` | Effect's own UI framework (effect/ui, new in 4.2); the app renders with React and @effect/atom-react (docs/ui.md). |
| `effect/ui/UiHttpApi` | Effect's own UI framework (effect/ui, new in 4.2); the app renders with React and @effect/atom-react (docs/ui.md). |
| `effect/ui/UiRpc` | Effect's own UI framework (effect/ui, new in 4.2); the app renders with React and @effect/atom-react (docs/ui.md). |
| `effect/ui/UiSchema` | Effect's own UI framework (effect/ui, new in 4.2); the app renders with React and @effect/atom-react (docs/ui.md). |
| `effect/ui/UiStruct` | Effect's own UI framework (effect/ui, new in 4.2); the app renders with React and @effect/atom-react (docs/ui.md). |
| `effect/ui/Validation` | Effect's own UI framework (effect/ui, new in 4.2); the app renders with React and @effect/atom-react (docs/ui.md). |
| `effect/ui/View` | Effect's own UI framework (effect/ui, new in 4.2); the app renders with React and @effect/atom-react (docs/ui.md). |
| `effect/ui/Virtualizer` | Effect's own UI framework (effect/ui, new in 4.2); the app renders with React and @effect/atom-react (docs/ui.md). |
| `effect/ui/html/BrowserHost` | The HTML host of Effect's own UI framework (effect/ui, new in 4.2); the app's screens are React (docs/ui.md). |
| `effect/ui/html/BrowserRouter` | The HTML host of Effect's own UI framework (effect/ui, new in 4.2); the app's screens are React (docs/ui.md). |
| `effect/ui/html/Canvas` | The HTML host of Effect's own UI framework (effect/ui, new in 4.2); the app's screens are React (docs/ui.md). |
| `effect/ui/html/Html` | The HTML host of Effect's own UI framework (effect/ui, new in 4.2); the app's screens are React (docs/ui.md). |
| `effect/ui/html/HtmlCommand` | The HTML host of Effect's own UI framework (effect/ui, new in 4.2); the app's screens are React (docs/ui.md). |
| `effect/ui/html/HtmlFiles` | The HTML host of Effect's own UI framework (effect/ui, new in 4.2); the app's screens are React (docs/ui.md). |
| `effect/ui/html/HtmlHead` | The HTML host of Effect's own UI framework (effect/ui, new in 4.2); the app's screens are React (docs/ui.md). |
| `effect/ui/html/HtmlHydrate` | The HTML host of Effect's own UI framework (effect/ui, new in 4.2); the app's screens are React (docs/ui.md). |
| `effect/ui/html/HtmlImages` | The HTML host of Effect's own UI framework (effect/ui, new in 4.2); the app's screens are React (docs/ui.md). |
| `effect/ui/html/HtmlKeyboard` | The HTML host of Effect's own UI framework (effect/ui, new in 4.2); the app's screens are React (docs/ui.md). |
| `effect/ui/html/HtmlMount` | The HTML host of Effect's own UI framework (effect/ui, new in 4.2); the app's screens are React (docs/ui.md). |
| `effect/ui/html/HtmlScheduler` | The HTML host of Effect's own UI framework (effect/ui, new in 4.2); the app's screens are React (docs/ui.md). |
| `effect/ui/html/HtmlServer` | The HTML host of Effect's own UI framework (effect/ui, new in 4.2); the app's screens are React (docs/ui.md). |
| `effect/ui/html/HtmlServerHttp` | The HTML host of Effect's own UI framework (effect/ui, new in 4.2); the app's screens are React (docs/ui.md). |
| `effect/ui/html/HtmlServerVite` | The HTML host of Effect's own UI framework (effect/ui, new in 4.2); the app's screens are React (docs/ui.md). |
| `effect/ui/html/HtmlSubscription` | The HTML host of Effect's own UI framework (effect/ui, new in 4.2); the app's screens are React (docs/ui.md). |
| `effect/ui/html/Markdown` | The HTML host of Effect's own UI framework (effect/ui, new in 4.2); the app's screens are React (docs/ui.md). |
| `effect/ui/html/MarkdownParser` | The HTML host of Effect's own UI framework (effect/ui, new in 4.2); the app's screens are React (docs/ui.md). |
| `effect/ui/html/MarkdownVite` | The HTML host of Effect's own UI framework (effect/ui, new in 4.2); the app's screens are React (docs/ui.md). |
| `effect/ui/html/testing/BrowserCase` | Test doubles for Effect's own HTML renderer (effect/ui, new in 4.2); the app's screens are React, tested with Testing Library and Playwright. |
| `effect/ui/html/testing/HtmlLocator` | Test doubles for Effect's own HTML renderer (effect/ui, new in 4.2); the app's screens are React, tested with Testing Library and Playwright. |
| `effect/ui/html/testing/HtmlPlay` | Test doubles for Effect's own HTML renderer (effect/ui, new in 4.2); the app's screens are React, tested with Testing Library and Playwright. |
| `effect/ui/html/testing/HtmlScene` | Test doubles for Effect's own HTML renderer (effect/ui, new in 4.2); the app's screens are React, tested with Testing Library and Playwright. |
| `effect/ui/html/testing/Ssr` | Test doubles for Effect's own HTML renderer (effect/ui, new in 4.2); the app's screens are React, tested with Testing Library and Playwright. |
| `effect/ui/html/testing/TestAnimationFrames` | Test doubles for Effect's own HTML renderer (effect/ui, new in 4.2); the app's screens are React, tested with Testing Library and Playwright. |
| `effect/ui/html/testing/TestFiles` | Test doubles for Effect's own HTML renderer (effect/ui, new in 4.2); the app's screens are React, tested with Testing Library and Playwright. |
| `effect/ui/html/testing/TestGlobalEvents` | Test doubles for Effect's own HTML renderer (effect/ui, new in 4.2); the app's screens are React, tested with Testing Library and Playwright. |
| `effect/ui/html/testing/TestHtmlHost` | Test doubles for Effect's own HTML renderer (effect/ui, new in 4.2); the app's screens are React, tested with Testing Library and Playwright. |
| `effect/ui/html/testing/TestImages` | Test doubles for Effect's own HTML renderer (effect/ui, new in 4.2); the app's screens are React, tested with Testing Library and Playwright. |
| `effect/ui/html/testing/TestMediaQueries` | Test doubles for Effect's own HTML renderer (effect/ui, new in 4.2); the app's screens are React, tested with Testing Library and Playwright. |
| `effect/ui/kit/Accordion` | A component of Effect's own UI kit (effect/ui, new in 4.2); the app composes @inventory/ui (docs/ui.md). |
| `effect/ui/kit/AlertDialog` | A component of Effect's own UI kit (effect/ui, new in 4.2); the app composes @inventory/ui (docs/ui.md). |
| `effect/ui/kit/Autocomplete` | A component of Effect's own UI kit (effect/ui, new in 4.2); the app composes @inventory/ui (docs/ui.md). |
| `effect/ui/kit/Avatar` | A component of Effect's own UI kit (effect/ui, new in 4.2); the app composes @inventory/ui (docs/ui.md). |
| `effect/ui/kit/Button` | A component of Effect's own UI kit (effect/ui, new in 4.2); the app composes @inventory/ui (docs/ui.md). |
| `effect/ui/kit/Calendar` | A component of Effect's own UI kit (effect/ui, new in 4.2); the app composes @inventory/ui (docs/ui.md). |
| `effect/ui/kit/Checkbox` | A component of Effect's own UI kit (effect/ui, new in 4.2); the app composes @inventory/ui (docs/ui.md). |
| `effect/ui/kit/CheckboxGroup` | A component of Effect's own UI kit (effect/ui, new in 4.2); the app composes @inventory/ui (docs/ui.md). |
| `effect/ui/kit/Collapsible` | A component of Effect's own UI kit (effect/ui, new in 4.2); the app composes @inventory/ui (docs/ui.md). |
| `effect/ui/kit/Combobox` | A component of Effect's own UI kit (effect/ui, new in 4.2); the app composes @inventory/ui (docs/ui.md). |
| `effect/ui/kit/ContextMenu` | A component of Effect's own UI kit (effect/ui, new in 4.2); the app composes @inventory/ui (docs/ui.md). |
| `effect/ui/kit/DateField` | A component of Effect's own UI kit (effect/ui, new in 4.2); the app composes @inventory/ui (docs/ui.md). |
| `effect/ui/kit/DatePicker` | A component of Effect's own UI kit (effect/ui, new in 4.2); the app composes @inventory/ui (docs/ui.md). |
| `effect/ui/kit/Dialog` | A component of Effect's own UI kit (effect/ui, new in 4.2); the app composes @inventory/ui (docs/ui.md). |
| `effect/ui/kit/DirectionProvider` | A component of Effect's own UI kit (effect/ui, new in 4.2); the app composes @inventory/ui (docs/ui.md). |
| `effect/ui/kit/Dismissal` | A component of Effect's own UI kit (effect/ui, new in 4.2); the app composes @inventory/ui (docs/ui.md). |
| `effect/ui/kit/Drawer` | A component of Effect's own UI kit (effect/ui, new in 4.2); the app composes @inventory/ui (docs/ui.md). |
| `effect/ui/kit/Field` | A component of Effect's own UI kit (effect/ui, new in 4.2); the app composes @inventory/ui (docs/ui.md). |
| `effect/ui/kit/Fieldset` | A component of Effect's own UI kit (effect/ui, new in 4.2); the app composes @inventory/ui (docs/ui.md). |
| `effect/ui/kit/FileDrop` | A component of Effect's own UI kit (effect/ui, new in 4.2); the app composes @inventory/ui (docs/ui.md). |
| `effect/ui/kit/Form` | A component of Effect's own UI kit (effect/ui, new in 4.2); the app composes @inventory/ui (docs/ui.md). |
| `effect/ui/kit/Input` | A component of Effect's own UI kit (effect/ui, new in 4.2); the app composes @inventory/ui (docs/ui.md). |
| `effect/ui/kit/ListNavigation` | A component of Effect's own UI kit (effect/ui, new in 4.2); the app composes @inventory/ui (docs/ui.md). |
| `effect/ui/kit/Menu` | A component of Effect's own UI kit (effect/ui, new in 4.2); the app composes @inventory/ui (docs/ui.md). |
| `effect/ui/kit/Menubar` | A component of Effect's own UI kit (effect/ui, new in 4.2); the app composes @inventory/ui (docs/ui.md). |
| `effect/ui/kit/Meter` | A component of Effect's own UI kit (effect/ui, new in 4.2); the app composes @inventory/ui (docs/ui.md). |
| `effect/ui/kit/NavigationLinks` | A component of Effect's own UI kit (effect/ui, new in 4.2); the app composes @inventory/ui (docs/ui.md). |
| `effect/ui/kit/NavigationMenu` | A component of Effect's own UI kit (effect/ui, new in 4.2); the app composes @inventory/ui (docs/ui.md). |
| `effect/ui/kit/NumberField` | A component of Effect's own UI kit (effect/ui, new in 4.2); the app composes @inventory/ui (docs/ui.md). |
| `effect/ui/kit/OTPField` | A component of Effect's own UI kit (effect/ui, new in 4.2); the app composes @inventory/ui (docs/ui.md). |
| `effect/ui/kit/Popover` | A component of Effect's own UI kit (effect/ui, new in 4.2); the app composes @inventory/ui (docs/ui.md). |
| `effect/ui/kit/Positioning` | A component of Effect's own UI kit (effect/ui, new in 4.2); the app composes @inventory/ui (docs/ui.md). |
| `effect/ui/kit/PreviewCard` | A component of Effect's own UI kit (effect/ui, new in 4.2); the app composes @inventory/ui (docs/ui.md). |
| `effect/ui/kit/Progress` | A component of Effect's own UI kit (effect/ui, new in 4.2); the app composes @inventory/ui (docs/ui.md). |
| `effect/ui/kit/RadioGroup` | A component of Effect's own UI kit (effect/ui, new in 4.2); the app composes @inventory/ui (docs/ui.md). |
| `effect/ui/kit/RangeCalendar` | A component of Effect's own UI kit (effect/ui, new in 4.2); the app composes @inventory/ui (docs/ui.md). |
| `effect/ui/kit/ScrollArea` | A component of Effect's own UI kit (effect/ui, new in 4.2); the app composes @inventory/ui (docs/ui.md). |
| `effect/ui/kit/Select` | A component of Effect's own UI kit (effect/ui, new in 4.2); the app composes @inventory/ui (docs/ui.md). |
| `effect/ui/kit/Separator` | A component of Effect's own UI kit (effect/ui, new in 4.2); the app composes @inventory/ui (docs/ui.md). |
| `effect/ui/kit/Slider` | A component of Effect's own UI kit (effect/ui, new in 4.2); the app composes @inventory/ui (docs/ui.md). |
| `effect/ui/kit/Sortable` | A component of Effect's own UI kit (effect/ui, new in 4.2); the app composes @inventory/ui (docs/ui.md). |
| `effect/ui/kit/SortableGroup` | A component of Effect's own UI kit (effect/ui, new in 4.2); the app composes @inventory/ui (docs/ui.md). |
| `effect/ui/kit/SortableList` | A component of Effect's own UI kit (effect/ui, new in 4.2); the app composes @inventory/ui (docs/ui.md). |
| `effect/ui/kit/Swipe` | A component of Effect's own UI kit (effect/ui, new in 4.2); the app composes @inventory/ui (docs/ui.md). |
| `effect/ui/kit/Switch` | A component of Effect's own UI kit (effect/ui, new in 4.2); the app composes @inventory/ui (docs/ui.md). |
| `effect/ui/kit/Tabs` | A component of Effect's own UI kit (effect/ui, new in 4.2); the app composes @inventory/ui (docs/ui.md). |
| `effect/ui/kit/TimeField` | A component of Effect's own UI kit (effect/ui, new in 4.2); the app composes @inventory/ui (docs/ui.md). |
| `effect/ui/kit/Toast` | A component of Effect's own UI kit (effect/ui, new in 4.2); the app composes @inventory/ui (docs/ui.md). |
| `effect/ui/kit/Toaster` | A component of Effect's own UI kit (effect/ui, new in 4.2); the app composes @inventory/ui (docs/ui.md). |
| `effect/ui/kit/Toggle` | A component of Effect's own UI kit (effect/ui, new in 4.2); the app composes @inventory/ui (docs/ui.md). |
| `effect/ui/kit/ToggleGroup` | A component of Effect's own UI kit (effect/ui, new in 4.2); the app composes @inventory/ui (docs/ui.md). |
| `effect/ui/kit/Toolbar` | A component of Effect's own UI kit (effect/ui, new in 4.2); the app composes @inventory/ui (docs/ui.md). |
| `effect/ui/kit/Tooltip` | A component of Effect's own UI kit (effect/ui, new in 4.2); the app composes @inventory/ui (docs/ui.md). |
| `effect/ui/kit/Typeahead` | A component of Effect's own UI kit (effect/ui, new in 4.2); the app composes @inventory/ui (docs/ui.md). |
| `effect/ui/kit/VirtualGrid` | A component of Effect's own UI kit (effect/ui, new in 4.2); the app composes @inventory/ui (docs/ui.md). |
| `effect/ui/kit/VirtualKeyboard` | A component of Effect's own UI kit (effect/ui, new in 4.2); the app composes @inventory/ui (docs/ui.md). |
| `effect/ui/kit/VirtualList` | A component of Effect's own UI kit (effect/ui, new in 4.2); the app composes @inventory/ui (docs/ui.md). |
| `effect/ui/testing/Case` | Test support for Effect's own UI framework (effect/ui, new in 4.2); the app's screens are React. |
| `effect/ui/testing/Locator` | Test support for Effect's own UI framework (effect/ui, new in 4.2); the app's screens are React. |
| `effect/ui/testing/Play` | Test support for Effect's own UI framework (effect/ui, new in 4.2); the app's screens are React. |
| `effect/ui/testing/Scene` | Test support for Effect's own UI framework (effect/ui, new in 4.2); the app's screens are React. |
| `effect/ui/testing/Steps` | Test support for Effect's own UI framework (effect/ui, new in 4.2); the app's screens are React. |
| `effect/ui/testing/Story` | Test support for Effect's own UI framework (effect/ui, new in 4.2); the app's screens are React. |
| `effect/ui/testing/TestHost` | Test support for Effect's own UI framework (effect/ui, new in 4.2); the app's screens are React. |
| `effect/ui/testing/TestQuery` | Test support for Effect's own UI framework (effect/ui, new in 4.2); the app's screens are React. |
