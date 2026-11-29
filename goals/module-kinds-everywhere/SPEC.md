---
type: Goal
title: "Module kinds, everywhere"
description: "The structure module-kinds gave the catalog model and the four context layers, taken to every package: the registry of kinds holds every file of the workspace, the usage model's blocks sit in files of their kind, each .rules.ts file says what it is, a kind's files sit in its folder, a model and a contract export by a pattern for each kind, and the alchemy-domain-uptake goal builds into the registry's homes, with no change to what the code does and no model's lock changed."
status: done
from: explorations/module-taxonomy
---

# Module kinds, everywhere

Benjamin asked, on 2026-11-28, whether a goal migrates every existing package and module to the structure tried in
`scratchpad/experiments/catalog-model` and `scratchpad/experiments/kind-registry`. One did not.
[module-kinds](../module-kinds/SPEC.md) moved the catalog model's blocks and gave the four layers of a context a
registry; it names every other package a non-goal, and the exploration's brief says of the registry for them "not
this goal; needs the census first". He chose a new goal from the same exploration, and answered decisions 14 to 21
the same day ([DECISIONS](../../explorations/module-taxonomy/DECISIONS.md), 2026-11-28).

[The brief](../../explorations/module-taxonomy/BRIEF.md) is still the design of a file's kind, its exports and how it
is read. This packet holds what done means for the rest of the repository and the order of the work.

## What is there today

Counted at `e3673012`, code files under `src`. The Files column counts every one; the two columns after it leave
out a file under `internal/`, which the registry does not ask (Constraints).

| Family | Packages | Files | With no ending | `.rules.ts` |
| --- | --- | --- | --- | --- |
| The contexts (catalog, access, usage) | 10 | 223 | 0 | 24 |
| Kernel, drivers, client, review, infra, ontology | 8 | 106 | 12 | 8 |
| The CLI | 1 | 92 | 2 | 41 |
| The two apps | 2 | 55 | 54 | 0 |
| Foundation | 8 | 98 | 48 | 1 |
| `ui` | 1 | 135 | 116 | 0 |

About twenty endings outside the contexts are used by one or two files each (`.pointer`, `.mark`, `.measure`,
`.format`, `.words`, `.hook`, `.keys`, `.data`, `.templates`, `.d1`). `packages/usage/model/src/Allowance/Allowance.aggregate.ts`
still declares its event and its command in the aggregate's file, which is why `laws block-files` still allows that
anywhere. These are a first count, made with a shell loop;
[the census](../../explorations/module-taxonomy/research/02-the-census.md) replaced them on 2026-11-29 (105 and 54
in the second and fourth rows, 19 unknown endings on 52 files).

## Objective

Every code file of the workspace outside an `internal/` folder is held by the registry of kinds, and
`bun run check` refuses one that is not. A
product package's file has an ending the registry knows. A library's file is named for its module, as Effect's own
are, or carries a kind. Every block of every model sits in a file of its kind, in its kind's folder, and no
`.rules.ts` file holds what another kind names. A model and a contract export by one pattern key for each kind, and
a test reads a block as source does. `alchemy-domain-uptake` builds each new block into the home the registry gives it. The code does
what it did before.

## Non-goals

- **Any change to what the code does**, to a rule of a model, or to a sentence a person reads.
- **Building a block the app does not have.** [alchemy-domain-uptake](../alchemy-domain-uptake/SPEC.md) builds them.
  This goal moves and renames what exists (decision 19).
- **Remodelling access.** `packages/access/model` has no aggregate; its rules, ports and handlers become aggregates
  and decisions under the uptake goal's move 6, in the new homes. Here they are only classified and renamed.
- **Export keys outside a model and a contract.** Decision 25b gives those six packages a pattern key for each
  kind; every other package's keys stay as they are.
- **`laws boundaries` reading the registry.** That is [module-kinds](../module-kinds/PLAN.md)'s step 4; this goal
  gives it the layers to read.
