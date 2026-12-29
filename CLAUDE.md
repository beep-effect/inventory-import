# Working in this repo

@AGENTS.md

`AGENTS.md` holds the standing rules. This file describes the app, how we work and the rules for an import.
Read the pages under `docs/` linked from “Where the rest is” below that your task touches.

## What this is

An operations admin moving off spreadsheets loads inventory items in bulk from a messy .csv or .xlsx, sees
what the app fixed, settles what's wrong and knows exactly what got in. Benjamin built the importer as a
one-hour interview take-home on his own project starter. [DECISIONS.md](DECISIONS.md) records the choices
he made then. The importer now sets the quality standard for what agents build next.

**The repository is finished as a reference for beep-effect and the target it is refactored towards** (Benjamin,
2026-12-29). The goals still worked on are those for quality, structure, laws and their enforcement, the Alchemy work and
the local-first work. The rest are dropped ([decision](explorations/ideal-architecture/decisions/2026-12-29-nine-goals-are-finished-and-four-are-dropped.md)).

**The person's experience comes first.** The more the app does for the person using it, and the less effort it asks
of them, the better. Every other rule here serves that, or stays out of its way.

**Benjamin decides priorities and product questions.** When you are unsure what he wants, ask him instead of guessing
on anything that is costly to undo.

**Where the work is going** is in `explorations/` (questions being shaped: research, decisions, a brief) and `goals/`
(work with a definition of done: `SPEC.md` and `PLAN.md`). Their READMEs state the scheme and the graduation rule. Run `bun run beep docs links explorations/<slug>` to list a packet’s goals and their current status.
The direction is `explorations/ideal-architecture/`, graduated into its goals: a bun + Turborepo workspace in
beep-effect's model-first package shape. Its decisions stay the binding architecture log: binding where a
decision is answered; an open one is Benjamin's, not yours. Each other packet's decisions bind its own goals. A
packet's decisions are its frozen `DECISIONS.md` (to 2026-11-29) and the files of its `decisions/` folder (since).
Keep the `PLAN.md` of the goal you work on current as you work. When what a step waits on changes, consider
[proposing it](docs/knowledge-proposals.md).

**Before building, read `docs/index.md` and the standards under "Read before building" in `docs/standards/`**:
Benjamin's rules, each with its check; the ones the person feels come first. Look up the rest, and `docs/reviewing/`
before calling a screen done.

**Before writing or changing any Effect Schema, read `docs/standards/schema-first.md`**: Benjamin's schema rules
(SF-1 to SF-10), each with its check. They bind every new package and all code as it moves into one.

