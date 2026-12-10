---
type: History
title: "orchestrate, step 3: the register"
description: What step 3 added (the register inside the role's record, its rules and the four register commands), what was checked, and what is left for the sweep.
---

# Step 3: the register

The register is a field of the role's record, so it moves with the role in the same write as everything else: a
handover copies it to the successor, and a claim on a lapsed or released record carries it forward. A record written
before the register existed reads as one with an empty register, so the record already on `refs/beep/orchestrator`
still decodes.

## The row

`RegisterUnit` (in `Role.schema.ts`): `id`, `kind`, `address`, `machine`, `owns`, `state`, `waitsOn` (optional),
`lastContact` and `orphanPlan`.

- `kind` is one of the five kinds MAPPING adapts from beep-effect: `thread`, `child-task`, `background-job`,
  `timer`, `scheduled-task`. They are lower case with hyphens, as typed on the command line, and carry the
  `literal-case` comment that says so.
- `state` is `running`, `waiting` or `stopped` (default `running` on `add`).
- `address` is one word (a thread id, a task id, a systemd unit, a scheduled task's id); `machine` is a
  `MachineName`.
- `owns`, `waitsOn` and `orphanPlan` are `RegisterText`: one printable trimmed line of 1 to 200 characters that
  refuses a web address, a numeric host address and the start of a provider token, since the record is public. The
  same filter is on `address`. An environment id has no shape that tells it apart, so what keeps it out is that no
  field asks for one.

## The rules

`Register.rules.ts`, pure over the record and the instant:

- `addUnit`: only the current generation's holder adds (`NotHolder` otherwise, naming the holder); a name already in
  the register is refused (`UnitExists`); a first row without an orphan plan is refused (`NoOrphanPlan`). Its last
  contact is the instant of the write.
- `retireUnit`: the holder takes a unit out; the ref's history keeps the row. A name the register does not hold is
  `NoSuchUnit`.
- `convertUnit`: the holder changes a unit's kind, address, machine, state, what it waits on or its orphan plan; the
  parts not given stay, and the last contact becomes now. This is how an in-process unit is moved to a thread of its
  own before a handover.
- `listUnits`: anyone reads; the record is `Empty`, the register is `RegisterEmpty`, or one `UnitListed` a unit.

`heldByMe` (in `Role.rules.ts`) is now exported and is the one gate of every register write, so a fenced holder is
refused the same way as its renewal is.

## The commands

`bun run beep orchestrator register add|list|retire|convert`, a subcommand group under `orchestrator`. Each write
reads the tip, decides by the rule, and writes one commit on the tip read through the same `act` as `claim` and
`renew`, so a write another session beat is `StaleTip`. `docs/commands.md` is regenerated.

## Checked

CI is the check; nothing was run locally (no tests, no type check, no laws). `bun run beep docs commands --write` ran
and loaded the CLI with the new commands. The tests are in `test/Orchestrator.test.ts`, "the register": add, the
missing orphan plan, a duplicate name, `NotHolder` for add, retire and convert, a holder fenced by a lapsed claim,
retire and `NoSuchUnit`, convert keeping what was not given, a handover and a lapsed claim carrying the register,
listing, the free-text filter, and an old record without a register decoding. Their result is in the pull request's
CI.

## Left

- Nothing updates a unit's last contact but `add` and `convert`. The sweep (step 5) reads `lastContact` to name
  units not heard from within a lease; if a touch is wanted, it is a small addition there.
- `similar-code` verdicts for the new rules, if CI's similar-code review asks for any, are written from its output.
