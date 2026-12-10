---
type: Reference
title: "orchestrate, what is taken from beep-effect"
description: Each part of beep-effect's /orchestrate skill and the session commands behind it, read at beep-effect main 4ea81404b8e, with whether this repository takes it, adapts it or leaves it out, and why.
about: goals/orchestrate
---

# What is taken from beep-effect

Read in beep-effect at `main` 4ea81404b8e on 2026-12-09: the skill (`.agents/skills/orchestrate/SKILL.md`,
`HANDOFF.template.md`, `gate.sh`), the session commands (`packages/tooling/tool/cli/src/commands/Session/`:
`Session`, `Register`, `Handoff`, `Rehome`, `Rulings`, `Resolve`, `Continuity`), `Yeet/` (`gate-table`,
`merge-gate`), and the packets that shaped them: `goals/orchestrator-handoff` (a successor takes the role from files
alone), `goals/t3-native-orchestration` (T3 Code is the only route between sessions),
`explorations/session-addressing` and `goals/session-route-resolver` (find the session that owns a pull request).

The difference that decides most rows: beep-effect keeps every file of the role on one workstation
(`~/.local/state/beep/...`). Here sessions run on four machines and two providers, so a file on one machine is a
memory again. The role's record moves to a ref on GitHub
([decision](decisions/2026-12-09-the-role-record-is-a-ref-on-github.md)).

## Take

| Part | Why |
| --- | --- |
| The role is a position, not a session: a successor takes it from the record alone | The night of 2026-12-09 is the failure it prevents |
| Three procedures: take over, run, hand off | They cover each way the role moved that night |
| T3 Code as the only route between sessions; a message is a pointer, the record is the truth | A route of our own was built and retired in beep-effect (`t3-native-orchestration`) |
| Stable `clientRequestId` on each send, and reading only the reply after one's own message | An ambiguous receipt was resent blindly more than once |
| An orphan plan required on a unit's first register row | A unit nobody can reach needs its plan written before it is needed |
| Converting an in-process unit (a native sub-agent, a background shell) before handing off | It dies with the session that holds it |
| Keep the orchestrator's own context small: read the sweep's table, delegate any larger read | The 12-09 orchestrators compacted on routing detail |
| An event table: what is recorded where, and what follows (new review thread, red check, conflict, a decision of Benjamin's, a unit retiring) | It is the run procedure; the memory note did the same by hand |

## Adapt

| Part | In beep-effect | Here | Why |
| --- | --- | --- | --- |
| Who holds the role | `session note --role orchestrator` in a per-machine ledger | `orchestrator claim`, a commit on `refs/beep/orchestrator`, fast-forward only, with a generation number | Every machine and provider reads it; two claims cannot both win ([decision](decisions/2026-12-09-the-role-record-is-a-ref-on-github.md)) |
| A missing holder | Unknown, never dead; only an explicit release moves the role | A lease renewed each sweep; after 60 minutes any session may claim, and the old holder is fenced | The capped holder of 12-09 left nobody to release it ([decision](decisions/2026-12-09-a-lease-lapses-after-two-missed-sweeps.md)) |
| The register | A JSONL per machine, seven kinds (`desktop-session`, `in-process-agent`, `codex-lane`, `background-job`, `systemd-unit`, `scheduled-task`, `external-person`) | Rows inside the role record, for units no pull request names; kinds `thread`, `child-task`, `background-job`, `timer`, `scheduled-task`; addresses are thread ids and machine names, never environment ids | It moves with the role in one write; a Codex lane is a T3 thread like any other; Benjamin is not a unit |
| Finding an owner | `session resolve` joins a ledger, presence rows, Claude's index and the T3 CLI | `orchestrator route <pr>` reads the provenance footer `pr open` already writes, then the register | One source for each fact ([decision](decisions/2026-12-09-an-owner-is-read-from-the-pull-request-footer.md)) |
| The poller | `yeet gate-table` every 4 minutes from a systemd unit or a T3 scheduled task bound to the holder's thread | A systemd timer every 30 minutes runs `orchestrator sweep --deliver`, which finds the holder each time | Nothing to rebind at a handover; a stand-in's auto mode cannot block it ([decision](decisions/2026-12-09-a-timer-sends-the-sweep-to-the-holder.md)) |
| The gate table | One row per open pull request with the yeet window and receipts | The sweep's report: green, red introduced, red inherited, cancelled and superseded, conflicting, threads open | Here the window and receipts do not exist; telling a cancelled "not held" red from a real one does |
| `HANDOFF.md` rendered from stores plus hand-kept prose | A file in `~/.cache` | The record is the hand-off; prose (promises, next actions) stays in `~/.cache/beep/orchestrator/` on the holder's machine and is sent to the successor as a brief | The prose holds thread links and environment ids that a public ref must not |
| Inherited reds | One `unblocks-main` pull request per red episode, merged first | One owner and one fix for a red on `main`, recorded in the register; the merge queue checks it | The same rule without yeet's label machinery |

## Leave out

| Part | Why |
| --- | --- |
| `session ruling add` and its store | Benjamin's rulings here are decision files, listed by `bun run beep decisions list`; a second log would drift |
| `session rehome` | It copies history between repository partitions of one ledger; there is no ledger here |
| `session continuity` and presence rows | The footer and `detectSession` already say who a session is |
| The yeet merge-gate, its 20-minute window, final-check receipts and S11 `--relaxed` merges | `bun run beep pr merge <n> --wait --head <sha>` and the merge queue are the gate here |
| The fan-out cap of three open pull requests per goal | Leave it out ([decision](decisions/2026-12-09-no-cap-on-open-pull-requests-per-goal.md)) |
| The host-pressure table of where to launch | No local checks on any machine; account-pool chooses accounts, and `check-footprint` owns host load |
| Money-only escalation ("the operator is pulled in only for money") | Here product and architecture choices are Benjamin's unless he delegates them, as `CLAUDE.md` says |
| `gate.sh` | A wrapper kept for old pollers; there are none here |