- **Removing patches `04` and `05`.** This goal writes the note that asks upstream for each (decision 25c); the
  patches stay until the library carries them.

## Constraints

- **A file under `internal/` is its package's own and is not asked**, as the registry has it today
  (`Kinds.schema.ts`, "A file under `internal/` is its package's own and is not asked"): no ending is required of
  it and the laws do not place it. The census still lists each one, so what hides there is counted.
- **Answered decisions bind**: 1 to 13 as module-kinds built them, 14 to 23 as answered on 2026-11-28, 24 of 2026-11-29, 25 of
  the same day, which replaces 5, 8a and 8c and answers 23b, and 26 to 35 of the same day. Where an entry
  says the agent placed it, the call is his to overturn.
- **No model's lock changes.** `packages/catalog/model/test/Catalog.lock.json` and
  `packages/usage/model/test/Usage.lock.json` are byte for byte the same after every step. A run that needs
  `UPDATE_VERIFY_LOCK=1` is a failed step, and is put back.
- **A rename to a kind the registry already has goes ahead; a new kind is his** (decision 17). The census proposes
  each with its count and one example, and new kinds reach him in one batch for each family of packages.
- **No export key changes before the experiment has proved a pattern key** (decision 25b) on a copy of the
  catalog's model and contract: the type-check, Vite, the Worker's build, Verify, the docs check and the app's two
  `.mjs` scripts. One that does not resolve it is his to hear before a key changes.
- **A kind earns its row** (decision 25e): a kind of the registry says what its files must declare, in words a law
  could check. The census proposes a merge or a rename for one that cannot; the merge is his.
- **A `.rules.ts` file is renamed only after its group's rule is his** (decision 16): one rule for one kind of file,
  with its count and one example.
- **Where a file lives is this exploration's word; what is built is alchemy-domain's** (decision 19). Neither brief
  is rewritten for the other.
- **No rename in a file another open goal is changing, in the same change.** A package the uptake goal has a branch
  open on is moved first or after, never during; he says which when a step meets one.
- **A model's block files carry `@category` and `@since`; no other file does** (decision 18,
  `docs/building.md`, "Comments and documentation").
- **The experiments are the pattern, not the source**, as in module-kinds.

## Acceptance

- [x] `goals/alchemy-domain-uptake/SPEC.md` and `.claude/agents/domain.md` say a file's home is the registry's, the
      domain brief has its "Homes" note, and the inventory names no path that was renamed
      (`python3` over its paths and bare file names, step 1: 188 mentions of 16 files rewritten).
- [x] `packages/usage/model` has an event, a command, a state and a transition file for `Allowance`,
      `bun run --cwd packages/usage/model verify` passes, and
      `git diff --stat main -- packages/usage/model/test/Usage.lock.json` prints nothing.
- [x] `laws block-files` refuses an event or a command declared in an aggregate's or a decision's file, with a test.
- [x] The census is a research report in `explorations/module-taxonomy/research/`: every code file of every package
      with its layer and kind (a file under `internal/` listed as such), each of the `.rules.ts` files with what it declares, and each ending the registry does
      not know with the kind it is or the row it asks for
      ([research 02](../../explorations/module-taxonomy/research/02-the-census.md), at `760ef4d8`).
- [x] The registry has a layer for every package of the workspace, and `bun run check` fails on a file of any
      package outside `internal/` that it does not hold (a test in `packages/tooling/tool/cli/test` adds one to a driver, one to an app
      and one to a library, and expects each refusal).
- [x] No file outside a library has no ending:
      `bun run beep laws block-files` lists none, and the registry names no file by its path.
- [x] No `.rules.ts` file is left whose census row names another kind, and the registry's `rules` row says what the
      ending means.
- [x] The registry has a `value` row and `laws block-files` holds a model's `.value.ts` to one value, a `.id.ts` to
      one id, and either to a `values/` folder, each with a test.
