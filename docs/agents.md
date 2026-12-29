---
type: Reference
title: "Skills and sub-agents"
description: "Which skill is used when and how here, and the sub-agents: who writes what, the three-line brief, owners and hand-backs in a split, and the read-only reviewers. And the launchers that spend Claude API credits when the weekly limit is spent."
---

# Skills and sub-agents

Moved here from `CLAUDE.md` word for word on 2026-11-26 (goals/focus-and-friction, step 4); `CLAUDE.md` keeps a line that links each section.

## Skills

Skills are in `.agents/skills/`, linked into `.claude/skills/` and `.codex/skills/`. Twenty-one came from Benjamin's
beep-effect (`.agents/skills/README.md`, "From beep-effect"): `effect-first-development`,
`schema-first-development`, `crispen`, `grill-with-docs`, `grilling`, `grill-me`, `teach`, `adhd`, `portless`,
`turborepo`, `quality-review-fix-loop`, `unslop`, `sparql-expert` and the eight `ontology-*` skills. They still name
beep-effect's standards and paths in places; where they disagree with this file, this file wins. The rest are other
people's, vendored with only their commands written for bun, and `create-beep-app` is Benjamin's starter tool.
`documentation` and `orchestrate` are this repository's own.
`/in-your-own-words`, `/grill-me` and `/teach` are Benjamin's to type (`disable-model-invocation`); `grilling` is the
one you can run yourself, to put open decisions to him as questions.