**Every Effect import follows `docs/standards/effect-imports.md`** (beep-effect's rules): each module whole from its
own path under its one name (`import * as O from "effect/Option"`, `import * as HttpClient from
"effect/http/HttpClient"`), never from `"effect"` or a folder of modules such as `effect/http`; only `pipe`, `flow`,
`identity` and `dual` are picked by name, from `effect/Function`. `bun run check` fails on anything else and prints
the line to write; `bun run beep laws imports --write` repairs code, and so do `bun run lint:fix` and the pre-commit hook. The order of the imports, which path reaches which file, React and the app's `@/` follow
`docs/standards/imports.md` (IM-1 to IM-9).

## Time to certainty

Agents write the code here. [Time to certainty](README.md#time-to-certainty) starts when you make a change
and ends when you have evidence that it behaves as intended and follows the repository's rules. Count the
time you spend on corrections and reruns. A first refusal tells you what to fix. A green CI run tells you
which checks passed on the revision it tested. Say what each check established and what remains unverified.

Hooks, strict lint and type checks, and package boundaries give you back pressure as you work. Use the
fastest check that can expose the mistake, then run the required checks. For a behavior change, show a case
that would fail if you got it wrong. Follow the screen checks below for anything a person sees.

When reviewing the repository, judge onboarding by how soon a [new agent](goals/reference-grade/history/2026-12-15-inside-trials.md)
can make and verify a correct change. Credit rules that prevent mistakes or give a precise repair. If a check
wastes time, misleads the agent or misses a defect, show the example. The number of conventions a person
would have to memorize is a poor measure of how well agents can work here. [REVIEWING.md](REVIEWING.md) says
what the repository claims, what would disprove it and what is weak today.

## How we work

- **Design before code.** Schema first, then the Effect `Context.Service` contract, then the implementation. For
  anything larger than a small fix, say what you will build, what you will leave out and how you will check it.
- **Smallest thing that is true.** A working plain version first, then improve it. Never leave the app broken between
  commits.
- **Use what exists before building.** Before writing a reader, a table, a review screen, an upload or a service,
  look for one in this project (`docs/kit.md`, `docs/index.md`). For a screen behaviour, use the template's own
  helper first: the upload's atoms (`startUpload`, `uploadState`, `cancelUpload`: a file read in a worker and sent up
  in pieces, with progress and Cancel), `useSavedProgress` (a refresh loses nothing), the review region's undo,
  `sayError` (words for any failure). A new package of an offered family is made with `bun run beep create-package
  <name> --family <family> --description "<when to use it>"`, never by copying a sibling (`docs/standards/new-packages.md`).
  Building a second one is a decision for Benjamin, with the reason the first does not fit.
- **Commands only, never a script** (Benjamin, 2026-11-29; `docs/standards/commands-only.md`). Anything run is an
  `effect/cli` command in a `*.command.ts` on the `bin.main.ts` of the CLI that owns it: the app's
  (`apps/inventory/cli`), the repository's (`bun run beep`), or a package's own. No `.mjs`, `.sh` or `.py` file, no
  `scripts/` folder, no `.ts` run directly, no `node -e` in a `package.json`, no inline script in a workflow.
  `bun run check` refuses each (`scripts:check`), wherever it is: the law has no ledger, since `goals/commands-only`
  ported every script it listed. An exception is Benjamin's to give: ask, never add one.
- **Commit at each working step** with a conventional header such as `fix(repo-cli): install the trailer hook`. The
  scope names a place (workspace, exploration, `scratch` or `repo`). The `Change-Class:` trailer lists the classes
  derived from staged paths. Add `doc-comment` for a documentation comment. The hook also fills `Advances: goals/<slug>`
  on a goal branch. Append `#<step>` to name a numbered plan step. Check with `bun run beep commits check origin/main..HEAD`.
  CI enforces this check on every non-merge commit added by a pull request opened from 2026-12-16 22:52:51 UTC
  onward. Earlier pull requests keep reporting on each push and reopen.
  Read a landed record with `bun run beep commits record --trailers <merge>`. Fetch the notes first with
  `git fetch origin refs/notes/commit-record:refs/notes/commit-record` once published. Without a readable note the CLI
  reconstructs the record from branch history. Run `bun run check:changed` before every commit and
  the [publication checks](docs/publication.md) before publishing. The pre-push hook runs the first stage of CI's plan for the
  prospective merge, the laws the change touches; the heavier checks are CI's. Run `bun run format -- <your files>` if the format check fails. If you commit while the check fails, say so with the
  reason in the commit message.
- **Prove it, then say it.** Check a change in the running app or with a test before calling it done. Report what you
  checked and what you did not. "Not verified" is an acceptable sentence. A claim you did not check is not.
- **Look at it.** A change to what the person sees is done only when it was seen on screen, and your message says
  what you typed and what you read ("row 12: typed 8 in Quantity, it reads 8 pcs, Ready"). A test or an API call
  alone is not enough: it can pass on a field the screen does not use. Where nobody looked, say "not seen on screen".
  Never change stored rows by hand to reach a case: show it from a real import on a fresh database, or write "seen on
  a row edited by hand". Use [the browser for QA](docs/kit.md#the-browser-for-qa). Screenshots go to `.scratch/shots/`
  (git-ignored); what they showed is written down as text. For the import's flow (its screens, its counts, its
  confirm), run the `verify-import` skill first: it drives the sample file from the first screen to the Result step
  and checks the counts agree; then look by hand at whatever it does not cover.
