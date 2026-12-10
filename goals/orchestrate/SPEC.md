---
type: Goal
title: "orchestrate"
description: The orchestrator is one registered role with a known holder, kept on a ref on GitHub that every machine and provider reads; a handover moves the role, the register and the sweep together, a lapsed lease frees the role without Benjamin, and a timer sends the sweep to whoever holds it.
status: active
from: explorations/agent-autonomy
---

# `orchestrate`

Benjamin asked on 2026-12-09 for a goal packet that gives this repository something like beep-effect's
`/orchestrate` skill and the tools behind it. Not graduated from a brief: he asked for it by name, and his six answers
of the same day are in [decisions](decisions/). What to take from beep-effect, what to adapt and what to leave out is
in [MAPPING.md](MAPPING.md), each row with its reason.

## Objective

One session coordinates every other session on this repository: it routes red checks, conflicts and review threads
to the session that owns the pull request, fixes an inherited red once on `main`, merges through the gate and relays
Benjamin's decisions. Today the role lives in whatever the sessions remember. The night of 2026-12-09 showed what
that costs:

- Two orchestrator threads ran at once (625e45c4, Claude, retiring, and a5ca845d, Codex). Owners reported to the one
  they remembered, and Benjamin settled who was in charge by hand.
- A capped Claude orchestrator left a stand-in whose auto mode refused `t3_thread_send`, so nothing was routed for
  about 45 minutes, and nothing said so until a person looked.
- Which session owned which pull request, lane and child task was kept by hand in a memory note, the best record of
  what the role does today and readable only on one machine by one provider.
- The sweep was a T3 scheduled task bound to one thread id, rebound by hand at the handover.
- Lanes that died on a spent account were restarted by hand on another provider.
- A "not held" red on a cancelled run had to be told apart from a real red by reading each run.

When this goal is done the role is a record, not a memory. Any session on DankStation, beep-worker, tbk-worker or
dankserver, under Claude or Codex, runs `bun run beep orchestrator who` and gets the same holder. A claim either wins
or names who holds the role. A handover moves the holder, the register of coordinated units and the sweep's target in
one write. A holder that stops renewing loses the role after 60 minutes, and its later orchestrator commands refuse.
The sweep is woken by a timer that finds the holder each time, so nothing has to be rebound.

## Non-goals

- Moving a thread whose account is spent to the next account: [account-pool](../account-pool/SPEC.md) does that in
  T3 Code's server. This goal reads what account-pool leaves, and records a lane's new address in the register.
- A messaging route of our own. T3 Code (`t3_thread_send`, and the `t3 thread send` CLI) stays the only route between
  sessions, as beep-effect's `t3-native-orchestration` goal settled for it.
- A store of rulings. Benjamin's rulings here are decision files (`bun run beep decisions list`), never a second
  log.
- A cap on open pull requests per goal ([decision](decisions/2026-12-09-no-cap-on-open-pull-requests-per-goal.md)).
- A gate of its own. `bun run beep pr merge <n> --wait --head <sha>` is the gate; the orchestrator calls it.
- beep-effect's host-pressure launch table and its yeet window, final-check receipts and S11 relaxed merges: this
  repository's CI is the check (no local checks on any machine), and the merge queue checks the merge.
- The colour bug in the gate's `gh --json`: fixed in #1541 (`Repo.runTool` runs tools with `CLICOLOR_FORCE=0`).

## Constraints

- **Commands only** ([commands-only](../../docs/standards/commands-only.md)). Every tool is an `effect/cli` command
  under `bun run beep orchestrator`, in the repository CLI (`packages/tooling/tool/cli`). No script, no inline shell in
  the timer unit beyond the one line that runs the command.
- **Schema, then service, then implementation** ([schema-first](../../docs/standards/schema-first.md)). Step 1 writes
  the record's schemas and the `RoleStore` contract before any reading or writing of the ref.
- **Reuse before building.** The owner of a pull request comes from the provenance footer `bun run beep pr open`
  already writes (`Pr/Provenance.schema.ts`, `Pr/Session.task.ts`); its `Harness`, `SessionKey` and `Title` schemas
  are reused, not copied. GitHub reads go through the CLI's `GitHub` service and the `ci` commands' run helpers. The
  session running a command is found by `detectSession`, as the footer finds it.