| When | Skill | Here |
| --- | --- | --- |
| Updating dependencies and the vendored Alchemy pin | `/deps-update` | Starts a dated branch in the thread’s T3 worktree, verifies the update and follows its PR through merge. See [sync commands](sync-commands.md) for the held packages. |
| Taking over, running or handing off the orchestrator role, or when a sweep arrives in your thread | `orchestrate` | Every command is `bun run beep orchestrator`. The holder keeps merging every ready pull request through the gate, without being asked. A session reports to the thread `who` prints, never to one it remembers; `route <pr>` names a pull request's owner and the call that reaches it. T3 Code is the only route between sessions |
| Before building, when a real decision is still open | `grilling` (or Benjamin types `/grill-me`) | Ask one question per decision whose prerequisites are settled, through the harness's ask tool. Put the recommendation first, with at most four questions per round and within the tool's call limits. Record each answer as it lands. Sub-agents and headless runs hand questions back under **Needs Benjamin** for the orchestrator to ask |
| A bug survives one fix | `/diagnosing-bugs` | Reproduce first; no second guess without evidence |
| Seeing the import work in the real app before calling a change to it done | `verify-import` | Runs `bun run beep app journey import-series` on its own fresh stack, or drives a stack you keep running with `bun run dev`. It keeps screenshots and a record in `.scratch/shots/verify-import/` and stops what it started. Its `features/` maps the top five features and which have a journey |
| Writing or changing Effect code | `effect-first-development`, `schema-first-development` | Schema first, then the `Context.Service` contract, then the implementation; check each API against Effect 4's source. Where they name beep-effect paths or packages that do not exist here, follow "Effect (version 4)" in [building](building.md) |
| Refactoring code whose rules belong in a schema | `crispen` | Absorbs guard and decode helpers into existing schemas; not for new models |
| Writing or changing a doc block, an example, a `@category` or a comment | `documentation` | Teaches [standards/documentation.md](standards/documentation.md), which wins where they differ: the block's layout, a dual's blocks, a schema's lead from its annotation, the thirteen categories, `ts` and `ts check` fences, and comments with no date, name, path or step |
| Choosing a schema for a field, or checking what `effect/Schema` already ships | `schema-first-development`, `references/schema-index/` | `bun run beep schema-idioms lookup <string\|number\|bigint\|date\|other\|collections\|constructors\|getters>` prints one slice of the index, generated from the installed effect. In Claude Code a hook hints a field named like a richer value as it is written ([laws](laws.md)) |
| Choosing an Effect module for a need | `effect-first-development`, `references/module-index/` | `bun run beep effect-idioms lookup <need>` prints the modules for one need from the installed Effect packages |
| Starting a schema-heavy session in any harness | the prompt in [standards/schema-first-development-prompt.md](standards/schema-first-development-prompt.md) | Fill its fields and paste it; this repository's standards win where it drifts |
| Stress-testing a plan or settling several decisions, including from `/explore` | `grill-with-docs` | Read the relevant decision log, standards and code first. Ask through `grilling`, record each answer as its own file in the owning `decisions/` folder (a `DECISIONS.md` is frozen), and update the goal's `SPEC.md` or `PLAN.md` where the answer changes the work |
| Open-ended design or naming with no known answer | `adhd` | Divergent ideation; skip it for closed questions |
| Before deleting an export, a file or a dependency; checking what a change adds in dead code, cycles, clones or complexity | `fallow` (`fallow-setup` for its config), with the `fallow` MCP server | Both skills point at the full skill in `node_modules/fallow/skills/`, the version the root catalog pins. Run `bunx fallow audit --base origin/main --format json --quiet` on a change, and `bunx fallow dead-code --trace <file>:<export>` or `--trace-dependency <name>` before deleting. Never `fallow fix`, `fallow watch`, the MCP `fix_apply` or the MCP `feedback`. fallow's boundary rules stay off: `laws boundaries` owns them ([laws](laws.md)). Decisions in `explorations/fallow/DECISIONS.md` |
| After editing TypeScript and before committing it; when Benjamin states a reusable coding preference | `traits`, with the `traits` MCP server | Call `check_traits` on the files you changed; a finding is advice, read against the code and named in the hand-back, and fails nothing. Never save a trait with `derive_trait`: draft it, ask Benjamin, then write the file and its decision. The five rules and how they are checked are in [standards/traits.md](standards/traits.md); decisions in `explorations/traits/decisions/` |
| Turborepo tasks, caching, `turbo.json` | `turborepo` | Reads the docs bundled in the installed `turbo` package. The shared cache a run uses is the machine's: [turbo-cache.md](turbo-cache.md) |
| OAuth callbacks on named local dev URLs | `oauth` | Provider-specific callback setup for Portless. Follow the origin rules in [auth.md](auth.md). |
| Named local dev URLs | [portless](../.agents/skills/portless/SKILL.md) | Use the normal dev command and open its checkout-specific HTTPS URL. The [local development guide](local-development.md) covers workstation trust, route discovery and private telemetry. |
| Mapping a target app's screens inside the guarded browser, or reading its public pages | `explorer`, with the `firecrawl` MCP server for public pages | Attach the Playwright CLI to the endpoint `bun run beep map capture --driver-endpoint` printed, walk without writing, record each screen with `bun run beep map state` and list what the walk missed with `bun run beep map routes`. Public pages only through Firecrawl, on the hosts the target file lists and never a `.map` address (the skill's "Public sites"). The graph, snapshots and pages stay in the target's folders outside the repository |
| Keeping a target app's map store whole and questioning it | `map-keeper` | Run `bun run beep map validate` after every map command wrote to the store (schemas, raw captures, secrets by value; it rebuilds the DuckDB tables and the capture manifest), then answer with one `bun run beep map query --sql` statement; the store stays outside the repository |
| Naming a target app's stack from a saved capture | `stack-evidence` | Run `bun run beep map stack` on the saved capture, then the checklist of public records (headers, DNS, job posts, status pages); every finding cites its evidence and says Observed or Inferred, and lives in the target's map folder outside the repository |
| Planning, writing and fixing browser tests of a mapped app | `map-test-planner`, `map-test-generator`, `map-test-healer` | Through the guarded test MCP server (`bun run beep map test --mcp --target <file>`), never an `npx` or `bunx` Playwright: specs import `test` from `@beep/app-map/playwright`, live in the target's `specs/` folder (outside the repository for an outside target) and replay with `bun run beep map test`, one worker and a trace each |
| Ontology work (classes, mappings, SPARQL) | the `ontology-*` skills, `sparql-expert` | For `explorations/erp-ontology` only, not the app. Each reads `.agents/skills/_shared/project-profile.md` first: it holds this repository's ontology decisions and wins over skill text |
| Cutting filler from prose | `unslop` | On documents and messages, never on code |
| A screen looks generic | `design-taste-frontend` | App screens only: read its `references/app-screens.md` and run `inspect.mjs --app`. Never its page build (pictures and fonts from the network; our policy blocks them). Where it and "UI" in [ui](ui.md) disagree, "UI" wins |
| Polishing a surface or an icon: radius, optical alignment, shadows, icon states | `better-ui` | Its values apply through the theme's tokens. "UI" in [ui](ui.md) wins where they disagree |
| Designing or critiquing a dashboard or data screen | `interface-design` | [ui](ui.md) is this repository's design system. Do not write the skill's `.interface-design/system.md` |
| Studying a reference's look before designing | `extract-taste` | Give it a folder under `.scratch/`, never its default `taste/` at the root: a canvas holds a `.js` file, which [commands only](standards/commands-only.md) refuses in a commit |
| An audit of the codebase that ends in plans for other agents | `improve` | Read-only on the code. Give it a folder under `.scratch/`, never its default `plans/`; a plan Benjamin takes up becomes a goal packet in `goals/` |
| Before hand-building a component, or using one of the kit's | ui-sdk's own docs and skill, shipped in the installed packages | Read `node_modules/@ui-sdk/react/docs/llms.txt` first, then only the component's page (`node_modules/@ui-sdk/react/docs/components/<name>.md`); for a component built from behaviours, `node_modules/@ui-sdk/core/skills/ui-sdk/SKILL.md` and its `references/create-component.md`. The `ui-sdk` skill in `.agents/skills/` is a newer copy of that one, and the installed one wins. Never `dist/*.js`. Look in the kit first; a new one is a wrapper in `src/components/` on ui-sdk's part with its exports key: steps in `docs/kit.md` "Finding and adding a component". Where the docs and "UI" in [ui](ui.md) disagree (`cn` comes from `"cn"`, state is atoms, status is `StatusPill`), "UI" wins |
| Sign-in, sessions, organisations or roles | The six Better Auth skills, with the `better-auth` MCP server for its docs | Sign-in is installed: read [docs/auth.md](auth.md) first; where a skill disagrees with it, it wins (the skills assume a framework and a database the CLI can reach). After adding a plugin or field, `bun run beep app auth schema` prints the migration to add |
| A Drizzle table, a Drizzle query, `drizzle.config.ts` or a drizzle-kit migration | `drizzle`, with no Drizzle MCP server | Read [standards/tables.md](standards/tables.md) first; where the skill disagrees with it, it wins. Never `push`, `migrate` or `pull` against a database Alchemy manages. The skill is drizzle-kit 1.0.0-rc.6's own, copied as published plus one section of ours ([decision](../explorations/ideal-architecture/decisions/2026-12-03-the-drizzle-skill-comes-back-without-its-mcp.md)). Drizzle is pinned in the root catalog and not yet used by any package (goals/drizzle) |
| Closing a goal | `/quality-review-fix-loop` | Read-only reviewers in parallel, then fixes by file ownership. Product findings come to Benjamin, not to a fixer |
| Adding or changing anything under `docs/`, `explorations/`, `goals/` or the root `decisions/` | `okf-open-knowledge-format` | Frontmatter with `type`, `title`, `description`; list a `docs/` file in its folder's `index.md`, then `bun run beep docs check`, which holds the files to OKF 0.3 by the repository's own check (the skill describes 0.2, and its `scripts/validate.sh` is not run). Links inside `docs/` are relative (`../kit.md`), never `/`-rooted |
| Starting a new repository, or adding a starter module | `create-beep-app` | Benjamin's starter tool; `beep.json` records which modules this repository was made with |