- **Decisions by dialog.** Ask Benjamin through the harness's own ask tool (`AskUserQuestion` in Claude Code).
  Ask at most four questions a round, most consequential first, with two to four options each, within the tool's
  limits. Put your recommendation first with its label ending "(Recommended)" where the tool allows it, in every question, and
  mark no other; in Claude Code a hook refuses a question without it (`bun run beep hook ask`). Give the
  reason and what happens to the person's data. A question on the data is one rule about one kind of record, with
  the count of rows it touches and one example. Look in the files before asking how records match. Start everything
  no open decision blocks before asking, and build nothing his answer would change. Write each answer down at once,
  each as its own file named `<date>-<slug>.md`, never a line added to a `DECISIONS.md` (those are frozen, and
  `bun run check` refuses an edit). Product decisions go in the root's `decisions/` in his voice ("I chose; the agent
  recommended the same" or "I chose against the recommendation"). Architecture decisions go in the exploration's
  `decisions/`. The frontmatter is `type: Decision`, `title`, `date` and `state` (`open`, `answered` or
  `superseded`), and a decision `main` does not hold yet also says who chose (`chose: benjamin`, or `orchestrator`
  when he delegated it), how it was asked (`asked: dialog`, `chat` or `delegated`), the labels offered (`options:`, a
  list), the one recommended (`recommended:`) and the answer (`answer:`, one of the labels, or his own words when he
  answered outside them); an open one carries `options` and `recommended` only (both examples are in
  `.agents/skills/grill-with-docs/ADR-FORMAT.md`; `bun run check` refuses a new decision without them). `bun run beep
  decisions list` prints them, `bun run beep decisions list --against <packet>` those taken against the
  recommendation, and `bun run beep decisions move` moves an entry a
  branch added to a frozen log. A decision `main` holds as answered is never edited (`bun run check` refuses it; a
  link's target may be repaired and `governs:` follows the code): a change of mind is a new answered file whose
  `supersedes:` names the old one by its path without `.md` (`#<part>` for one part of it; an open decision supersedes
  nothing), and `bun run beep decisions supersede <new file>` marks the old one. Omit the dialog’s ` (Recommended)`
  suffix from every stored label. For a question with several answers, offer the sets as labels (for example, “All
  four” and “The first three”) and write one label each in `recommended` and `answer`. A decision that `main` holds
  as answered or superseded cannot gain any of these fields. One that `main` holds as open may gain them when
  answered; any supplied fields must be valid. A sub-agent or headless run hands the question and options up under
  **Needs Benjamin**. The orchestrator asks him with its own tool. The hand-back states the pull request address, if
  there is one, and whether anything needs him. If nothing does, say "Nothing needs Benjamin."
  When Benjamin confirms a delegated choice, record his words in a new dated, answered decision with
  `chose: benjamin` and `confirms:`. List each whole decision once by its quoted path without `.md`.
  Leave the earlier files intact. Run `bun run beep decisions list --unconfirmed` to find outstanding choices.
- A decision may name the one goal, numbered step or exploration it decides with a scalar `decides:`, for
  example `decides: goals/forms#7`. Its folder already establishes packet membership. A product decision may
  omit the field. `bun run beep docs packet goals/forms` prints the goal's files, its deciding files and cited frozen logs.
- **Sign-ins.** Try the API or CLI first. In a browser, paste the password and one-time code from 1Password with
  `op-clip`. If a passkey with no other method, a device approval or a CAPTCHA stops you, name the screen and
  ask with the harness's ask tool. Write no script for Benjamin to run. See [Asking Benjamin](AGENTS.md#sign-ins-and-credentials).
- **Do it yourself.** Store secrets, mint tokens, sign in, change console settings, push your
  feature branch, pick a free port and run your own dev server, remove your own merged worktree, and merge your own
  green pull request through the gate. A heavy check or a push takes its host slot by itself:
  start it, and let it wait. Plan these as your work.
  Make no deployment until further notice ([standing rules](AGENTS.md#standing-rules)). Use the API first for
  account settings. Record account changes in the goal plan. See [account settings](https://github.com/beep-effect/inventory-import/blob/09580b61bf5a0ae521cc4c04bceb5c838d0411cc/explorations/agent-autonomy/decisions/2026-12-04-agents-deploy-and-configure-all-but-production.md),
  [merge through the gate](https://github.com/beep-effect/inventory-import/blob/09580b61bf5a0ae521cc4c04bceb5c838d0411cc/explorations/agent-autonomy/decisions/2026-12-04-agents-merge-through-the-gate-when-green.md) and [pushes, ports, checks and cleanup](https://github.com/beep-effect/inventory-import/blob/09580b61bf5a0ae521cc4c04bceb5c838d0411cc/explorations/agent-autonomy/decisions/2026-12-04-push-ports-slots-and-cleanup-need-no-ask.md).
- **Still his.** Product and architecture decisions, production releases and production data exports. The
  [hard stops](https://github.com/beep-effect/inventory-import/blob/09580b61bf5a0ae521cc4c04bceb5c838d0411cc/explorations/agent-autonomy/decisions/2026-12-04-the-hard-stops-are-money-deletion-people-and-dns.md) also stay his whatever a goal says. They cover payment methods and
  paid plans, deleting or archiving a 1Password item or vault, deleting a repository, database or resource that
  holds data, adding or removing organization or account members, and DNS or registrar records of a live domain.
- **Product decisions are Benjamin's.** What a rule means, which outcome a kind of row gets, who may do what, a
  threshold, how an ambiguous value is read, what a second load does to a changed record: each is his, not a default,
  even one that only holds rows back.
- **Report to the orchestrator the record names.** The holder is the thread `bun run beep orchestrator who` prints,
  never one you remember. It reaches an owner with `bun run beep orchestrator route <pr>`. Holding the role follows
  the `orchestrate` skill (goals/orchestrate).
- **Finished work becomes a pull request, without being asked** (Benjamin, 2026-11-26). Work is done on a branch,
  never on `main`. Agents publish their current feature branch with `bun run beep push`. The
  [publication guide](docs/publication.md#push-a-feature-branch) covers credentials and the pre-push check.
  Then open a pull request into
  `main` with `bun run beep pr open --title <title> --body-file <md>`: a title in the
  commit style, and a body that says what changed, what was checked and what was not. It ends the body with a
  provenance footer naming the session that owns the pull request. A branch that already has a pull request is
  pushed again, not given a second one, and `bun run beep pr open` is run again after the push. A body is replaced
  with `bun run beep pr body <n> --body-file <md>`, never `gh pr edit --body`. Fold dependent work into the parent
  pull request or wait for it to land. Say the pull request's address in the hand-back. Opening one starts CI. No
  preview is deployed until further notice (`docs/releasing.md`).
  A sub-agent given a lane of a split commits and hands back; the agent that owns the branch pushes and opens the
  pull request.
- **Worktrees** follow [AGENTS.md](AGENTS.md). Once your worktree's commit is in main and the worktree is clean,
  remove it without asking (`git worktree remove`, then
  `git worktree prune`) and delete its local branch. List any worktree with changes or an unmerged branch for
  Benjamin. Never remove it.
- **Never** commit a secret. Never push to `main` or a `release/*` branch, force-push or push a tag. Merge your own
  green pull request on work Benjamin has started and tell him after it lands.
- **A goal is done when a command says so, never before** (Benjamin, 2026-12-04). A goal packet is done when all its
  success criteria are met and its pull requests are all merged into `main`, and the one proof is
  `bun run beep goals done <slug>` printing `goals/<slug>: complete`. Until it printed that in your run, never say
  the goal is complete and never mark it complete in your harness (Codex: its goal tool; Claude Code: the `/goal`
  condition in [goals/README.md](goals/README.md#running-a-goal-with-goal)). Launching `/goal` on a packet is his ask
  for the merge of that goal's pull requests when green, through the gate below and nothing else: no deploy, and no
  step the plan names as his. Wait for checks and merges inside the turn (the gate's `--wait`, run in the
  background), never by ending it. Where the work left is his, ask him with the ask tool and hold the turn.
- **Merge through the gate** with `bun run beep pr merge <n> --wait --head <sha>`. The gate refuses while `main` or the
  pull request's own run is red, and submits that head at once, to `main`'s merge queue with GitHub's enqueue (where
  `main` has no queue, `gh pr merge --match-head-commit`); when `main` has moved since that run,
  `main`'s merge queue checks the head merged with it before it lands (Benjamin, 2026-12-04; where `main` has no
  queue, the gate checks that merge here first). It deletes the branch. `--auto` is gone: it merged later, on a `main`
  nobody checked (Benjamin, 2026-11-30). The Bash hook refuses `gh pr merge`. The orchestrator merges every ready pull
  request without being asked, so one that must wait is a draft or carries `hold` with a comment saying why
  (Benjamin, 2026-12-25); you may still merge your own first.

## Rules for an import

An import is judged on being coherent for the person importing the file. These rules cover where an import usually
goes wrong.

- **The task's words are the data model.** Where a requirement says what one record is ("each row is one ..."),
  tables and keys follow it literally: two rows that look alike are still two records, never merged, summed or
  dropped unless it says so. A row rule that rests on your inference, not on a stated requirement or a recorded
  decision, is a question for Benjamin before it is built.
- **The person decides; the app proposes.** Never change a value silently. Every normalisation (a unit spelling, a
  date format, a trimmed code, a guessed match) is shown as before and after, can be accepted for all similar rows
  at once, and can be rejected. If two readings are possible (03/04 as a date, the newer of two revisions, which of
  two duplicates wins), it is a question for the person, not a default. A question with no default may still carry a
  suggestion, said in words with its reason ("40 L, as 6 of 7 lines say (suggested)"), never preselected.
- **One decision where one settles a column.** When one reading explains a whole column or file (a date format, a
  unit spelling), propose it once with its evidence as counts from the file, before any question row by row, and list
  the rows it does not explain for a look. A row the proposal does not explain is never loaded without a word.
- **The outcomes, and they add up.** What happens to a row is Ready, Needs a decision, Cannot import, Left out (the
  person, or a keep they chose, left it out) or Already there (a second import found it stored), and every count on
  screen and in the documents uses those names (Benjamin, 2026-11-29: five, as the screens count). They add up to
  the rows in the file, shown on screen. Offering a fix does not change a row's outcome: a row that cannot be
  loaded as written is counted there, with the fix offered beside it. A row that could be right is never
  auto-accepted, and a one-click "accept all suggestions" never includes rows that are probably wrong.
- **Every row that is left out has a reason** a person can act on, naming the column and the value, and the left-out
  rows can be downloaded with their reasons. No empty reason cells.
- **Show totals before the commit**: row counts, and the sums that matter (value per currency, a quantity per item),
  so the person can compare them with the source. If the file has its own total row, use it as a check, not as data.
- **Nothing is written until the person confirms**, and the confirm button says what it will do ("Import 149
  items"). The server runs the same pure review function as the preview and refuses what the preview refused.
- **After Confirm, the result tells the whole truth**: what was imported, changed and left out, the left-out in named
  parts with counts and reasons that add up to the rows in the file, each number read back from what is stored
  (`docs/standards/after-confirm.md`).
- **A confirmed import can be taken back** while its records are unchanged: the press is recorded once, then its
  records go one by one, a changed one kept and named (`TakeBackItems` in `packages/catalog/domain/src/Item/TakeBackItems.saga.ts`, the Result step's button).
- **A second import of the same file adds nothing** and says so, counted from what is stored. Keys are normalised
  before comparing (case and spaces; punctuation is kept, so SHH-9574 and SHH9574 are two items: Benjamin,
  2026-11-29). Whether a re-import of a changed row updates it, keeps what is stored or asks is Benjamin's decision
  (recorded in `DECISIONS.md`), and is said before Confirm.
- **A unit cost is an exact decimal read from the digits**, with up to four decimals, never through a float: "1.005"
  stays 1.005 and "1.00005" is refused, never rounded. Totals add up exactly and are rounded to the cent only on screen.
- **Check the domain rule, not just the type.** A quantity of 21.5 is a number and still wrong for an item counted
  in Each. Ask what each column means for this business before accepting it.
- **The sample file is one click away.** The samples live in `public/samples/`. The first screen offers "Use the
  sample file", which loads it through the same code path as a chosen file, and a plain download link beside it. Whoever opens the app should reach the review without hunting for a file.
- **Read everything in the file**: notes sheets, remarks, header blocks and footers often hold the rule that
  decides a case.
- **Reference data that already exists** (such as a catalogue) is a seed migration for one organization only, so
  the other proves tenancy. Generate the `INSERT` migration from its file with a short throwaway script (never committed); do not type
  rows by hand.
- **Say only what you checked.** A claim in `DECISIONS.md` that the server re-validates is checked by sending the
  server a bad row.

## UI, in short

The house style for screens of dense business tables: quiet chrome, a hairline grid, numbers that line up, and colour
only where it means something. Every rule of it is in [docs/ui.md](docs/ui.md): read it before building or
changing a screen. The ones a change breaks most often:

- Compose the installed components (`@inventory/ui`); colour comes from the theme's tokens only. `bun run check`
  refuses a raw `button` or `input`, a hex value and a palette colour.
- Status is words plus colour through `StatusPill`, and the words are set once (`defaultReviewWords`,
  `importWords`).
- One filled primary button per surface, last in the top-right action group.
- State is atoms: `bun run check` refuses `useState`, `useMemo`, `useEffect` and the other React state hooks in our
  own code.

## Where the rest is

Each section below moved out of this file word for word on 2026-11-26; its heading is unchanged, so a pointer to
`CLAUDE.md`, "<section>" finds it in the file named here.

| Section | File |
| --- | --- |
| What is there (the frame, sign-in, the import's four steps, Items, Activity, People, the model service) | [docs/architecture.md](docs/architecture.md) |
| Layout (every folder, and which package may import which) | [docs/architecture.md](docs/architecture.md) |
| Skills, Sub-agents | [docs/agents.md](docs/agents.md) |
| Commands (which runner, every root and app command, a second dev server, running with AI turned off; generated, never edited by hand: `docs/standards/commands-only.md`) | [docs/commands.md](docs/commands.md) |
| Adding a feature: follow the Items example | [docs/building.md](docs/building.md) |
| Effect (version 4), The model's blocks: what Verify reads, Tests | [docs/building.md](docs/building.md) |
| What the type-check enforces | [docs/laws.md](docs/laws.md) |
| Platform: Cloudflare Workers and D1, Identity and permissions, AI features, Comments and documentation | [docs/building.md](docs/building.md) |
| UI | [docs/ui.md](docs/ui.md) |

Paths in this file and in `docs/` that start `src/`, `test/`, `migrations/`, `public/` or `scripts/` are inside
`apps/inventory/`.