- **Nothing private in the record.** The ref is in a public repository. It holds only what pull request footers
  already publish (session ids, T3 thread ids, titles, models) and machine names. No environment id, host address,
  token, account or brief: those stay in each machine's `~/.cache/beep/orchestrator/`. The schema has no field for
  them, and a test refuses a record that carries one in a free-text field.
- **GitHub quota is shared.** The sweep reads over REST, once per firing, and within the per-reader budget the gates
  and `ci relevance` already observe; GraphQL only for review threads.
- **Product and architecture choices are Benjamin's.** The eight this goal needed are answered (below); a new one is
  asked by dialog and recorded in `decisions/`.

## Acceptance

- [ ] `bun run beep orchestrator who` run on DankStation, beep-worker, tbk-worker and dankserver, under Claude and
  under Codex, prints the same holder and generation; the four outputs are in the plan's history.
- [ ] Two claims started at the same moment from two sessions: one wins, the other is refused with the winner's name
  and thread (a test of the store against a real bare repository, and one live run recorded).
- [ ] A holder that stops renewing: 60 minutes later `who` says the lease lapsed, a claim takes the next generation,
  and the old holder's `renew`, `register` and `handover` refuse, naming the new holder (a test with `TestClock`, and
  one live run).
- [ ] `bun run beep orchestrator handover --to <thread>` moves the holder, the register and the sweep's target in one
  commit on the ref, and the next timer firing reaches the successor with nothing rebound (live, recorded).
- [ ] `bun run beep orchestrator route <pr>` prints the owning session from the pull request's footer, its thread,
  its machine and the literal `t3_thread_send` call; a pull request without a footer falls back to the register, and
  says so.
- [ ] `bun run beep orchestrator sweep` sorts every open pull request's non-green runs into introduced, inherited and
  cancelled-and-superseded (a "not held" job on a cancelled run is the last), names conflicts, open review threads
  and lapsed units, and counts open pull requests per goal; a test on recorded fixtures, and one live report in the
  history.
- [ ] The sweep is woken by a systemd user timer on DankStation that sends it with `t3 thread send` to the thread the
  record names; T3 scheduled task 13025aa3 is deleted.
- [ ] The `/orchestrate` skill lives in `.agents/skills/orchestrate/` and is linked from `.claude/skills/`, with three
  procedures (take over, run, hand off) that use these commands. Taking over checks first that the session can send to
  a thread, so a stand-in whose sends are refused never holds the role.
- [ ] `CLAUDE.md`, `docs/agents.md` and `docs/commands.md` say that a session reports to the thread
  `bun run beep orchestrator who` prints, never to one it remembers.
- [ ] A lapsed lease is filled without Benjamin: the timer starts one successor thread with `/orchestrate`, on the
  next account in account-pool's order, and it claims the next generation (live, recorded).
- [ ] `bun run beep pr merge <n>` from a session that neither owns pull request `<n>` (by its footer) nor holds the
  current generation is refused, naming both (a test, and one refusal seen live).
- [ ] `bun run beep goals done orchestrate` prints `goals/orchestrate: complete`.

## Decisions

Answered by Benjamin on 2026-12-09, by dialog, each as the agent recommended:

- [The role record is a ref on GitHub, moved fast-forward only](decisions/2026-12-09-the-role-record-is-a-ref-on-github.md)
- [A lease lapses after two missed sweeps](decisions/2026-12-09-a-lease-lapses-after-two-missed-sweeps.md)
- [A timer sends the sweep to whoever holds the role](decisions/2026-12-09-a-timer-sends-the-sweep-to-the-holder.md)
- [The first pull request carries the packet only](decisions/2026-12-09-the-first-pull-request-carries-the-packet-only.md)
- [An owner is read from the pull request's footer](decisions/2026-12-09-an-owner-is-read-from-the-pull-request-footer.md)
- [No cap on open pull requests per goal](decisions/2026-12-09-no-cap-on-open-pull-requests-per-goal.md)

- [When the lease lapses, the timer starts a successor thread](decisions/2026-12-09-a-lapsed-lease-starts-a-successor-thread.md)
- [Only the owning session or the current holder merges a pull request](decisions/2026-12-09-only-the-owner-or-the-holder-merges-a-pull-request.md)

None is open.