After every Edit, Write and MultiEdit, Claude Code runs `bun run beep hook edit` (`.claude/settings.json`): in a code
file it applies the safe fixes and repairs the Effect imports, formats the file with oxfmt, writes it once, and refuses
with exit 2 what the defaults, shapes and idioms laws refuse in it ([laws](laws.md)). The idioms pass includes
`literal-aliases`, `option-identity`, `readonly`, `test-asserts`, `test-bodies` and `unrun-examples`. These judge the
written file against main’s allowance. The two test laws run only on tests. `tags` runs last and has no allowance. When
it wrote more than formatting it says so ("The hook changed this file after your edit: …"), after any refusal and before the idioms
hint: read the file again before the next edit, since an edit built on what you wrote will not match. Each call adds
one line of counts, with no path or code, to `beep/edit-hook.ndjson` in the git common dir. The line names the
harness (`BEEP_EDIT_HARNESS`, or `claude-code` when that is unset), the call's time (`ms.total`), the original file size
(`fileBytes`) when read, and resident memory at hook entry (`startRss`) and peak (`peak`) in bytes when `/proc/self/status` gives one. `jq -c . "$(git rev-parse
--git-common-dir)/beep/edit-hook.ndjson"` reads it, and [laws](laws.md) has more queries. `bun run beep check pressure`
reads the record and `ci.yml`'s runs and prints each refusal.

Codex, Cursor, Junie and the Grok terminal run that same command after an edit. The hook starts only in a checkout
whose dependencies are installed (`bun install`); in one without them it fails before it judges and writes no line.

- **Codex** is [`.codex/hooks.json`](../.codex/hooks.json) (`PostToolUse` on Edit, Write and `apply_patch`). Codex
  reads project hooks from the trusted project's root, and for a linked worktree that root is the main clone's
  working tree: the main clone must hold the file, so it must be at a commit of `main` that has it. A machine also
  trusts the hook with `/hooks`, or a run passes `--dangerously-bypass-hook-trust`. Exit 2 reaches the model.
