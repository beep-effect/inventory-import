---
type: Decision
title: "The ported readers take the csv and xlsx defaults exemption; nothing else does"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Exempt reader files only"
  - "Exempt readers and tests"
  - "No exemptions"
recommended: "Exempt reader files only"
answer: "Exempt reader files only"
decides: goals/modeling-ports#8
---

# The ported readers take the csv and xlsx defaults exemption; nothing else does

## Question

The defaults law refuses `=== undefined`, `??`, case folding and `O.getOrElse` in a new file. After the first three
packages, semver held 76 such places (54 in source, 22 in tests) and github-references 46 (15 and 31), and the
parsers of the twenty packages hold many more. `Defaults.check.ts` already exempts each csv and xlsx reader file by
name, for the reason Benjamin gave on 2026-11-26: an Option for each byte, capture or position would cost the loop
that reads every cell. What do the ported packages do?

## Answer

"Exempt reader files only". A ported source file that reads text one character or token at a time is named in
`exemptions` in `Defaults.check.ts`, with only the kinds it needs and the csv reason, as the csv and xlsx readers
are. Every other place, in source and in every test file, is rewritten with Option and schema transforms. No test file
is exempted and no line is added to the law's baseline.

- Rejected: "Exempt readers and tests", a new kind of exemption no earlier file holds; "No exemptions", a rewrite of
  every reader's loop with an allocation per character.
- Lands with: [goals/modeling-ports](../../../goals/modeling-ports/SPEC.md).
- Reverse: remove the files' entries from `exemptions` and rewrite their places.
