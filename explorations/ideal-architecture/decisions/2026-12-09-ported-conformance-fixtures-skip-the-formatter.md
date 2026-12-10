---
type: Decision
title: "Ported conformance fixtures skip the formatter"
date: 2026-12-09
state: answered
chose: orchestrator
asked: delegated
options:
  - "Ignore each package's test/fixtures"
  - "Reformat the fixtures"
  - "Move the fixtures out of the formatted tree"
recommended: "Ignore each package's test/fixtures"
answer: "Ignore each package's test/fixtures"
decides: goals/modeling-ports
---

# Ported conformance fixtures skip the formatter

## Question

The format check (oxfmt, which reads `.toml`, `.yaml` and `.json`) refuses toml's 897 toml-test fixtures, copied
byte for byte from upstream, many of them invalid on purpose so that oxfmt cannot parse them. yaml's 9,220
yaml-test-suite fixtures (`.yaml`, `.json`, `.event`) would hit the same refusal. How do the ported conformance
fixtures meet the format check?

## Answer

"Ignore each package's test/fixtures". `.oxfmtrc.json` gains one `ignorePatterns` entry for each ported package's
own `test/fixtures/**` (`packages/foundation/modeling/<name>/test/fixtures/**`), never a broader glob, beside the
`csv-expected` and `xlsx-expected` entries that already keep expected outputs byte for byte. A later ported package
with upstream fixtures gets its own entry the same way.

Third-party conformance data stays byte for byte, so the tests read what upstream ships, but for one path: toml-test's
`valid/spec-1.1.0/common-17` respells a Windows home-folder path for the private-paths law
([its decision](2026-12-09-toml-fixture-path-respelled.md)).

Benjamin delegated the decisions of 2026-12-09 to the orchestrator.

- Rejected: "Reformat the fixtures", impossible for the invalid ones, and it changes the suites the tests read.
- Rejected: "Move the fixtures out of the formatted tree", which puts a package's test data away from its tests.
- Lands with: [goals/modeling-ports](../../../goals/modeling-ports/SPEC.md).
- Reverse: take the entries out of `ignorePatterns` and move the fixtures where the formatter does not read.