- [x] `laws block-files` refuses a command of a model outside a `commands/` folder and an event outside an
      `events/` folder, whatever the count, with a test; no model's lock changed by the move.
- [x] No value of a model that a second file reads is declared outside a `.value.ts` or `.id.ts`: the list of
      [research 01](../../explorations/module-taxonomy/research/01-the-values-of-the-models.md), re-run on the three
      models, names none. Step 14 moved the list's values. Re-run by a second reader on 2026-11-29
      ([research 04](../../explorations/module-taxonomy/research/04-the-values-read-a-second-time.md)): every row of
      the list holds, and the method, run over the whole tree, finds 17 schemas a port takes or answers with that the
      list never named, of the sort step 14 moved three of. He answered that they move (decision 35a), and step 23
      moved them, with twelve more of the same sort that pull request 152 and the draft store brought after the list
      was read.
- [x] No file of `Import/`, `Row/` or `Group/` of the catalog's model imports a value from `Review/`. Benjamin read
      decision 25d so on 2026-11-29 ("Values only"): `rg "Review/" packages/catalog/model/src/{Import,Row,Group}`
      prints four lines, each a function or a reference of `Review/` read by `Import/Rematch.rules.ts` or
      `Import/Imports.handler.ts`, and none a value.
- [x] The experiment's report says, for each of the six tools, whether it resolves a pattern key, with the command
      run and what it printed
      ([research 03](../../explorations/module-taxonomy/research/03-a-pattern-export-key-in-six-tools.md), step 17:
      all six do; `laws boundaries`, outside the six, does not read one).
- [x] The `exports` of the three models and the three contracts hold one pattern key for each kind another package
      reads and no key written for one file, and a law refuses a key that names a file, with a test.
- [x] No value of a contract that a second file reads is declared outside a `.value.ts` or `.id.ts`: research 01's
      list, re-run on the three contracts, names none. Step 19 moved the list's values and seven of the eight
      its checker added. Re-run by a second reader on 2026-11-29 (research 04): every row of the list holds, and the
      method finds 31 parts of a contract's read or payload the list never named, of the sort of the eight. He
      answered that they move (decision 35a), and step 23 moved them.
- [x] The census lists each kind outside a model with what its files must declare and whether a law can check it.
- [x] `laws block-files` reads the tests of a model and refuses one that picks `Event`, `Command`, `decide` or
      `evolve` by name, with a test.
- [x] `docs/` holds an upstream note for patch `04` and one for patch `05`, each listed in `docs/index.md`.
- [x] The messy sample imported through Confirm on a fresh database stores 155 items, seen on screen after each step
      that renames a file of `packages/catalog`, `packages/client` or an app.
- [x] `bun run check`, `bun run check:full` and `bun run docs:check` pass after each step. `check` passed at each
      step; `check:full` was run once, after step 15 (134 of 135 tasks, the app's slow suite failing one test on a
      timeout, then passing 138 of 138 run again alone).

## Decisions

- 2026-11-28: "New goal, same exploration". This packet, with module-kinds closing on its own step 4.
- Decision 35 (the 48 values of research 04 move; the nine unchecked `make` calls stay; four Defaults exemptions
  out; the domain agent's two `Allowance.rules.ts` rows rewritten): the same file, 2026-11-29.
- Decision 34 (`machine`, `controller` and `keys` merged into other kinds): the same file, 2026-11-29.
- Decisions 26 to 33 (the new kinds of each family, the three rules of the `.rules.ts` files, the barrels): the same
- Decision 25 (a kind's folder whatever the count, a pattern export key per kind, and four changes more): the same
  file, 2026-11-29.
- Decisions 22 and 23 (a value's ending, its folder, and what the count changed): the same file, 2026-11-28.
- Decisions 14 to 21: [DECISIONS](../../explorations/module-taxonomy/DECISIONS.md), 2026-11-28.
- Decisions 1 to 13: the same file, 2026-11-27.
