---
okf_version: "0.3"
---

Paths here that start `src/`, `test/`, `migrations/`, `public/` or `scripts/` are inside
`apps/inventory/`, the app's workspace.

# Read before building

* [Standards](standards/index.md) - My standards for this work, each rule with its check. Read the ones under "Read before building"; look up the rest when the task touches them.

# Look up when needed

* [Commands](commands.md) - Which runner, where commands run, every root and app command and what it does, adding a dependency, a second dev server, and running with AI turned off.
* [Local development in a worktree](local-development.md) - Install Portless, open the checkout's HTTPS URL and turn on telemetry when needed.
* [Building a feature](building.md) - How a feature is built here: the Items example step by step, Effect 4, the review model's blocks that Verify reads, tests, Cloudflare Workers and D1, identity and permissions, AI features, and comments.
* [What the type-check and the laws enforce](laws.md) - The one compiler profile, its two recorded exceptions, and what fails `bun run check`.
* [UI](ui.md) - The house style for screens of dense business tables, every rule with what it guards.
* [Skills and sub-agents](agents.md) - Which skill is used when and how here, and the sub-agents: who writes what, the brief, owners and hand-backs.
* [Reviewing a screen](reviewing/index.md) - How a screen is reviewed before it is called done, and the defects a review screen tends to have, each with its check.
* [Architecture in four diagrams](architecture.md) - The stored data model, one row through the import, one import through its steps, and how the layers depend on each other, as Mermaid diagrams read from the code.
* [The import kit](kit.md) - The components ready for an import screen and a list of records, when to use each, and what was changed after installing them.
* [Forms](standards/forms.md) - How to declare a form, show a refusal and reopen the item editor after a refused save.
* [Tables](standards/tables.md) - How a stored table is declared with Drizzle, each rule with its check: the pins, the table kind, names, checks, migrations, the batch bridge and Better Auth's tables. Most checks are not built yet (goals/drizzle).
* [The review region](review-table.md) - How to wire ReviewRegion, the Review step of an import, to real rows and a pure check in minutes.
* [Patterns](patterns.md) - Code and notes for cases in this stack that are easy to get wrong (D1, the API contract, the model, workbooks, accessibility).
* [Inventory glossary](glossary.md) - The trade words in stock, purchasing and production files, each with the mistake an import makes with it.
* [Break a rule and watch Verify catch it](verify.md) - The review as a model whose rules Verify proves from the code that decides: what is proved, the command, and three rules to break with a one-line edit, each with what it prints.
* [Sign-in](auth.md) - How sign-in, sessions, organizations and roles are wired (Better Auth on D1), how development opens signed in, the People page, its settings, how it stays fast, how to change the schema, and what is not done.
* [Versions and configuration kept in step](sync-commands.md) - The three commands that move dependencies, hold every repeated version to its one source and write the configuration that follows from the workspaces; what each covers, what it leaves alone, and the dependencies held back with their reasons.
* [For the authors of @alchemy.run/domain: let the prover read a schema's own guards](upstream-prover-schema-guards.md) - The report to send upstream with the third patch to the prover: what it reads now and how exactly, what it still does not, and how it was tested.
* [For the authors of @alchemy.run/domain: let a lock follow a rule's name to its declaration](upstream-lock-rule-by-its-name.md) - The note behind the fourth patch, to Verify's lock: what a lock keeps for a rule listed by name, what the patch makes it keep, what it does not follow, and how it was tested.
* [For the authors of @alchemy.run/domain: let the prover read a struct's constructor defaults](upstream-prover-struct-defaults.md) - The note behind the fifth patch, to the prover: which defaults of a struct it reads, which it refuses by name, and how it was tested.
* [For beep-effect: where the four vendored packages depart from Effect's internal/ pattern](upstream-internals-of-the-vendored-packages.md) - The note to send to beep-effect from the public-surface audit: the reachable ./index, the open nested internal/ folder, the re-exports from internal/, the folder barrels, and what needs no change.
* [For beep-effect: what the inventory app's check helper could give @beep/effect-drizzle](upstream-drizzle-check-helper.md) - The note to send to beep-effect about the Drizzle check helper of goals/drizzle step 5: what it derives from a column's schema, how it names and quotes a check, what it leaves out, how it was tested on D1, and what @beep/effect-drizzle would need for the swap. Not sent; sending it is Benjamin's.
* [Patching a dependency](patches.md) - When the repository patches a dependency and how: one file a defect, its header, the test that fails without it, the three checks, and what a re-pin and a dependency update do with a patch.
* [The map](map.md) - Generated from the structure: every module kind with what it holds, the layers that hold it, the one file to copy and the laws that hold it; and every standard with its numbered rules counted.
* [The reference point](reference.md) - Where an agent from another project reads this repository: the branch `reference`, the last commit whose push run of main passed, which CI advances after a passing run and which a ruleset protects from deletion and rewrites.
* [Publishing and diagnosing CI](publication.md) - The local checks on a proposed merge, their receipts, and the draft exception.
* [Releasing and deploying](releasing.md) - How a change reaches people: work lands on main, which deploys staging; a release is a branch cut from main and a tag on its head, pushed together, which deploys production once CI passed on the branch and Benjamin approves; a fix to a released version is cherry-picked from main and tagged with the next patch.
* [Diagnose an import in local Grafana](observability-queries.md) - Trace a Confirm or refusal, read the matching logs, and reconcile row counts and request latency.
* [Looking at a deployed stage](operations.md) - For one stage: how to read its plan, its drift, its logs and its state, each with the exact command; which of the two Cloudflare accounts Alchemy, cf and the dashboard reach; what the deploy workflow's plan step and its guard do; and what none of these commands may be run by.
* [Trying an idea in the scratchpad](scratchpad.md) - How to try an idea against the repository's own packages without touching them: one folder for each experiment, from a template whose test already runs, apart from the check, the build and a deploy, and ended by graduating its code into a package or dropping it.

# Evidence written while building

* [QA evidence](qa/README.md) - What the browser test passes leave in docs/qa/ and who writes it.
* [Browser test passes](qa/QA.md) - One dated section per browser test pass, appended by the qa agent, with findings and what was not tested.
