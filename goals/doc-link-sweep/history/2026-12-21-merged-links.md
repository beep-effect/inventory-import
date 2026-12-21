---
type: History
title: Agent briefings and kit description after merge
description: Which package files matched their merged revisions and which review receipts still need verification.
---

# Agent briefings and kit description after merge

## Agent briefings host

[PR #2190](https://github.com/beep-effect/inventory-import/pull/2190) passed all four required checks at
`9ef391aeef` and merged as `532e4981a0`. The files under `packages/agent-briefings/host` matched the
[reviewed revision](2026-12-20-agent-briefings-host.md#verification-at-ceca3e5d80) at `ceca3e5d80`,
the merge and main at `2e69096c9d`.

The local report available for comparison covered `28d986d6d7`. It predates the final reading.
To count the nine paired verdicts at the final revision, recover the report whose hash is in the
review record and compare its source and target hashes, or repeat the readings.

## Kit description

[PR #2198](https://github.com/beep-effect/inventory-import/pull/2198) passed all four required checks at
`af309b1ac2` and merged as `c7614148ba`. The package matched both revisions on main at `2e69096c9d`.
The schema and its encoded fields now link to one another. The status pill and its labelled form link
to one another too. The tests point readers to the declarations they exercise.

Both readers still need to check the edits and omissions across the whole package.

At `2e69096c9d`, the seven kit description modules contained 13 review items.
All nine links resolved, including the four in test headers. No required direction was missing.

## Comparing the local reports with main

At the same revision, `bun run beep docs link-inventory` found 56,872 review items in 7,249 modules
across 120 owners. It excluded 133 paths and reported four companion alias diagnostics in the
Bombadil experiment. There were 9,286 missing directions across the workspace. The inventory's
SHA-256 was `ac52c07131b41667ef7153c6e9eb2939d7666c21cf0627a78fe2a1a18981a3db`.

The comparison used the five reports available locally. For each module it counted every block,
each export without a covering block and any required missing header, following the review command.
It matched both readers' ballots to the recorded verdicts, then compared the item ID, UTF-16 range
and SHA-256 of the block text. The last column also requires the source and every target in that
batch to match their recorded hashes, with no open finding or missing direction on the recorded item.

| Package | Local report | Current items | Paired verdicts in report | Matching blocks | Also matching recorded context |
| --- | --- | ---: | ---: | ---: | ---: |
| Access contract | `f2f24e094c` | 173 | 173 | 161 | 149 |
| Access domain | `2c5cc86caa` | 802 | 800 | 793 | 554 |
| Access host | `c9d8a615a9` | 920 | 917 | 913 | 839 |
| Access web | `1405a58ec6` | 1,012 | 1,012 | 1,012 | 842 |
| Agent briefings host | `28d986d6d7` | 9 | 9 | 4 | 1 |

The table helps prioritize rereads. For example, four access web targets changed even though all
1,012 blocks matched. Recheck the 170 affected items. For both hosts, look for the later reports
before repeating work. The full review still needs to compare the current target lists and obtain
paired verdicts at the final revision before retiring the regression gate.