- **Cursor** is [`.cursor/hooks.json`](../.cursor/hooks.json) (`postToolUse` on its `Write` tool, which is every file
  edit); a project hook runs from the checkout root with no trust step. Cursor gives the model nothing of standard
  error, so with `BEEP_EDIT_HARNESS=cursor` the hook says its words as the JSON `{"additional_context": ...}` on
  standard output and exits 0. Cursor also runs Claude's `.claude/settings.json` hooks; the Claude command exits at
  once when `CURSOR_PROJECT_DIR` is set, so one edit is recorded once, as `cursor`.
- **Junie** is [`.junie/config.json`](../.junie/config.json), and a run passes `--config-location` to that file:
  Junie does not run the project's own `PostToolUse` hooks, even with `--trust-project`. Exit 2 is feedback after the
  tool has run. Its ACP host does not fire `PostToolUse`.
- **The Grok terminal** is [`.grok/hooks/edit.json`](../.grok/hooks/edit.json) (`PostToolUse` on Edit and Write); a
  machine trusts the checkout with `/hooks-trust` or `--trust`. Its passive exit 2 reaches the model. That terminal
  also loads the Claude and Cursor hook files, and those two commands exit at once when `GROK_HOOK_EVENT` is set, so
  one edit is recorded once, as `grok`.
- **Antigravity** uses a workstation adapter in this clone. After a successful `write_file` or
  `edit_file`, it passes the path to the shared edit program with `BEEP_EDIT_HARNESS=antigravity`
  and appends feedback to the tool result. The pressure report groups those calls under
  `antigravity`. Earlier records without a harness stay in the unknown group.

No harness can undo an edit from this hook: each hears the refusal after the file is written.

### When a check refuses

