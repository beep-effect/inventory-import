# Read before building

* [Someone new can start](first-screen.md) - A first-time user can say what the screen is for and reaches the review in one click.
* [One screen, few words](review-screen.md) - A review screen fits 1440 x 900 with no page scroll, at most 40 words outside the table, one filled button.
* [The app shows it is working](working.md) - Nothing blocks the screen, every press shows its result or its progress at once, a large file never freezes the page, and data already fetched shows without a wait.
* [Leaving is safe](saved-progress.md) - A hard refresh, a closed tab or a mis-click never makes the person repeat work, and they resume where they stopped.
* [Every step can be undone](undo.md) - Every decision can be undone until Confirm, Confirm says what it will do, and a confirmed import can be taken back while its records are unchanged.
* [An error says what to do next](errors.md) - An error says what went wrong and what to do instead, in the person's words, every problem at once, and never shows technical detail.
* [The result tells the whole truth](after-confirm.md) - After Confirm, the screen says what was imported, changed and left out, in named parts that add up to the file, each number read from what is stored.
* [The app proposes, the person decides](proposals.md) - No value changes silently; changes and agent actions are shown first, and the person accepts them.
* [Agent decisions are structured and attributed](agent-decisions.md) - Agent decisions are structured outputs with a confidence level and its basis, and who decided is recorded.
* [How I work](working-method.md) - Design order, pushback, plain before ambitious, measured numbers, and how agents share work.
* [Say only what was checked](honest-reporting.md) - Claims name their check, decisions name who made them, and trust fields are honest.
* [Handing work to me](handing-over.md) - Put working pieces where I can try them and read the code, say exactly what was looked at, and keep open questions, defaults and findings in front of me.

# Look up when the task touches it

* [The phone gets its own design](phone.md) - Below 768 px the review is an approval flow, one decision at a time, not a squeezed table.
* [Building screens](building-screens.md) - The installed components and a reference's components before anything hand-built, every table on tablecn, the product's own look, and taste checked with a tool.
* [Forms](forms.md) - How a context declares a form and supplies its words, when boxes are marked, and what Edit again keeps.
* [Reading the file](reading-files.md) - A .csv or .xlsx is read as it is, what the reader noticed reaches the person, and a refused file says what to do.
* [Complete without an AI key](without-a-key.md) - The whole job works with no AI key, someone without a key still sees the AI path, a provider's outage falls back in order, and keys stay secret.
* [Schema first](schema-first.md) - Data is an Effect Schema that decodes into canonical Effect values, normalises, defaults and refuses emptiness at the boundary, models every finite variant as a tagged union, annotates keys as keys, generates only valid values, exports its types under its own name, every struct an S.Opaque class, and builds a value with its checks off only inside a schema's decode.
* [Identity](identity.md) - Every package names its declarations through one composer with three verbs, id, annotate and named, each name a PascalCase literal under the package's npm name; what the types refuse, the eight rules the identity law checks, and what the composer does not name.
* [Service and generator shapes](shapes.md) - A service's shape is a named interface and its layers name each member, every Effect.fn generator states its return type, and every named generator, and every plain function named at module scope, of two values or more is dual.
* [Emptiness tests and module headers](idioms.md) - Every emptiness test that is not a rule on data is a predicate of effect/Array or effect/String, and every module opens with a JSDoc header, never a // comment.
* [Schema-first development session prompt](schema-first-development-prompt.md) - Start a schema-heavy session with a task, the rules to read, and the checks that prove the change.
* [Effect imports](effect-imports.md) - Every Effect module is imported whole from its own path under one fixed name, never through the "effect" barrel or a folder of modules, and a check holds it.
* [Imports](imports.md) - How every file's imports are ordered, which path reaches which file, and how React and the app's alias are written, each rule with its check.
* [Public surface and internals](internals.md) - What a package offers and what it keeps under internal/, as answered on 2026-12-03 (PS-1 to PS-14): each rule beside Effect's form, with the command that checks it and whether it refuses yet.
* [Deprecated APIs](deprecated-apis.md) - No API marked deprecated is used, whether a library's or one of our own packages', and a check that reads every file's types holds it; with what that check cannot see.
* [Misused spread](misused-spread.md) - No spread copies what it loses, a class instance's prototype, an iterable's items or a string's characters; a class instance is copied with Struct.assign, and a check that reads every file's types holds it.
* [Traits](traits.md) - A trait is a rule no law can decide, written in five fields and judged against changed files by a decision model; with the current rules, the review before commit and the approval to add one.
* [No switch statement](no-switch.md) - Match with the API that owns the cases or use `effect/Match`. The check rejects switch syntax and the idioms hook suggests replacements.
* [No throw statement](no-throw.md) - Code that can fail is an Effect, or a Result or an Option outside one, never a throw statement, in every code file and in the examples of doc comments; a test double that must fail as the platform does calls the one helper; a check that reads every file's syntax tree holds it, with what it does not read and why.
* [A new package is made by the command](new-packages.md) - A package of an offered family (context, drivers, foundation, tooling, ui-system) is made with `bun run beep create-package`, never by copying a sibling; a package with module folders (a context's web layer, a review package) is made with its first module (`--module`), listed in `beep.modules`, its data file `src/<Module>/<Module>.data.ts` holding the module's name and its first test in `test/<Module>/`, which reads that name. No shell needs an edit by hand, and the command's slow test holds every family to the 34 laws it lists.
* [Commands only](commands-only.md) - Every runnable thing is a command on a CLI's one bin.main.ts, never a .mjs, .sh or .py script, a scripts folder, a .ts file run directly or inline code in a package.json or a workflow; a check refuses every one outside two named exceptions, and an edit hook refuses a new script as it is written.
* [One sweep at a time](sweeps.md) - A sweep, a change of hundreds of files made by a command, opens as a pull request labelled sweep that beep pr open refuses while another is open; the command lands first, the sweep is only its output on fresh main and merges the same hour, and a branch that meets it reruns the command and never merges by hand.
* [No try statement](no-try.md) - Code that can fail is an Effect, or a Result or an Option outside one, never a try statement, in every code file and in the examples of doc comments; a check that reads every file's syntax tree holds it, with the three paths it does not read and why.
* [Engineering targets](engineering.md) - How the code is designed, tested, documented and measured, the server's rules for data, and how close development stays to production.
* [Documentation](documentation.md) - How a doc block, an example, a link, a dual's overloads, a schema's lead, a category and a comment are written (DOC-1 to DOC-20): a lead, When to use, Details, Gotchas, titled examples that run, four tags, thirteen categories, and comments with no date, name, path or step. Each rule names its check or reviewer.
* [Settings, logs and traces](config-and-logs.md) - Settings and secrets come through Effect Config on the server, a missing setting turns its feature off, and logs, failures and spans are useful without leaking anything.
* [Security and tenancy](security.md) - Production headers on every response, secrets kept on the server, every write checked for its role and origin, and one organization never sees another's rows.
* [Tables](tables.md) - How a stored table is declared with Drizzle (TB-1 to TB-18): pinned exactly, one table a `*.table.ts` in its context's host, stored names kept, the row schema as the source, every invariant a check can hold, named and counted before it ships, migrations generated by drizzle-kit and applied by Alchemy, writes in our batch, Better Auth's tables ours; each rule with its check, most not built yet.
* [Sign-in](sign-in.md) - Better Auth on D1 with organizations, one-click test accounts and a signed-in start in development, its security settings, and the settings that keep it fast.

* [A reader’s language and time zone](locale.md) - Message cases, catalog entries, reader settings, stored import records and Spanish fills.