The [edit budget](standards/engineering.md#working) is 5 seconds and 1 GiB at the 95th percentile
for one hook version. The six by-file laws share the idioms pass. For TypeScript the hook also
asks a shared type server about the saved bytes, where the machine runs one. DankStation does, as the user service
`inventory-type-check.service` with a limit of 2 GiB. A machine without it gets no type errors at the edit. A missing or
stale answer leaves the other laws in place. The optional `typeServer` field identifies one server lifetime.

The orchestrator's minute timer runs `bun run beep orchestrator tell`. It sends failed job lines to
the sessions that own the pull request: the helper's thread when the footer names one, else the
root thread. The message says how many checks are still running and asks for one push once the run
has ended, and how many red jobs the message leaves out. The orchestrator sends one short word when
the run ends. A thread that is archived, or that the T3 CLI says is missing, is left out while another
owner can be reached. When nobody can be reached, the pass says so and records nothing. If any owner
that is left has a pending request or cannot be read for a passing reason, the timer defers the entire
pull request before reading logs. Jobs can age out untold an hour after they fail. Read any lines you
received before requesting a log.

### Check which edit hook a session used

Run `bun run beep hook sessions` in the clone. Each row shows the last observed file check,
its outcome, the route, the source checkout's HEAD, the edit code digest and the last time a
file passed. Compare HEAD with the printed local `origin/main`. The command does not fetch.
A local checkout can have uncommitted changes, so also compare the digest. A missing digest
means the version could not be established. A refusal shows the hook caught a problem.

`Shared` means the selected shared program ran. `Local` includes intentional local calls and
fallbacks. `Relayed` means another checkout answered. Its revision can be unknown with older
hooks. Session hashes use the clone's common Git directory, harness and the first nonblank
`session_id`, `sessionId` or `conversation_id` in the original payload. Non-string fields are ignored. If none is usable,
Claude Code and Codex fall back to their respective `CLAUDE_CODE_SESSION_ID` and
`CODEX_THREAD_ID` environment values. These can name a parent session when inherited.
An updated caller keeps its own edit program until the shared program also supports
independent ID fields and the harness fallback. Only the hash goes into the existing local edit log. The report abbreviates hashes and counts unidentified records
separately. It covers the current log and its previous rotation. A quiet session can remain
listed after it exits, and a session with no recorded edits cannot appear.

### Which edits received a check?

The edit hook checks YAML streams for syntax errors and duplicate keys. For Markdown and MDX it checks
for unresolved opening merge markers outside fenced examples and parses recognizable, closed YAML
frontmatter. It leaves these files untouched. A pass covers just those checks. Documents over 256 KiB,
templates and ambiguous headers can have no verdict. Compare source and document timings separately.

For `.py` edits the hook asks an isolated Python 3 interpreter to compile up to 256 KiB of source in
memory. It never runs the edited program, imports its dependencies, formats it or writes bytecode.
Missing Python produces `PythonUnavailable`, and a check exceeding three seconds produces `TimedOut`.
A syntax pass leaves the [commands-only rule](standards/commands-only.md) in force for committed files.

For a skipped call, read `skipReason`. It distinguishes an invalid payload, unsupported suffix, missing
file or checkout, foreign checkout, unreadable input, size limit, template, ambiguous header, concurrent
change or timeout. Older skips with no reason remain unknown. A skipped call is evidence of delivery
but gives no verdict on the file.

To find missing calls, count completed file changes independently of the hook, once per distinct file
in each operation. Exclude deletions. Compare by harness and session, including sessions with zero
receipts. A shell observer can send a fresh random 32-character lowercase hexadecimal `shellBatch`
per command. Only its SHA-256 digest (`observationHash`) is recorded. Compare counts by digest and
suffix, consuming each receipt once. Native edits without a batch token can only be matched approximately
by session, time and suffix. Report ambiguous matches and missing history separately. Neither a quiet
session nor an unmatched edit proves that a hook was disabled.

### Share hook programs across worktrees

`bun install` sets up shared hooks automatically. Its prepare step runs
`bun run beep conflicts install --share-hooks`. A single install in any worktree
covers the clone. It uses the most recently fetched `origin/main` without contacting
the remote. With a systemd user manager, a timer then fetches updates every five
minutes. Otherwise the next install picks up commits fetched since the last install.

Automatic setup requires a single SSH or HTTPS origin for `beep-effect/inventory-import`
on GitHub. It skips CI, forks and clones with `beep.autoShareHooks` set to false.
When the tracking branch is missing or the shared checkout needs attention, installation
continues with a warning. To refresh on demand, run `bun run beep hook share --once`.
Run `bun run beep hook share` to fetch and start the timer manually.

The shared loader runs merged hook programs from a dedicated checkout of `origin/main`.
The CLI in a new worktree includes this loader. An older worktree can reach the same programs
through a workstation adapter before its own CLI starts. With either route, changes to the
programs need no branch merges. A new hook registration still needs to reach the checkout's
settings.

Keep the registered command stable. A launcher for an existing registration can invoke
`bun --no-env-file <shared-root>/packages/tooling/tool/cli/src/bin.main.ts hook edit`
with the agent's `BEEP_EDIT_HARNESS` and an absolute edited path in the normal JSON payload
on standard input. The launcher must validate the nominated checkout before starting Bun.
The command checks the nomination, clean merged source and linked worktree before judging
a shared edit. It reads the payload once. Never retry an edit after a refusal.
This lets an open session pick up changes on its next matching call after the timer updates
the checkout. A session that never loaded the registration cannot call it.

The [user service](../packages/tooling/tool/cli/systemd/inventory-import-edit-hook.service)
fetches main in the background. Its [timer](../packages/tooling/tool/cli/systemd/inventory-import-edit-hook.timer)
runs it every five minutes. It fast-forwards only the detached copy and skips tracked changes.
A failed fetch leaves the last copy in place. Existing installations keep the same timer and
`beep.editHookRoot` setting.

The refresh ends with `hook build --moved`, which builds the
[file the Bash guard and redaction start from](../goals/back-pressure/history/2026-12-29-prebuilt-shell-hooks.md)
only when the refresh moved the copy and that file no longer matches. The step lies in `NAME.service.d/build.conf`
beside the service. Setup writes that file again when the path of Bun changes, so put an override of your own in
another file of that folder. A failed build leaves the refresh in place, and the hooks run the full command.

The same step restarts the shared type server (`inventory-type-check.service`) when a source or an installed package it
loads [has changed since the last restart](../goals/back-pressure/history/2026-12-29-the-refresh-restarts-the-checker.md),
whoever moved the copy. It does nothing where that service is absent or stopped.

- The registered agents share the edit program. The edited worktree supplies the file, formatter and
  ledgers. An edit in a different clone still goes to that clone's hook.
- Claude Code also shares its Bash and question guards, script check, schema hint and redaction
  hook. Older registrations for formatting, defaults, shapes and idioms each keep their own
  command. The CLI recognises these calls by their arguments and `CLAUDE_PROJECT_DIR`.
- Git supplies `GIT_EXEC_PATH` for staged lint and lockfile fixes, commit trailers, merge page
  regeneration, orphan folder cleanup and boundary sync. The publication hook uses
  `BEEP_GIT_PRE_PUSH=1`. It takes one thing from the pushed branch, the fingerprints of the workflows, so a branch
  that changes a workflow and writes its fingerprint passes. A branch that adds a CI partition passes too: the hook
  names the partition it does not know, leaves it to CI and runs every law it knows. Any other fault in the plan
  refuses the push. Git's branch, index, input and arguments stay with the invoking
  worktree. Generators and checks that the hook starts there still read that checkout.
- Calls without their launcher variable and unrelated commands run locally. This includes
  `bun run beep ci preflight HEAD` and an untagged `bun run beep hook edit`.

If the copy is missing, has changed CLI sources, is outside the clone or has not landed on main,
the local hook takes over. A copy with only the edit loader still serves edits. Once a hook
starts, its result stands. A refusal or failure never triggers a second run.

#### Worktrees that predate the loader

The optional workstation adapter belongs to one clone. On the shared workstation, the two
worktree parent directories supply a local mise configuration for agents that already launch
Bun through mise. Git uses the clone's own hook launchers. The adapter recognises the CLI
entry and the registered command, verifies the worktree against the clone's Git directory and
checks the detached source before it reads any input. Existing Bun options take precedence.
An unrelated CLI, an edit relay or a command asking for help keeps its own entry point.

The adapter leaves tracked files, missing registrations and other clones alone. An agent
that bypasses mise still needs a checkout with the loader. The repository installer preserves an active
Git launcher that matches the adapter's saved copy. Running Lefthook directly or installing
from a branch without this protection can still replace a launcher. The shared checkout
must support the caller's origin before it can supply the Bash guard and the per-file hints
and rules. Until then those calls stay local.

#### Check or stop updates

Setup creates a locked, detached worktree under the primary checkout at
`.claude/worktrees/beep-edit-runtime`. It leaves the primary branch and every agent's
branch alone. It refuses an occupied destination, a different hook selection or a changed
unit file. It prints the directory and, when installed, the timer name. Separate
clones get separate timers. A matching installation from the earlier manual instructions
keeps its original name. Running `--once` leaves installed timers alone.

Use `systemctl --user list-timers 'inventory-import-edit-hook*.timer'` to find the timer.
For the last refresh, substitute its name for `NAME.timer` and use the matching service
with `journalctl --user -u NAME.service -n 10`. Compare the two revisions below after a
successful refresh. The recorded `hookDigest` identifies the program an agent actually ran.

```sh
git -C "$(git config --local beep.editHookRoot)" rev-parse HEAD refs/remotes/origin/main
```

To opt out before installing, run `git config --local beep.autoShareHooks false`.
This stops future installs from enabling shared hooks. For an existing setup, also
disable the clone's timer with
`systemctl --user disable --now NAME.timer` or remove the scheduled `--once` call.
Then run `git config --local --unset beep.editHookRoot`. This leaves the detached
checkout available for reuse. To restore automatic setup, run
`git config --local --unset beep.autoShareHooks` and install again.

## What a committed MCP server may need

The committed agent files start their servers in every checkout on every machine, so an entry is a remote `https`
address, a package run through `bunx` or `npx` at an exact version (the root catalog's, where it pins one), or this
repository's own code started through `bun`. A server that needs the vault, installed dependencies or the local
telemetry container has a row with its reason in
[`AgentServers.test.ts`](../packages/tooling/tool/cli/test/AgentServers.test.ts), which refuses anything else, and one
that needs the telemetry container is also off by default for Claude Code and Codex.

## Query local telemetry from an agent

Start the local Grafana stack with `bun run beep app telemetry up`. Before the first session, run
`docker pull grafana/mcp-grafana:2.5.0` so fetching the image finishes before MCP initialization begins. Open a
fresh session in this checkout. Reconnect the harness after recreating the telemetry container.
Trust the checkout or approve its `grafana` server when the harness asks.

Claude Code and Codex keep the server off until you turn it on, because it fails in a checkout whose
container is not running:

- **Claude Code**: add it once for this project on your machine, from the checkout:
  `claude mcp add-json -s local grafana "$(jq -c .mcpServers.grafana .mcp.json)"`. A setting cannot turn the committed
  entry back on: the project's `disabledMcpjsonServers` wins over your own `enabledMcpjsonServers`.
- **Codex**: start it with `codex -c mcp_servers.grafana.enabled=true`. The project's file wins over your own
  `~/.codex/config.toml`.

Each registration is one shell line: it finds the running telemetry container of the checkout the session is in, by
the folder Docker Compose labels it with, and starts `grafana/mcp-grafana:2.5.0` in that container's network
namespace. In a checkout whose telemetry is not running the server does not start, and says to run
`bun run beep app telemetry up` first. The MCP connection uses stdio, and Grafana is reached at loopback inside that
namespace. The server exposes read-only tools for dashboards, datasources, Prometheus, Loki and Tempo. It uses the
local stack's development access and carries no credentials.

| Harness | Project configuration |
| --- | --- |
| Claude Code | [`.mcp.json`](../.mcp.json) |
| Codex | [`.codex/config.toml`](../.codex/config.toml) |
| Grok CLI | [`.grok/config.toml`](../.grok/config.toml) |
| Cursor agent | [`.cursor/mcp.json`](../.cursor/mcp.json) |
| Junie | [`.junie/mcp/mcp.json`](../.junie/mcp/mcp.json) |
| Antigravity | [`.agents/mcp_config.json`](../.agents/mcp_config.json) |
| Gemini CLI | [`.gemini/settings.json`](../.gemini/settings.json) |
| OpenCode | [`opencode.jsonc`](../opencode.jsonc) |

A T3 Code project override replaces the registration in the table, so a thread under one uses the override's server
and not this shell line. DankStation's override runs a local `mcp-grafana` binary instead of Docker. To set the
registration above as the override in another T3 environment, ask an agent in the Inventory Import project to copy
the `mcpServers.grafana` object from [`.mcp.json`](../.mcp.json) to
`projectSettingsOverrides[projectId].mcpServers.grafana` in that environment's `<t3-home>/userdata/settings.json`
(`~/.t3/userdata/settings.json` by default). Use the ID of the Inventory Import project in that environment.
Open a fresh T3 agent session to load the override. [T3 Code project MCP settings](https://t3.codes/docs/tools#per-project)

To check the connection, run `query_prometheus` with datasource UID `prometheus`, query type `instant` and
expression `vector(1)`. It should return one sample whose value is `1`. Use `get_tempo_trace` with the
reference shown for a failed operation, or use `query_loki_logs` to examine the surrounding logs. See the
[telemetry standard](standards/config-and-logs.md) for the signal vocabulary and what may appear in telemetry.

## Look up interface skills or edit a Paper design

`ui-skills` is configured for every harness in the table above, in the same files. `paper` is set up per machine.

- **`ui-skills`** is [UI Skills](https://www.ui-skills.com/llms.txt)' hosted server. `list_skills` searches design
  and interface skills and `get_skill` reads one. It needs no sign-in and changes nothing. What it returns is
  third-party advice: where it disagrees with this repository's standards, the repository wins.
- **`paper`** is [Paper](https://paper.design/docs/mcp)'s design canvas, started through `~/.paper/bin/paper`, the CLI
  Paper Desktop installs. The shared files leave it out, because it fails to start on a machine without the app. On a
  machine that has it, add `paper` to your own harness configuration, for example
  `claude mcp add -s user paper -- ~/.paper/bin/paper mcp`. Working on a design needs the app open.

Cursor asks each machine to approve a server once: `cursor-agent mcp enable ui-skills`. The installed
Antigravity CLI (1.6.1) reads MCP servers from the user's own `~/.gemini/config/mcp_config.json`, so also run
`agy mcp add --type http ui-skills https://www.ui-skills.com/mcp` once per machine.
For `paper`, click **Add to Antigravity** in Paper Desktop's MCP panel, then restart Antigravity.

## Review a package’s documentation

Run `bun run beep docs stale --package <package>` to see which documented exports have changed since their
blocks were written or reviewed. This command reads source and Git history without calling a model. Omit
`--package` to inspect the whole workspace. For a newly added package, initialize its export fingerprints with
`bun run beep docs stale --seed --package <package>`.

For the first pass over links, start at a checked commit in a clean dedicated worktree.
Run `bun run beep docs loop @inventory/access-domain --full-inventory` with the desired workspace
name or folder. Use `.` for modules outside workspaces. This mode reviews every existing JSDoc
and uncovered export, including unchanged ones. It cannot be combined with the stale loop's flags.

By default the review uses the active Claude Code subscription. To resume on another enrolled
plan, set `BEEP_DOCS_SUBSCRIPTION` to `Gmail`, `Pm`, `Oip` or `Krieg` for the command. For example,
`BEEP_DOCS_SUBSCRIPTION=Oip bun run beep docs loop @inventory/access-domain --full-inventory`
uses the installed `claude-oip` wrapper for sign-in status, isolation checks and both readings.
The [account pool](account-pool.md) describes these wrappers. Unknown plans, API keys and
non-first-party providers fail before the reader receives source. Leave the variable unset
or choose `Active` for the bare CLI. The weekly file assessment still requires the bare CLI.

Two separate tool-free sessions receive the same evidence. Each returns one of Edit, Keep,
Standalone or Exempt for each item with its reasons. The command writes only to
`.data/docs/link-sweep/`. Keep the worktree between runs. The printed report path identifies
the owner's results. A pending report cannot certify coverage. Rerun after interruption to reuse
each valid response, including a first response saved before the second reader finished.

An edit, a missing companion direction or a disagreement keeps the review open. Assign each file
to one fixer, preserve protected prose and commit only documentation changes. Rerun at the next
checked commit. Changed source or target evidence requires both readers again. Stop and escalate
items marked unresolved for three rounds. Archive the final report and check results with the
package evidence before removing the worktree. This review mode never opens a pull request.

To review a package, fetch `origin/main` and start in a clean worktree at that commit. Run
`bun run beep docs loop <package>` on the workstation with its Claude Code subscription. The
documentation lens reads the queued blocks and the package’s unreviewed prose comments. A separate tool-free
session verifies each finding against the source, and a third writes replacements for the confirmed excerpts
([decision](../explorations/account-pool/decisions/2026-12-14-route-automation.md)).
Each session verifies subscription authentication and isolation controls before sending input. It disables tools,
MCP and persistence. The verdict names the model whose usage was confirmed. Weekly assessment allows only
file tools in the disposable checkout and private directory. The outer runner owns publication.
Hazard comments and **Gotchas** sections stay protected.

The command checks the changes and opens one pull request for the package with the findings and their verdicts.
It records the reviewed fingerprints alongside the edits. Run the same command again to check for fresh work.
When the reviewed code and comments are unchanged, it prints that there is nothing to review and makes no
model calls.

For a review that belongs in a larger pull request, start at a clean commit in that branch and run
`bun run beep docs loop <package> --apply-only`. The command applies comment changes and updates the ledgers
in the current worktree, then prints the verdicts for the pull request body. The owning pull request supplies
the checks and publication. Use the same flag when resuming an interrupted apply-only review.

For a migration pass, add `--written-categories` to review the current written categories and the documented
functions still missing one. The package ledger fingerprints the reviewed code and blocks. The command reports
unclassified exports that first need a documentation block.

## Sub-agents

Before dispatch, follow [the launch order](account-pool.md#which-to-pick). Run
`bun run beep orchestrator launch-plan` for general work or add `--efficiency` for performance work,
including mixed objectives. For `@alchemy.run/domain` use the native `domain` agent only when the chosen
route is Claude Fable 5.2 medium. Otherwise give the selected provider the brief and the instructions in
`.claude/agents/domain.md` directly, keeping its selected model and effort.

The agents in `.claude/agents/` each read their own rules: a brief never restates them. `.codex/agents/` holds the same
six for Codex, one TOML file each with the same instructions. No check compares the two, so change both together.

- **`backend`** builds everything outside the browser: the contract, domain and host packages of a context
  (`packages/catalog`, `packages/access`), `src/api`, `src/server`, `migrations` and their tests. **`frontend`**
  builds screens in a context's web package and in `src/web` from the installed components.
- **Who writes what.** Write the Schemas and the contract (a context's contract package) yourself and commit them first; then screens
  and server can be built at once. A single service with a few queries, or a rule you can write in less time than a
  brief takes, write yourself.
- **A brief is three lines.** No standards, no rules from this file, no code: the agent file holds them.
  ```
  Build: <what, for whom, and the one rule that must not break>.
  From: <committed Schemas and contract; DECISIONS.md for row rules>. Done: <the test or check>.
  Decided: <what Benjamin decided, quoted>. Open: <not decided: not built>.
  ```
- **A split has owners and a hand-back.** Every work item has exactly one owner. Never edit a running agent's files.
  Each lane formats only its own files (`bun run format -- <files>`). A lane that adds, changes or relies on a
  contract field names it in its hand-back; before calling work two lanes built done, hold their hand-backs side by
  side: a field only one of them names is not done.
- **`reviewer`** reads what changed since a commit it is given and reports at most ten defects, ranked by harm.
  **`qa`** uses the running app in a real browser and reports what it saw. **`verifier`** attacks the API and tests.
  None of them writes code. Check each finding against the current code before fixing it.
- A hand-back gives the pull request address if there is one. Put open questions and options under **Needs Benjamin**
  for the orchestrator to ask. If nothing needs his attention, say "Nothing needs Benjamin."

## When an account is spent

For new work follow [the account pool](account-pool.md#which-to-pick). For a running thread check the
[server's recovery notice](account-pool.md#when-an-account-is-spent). Console traffic goes through
`grokc <org>` only after eligible plans and Antigravity and only with a verified mapping.

The setup, the 1Password items and what was verified are in beep-effect's
[agent pools runbook](https://github.com/beep-effect/beep-effect/blob/main/docs/runbooks/agent-pools.md#console-api-credits-included-with-each-subscription).
Keep Console auto-reload and paid usage credits off: an org whose credit runs out is done, not topped up.
