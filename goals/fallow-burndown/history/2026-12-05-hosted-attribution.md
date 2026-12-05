---
type: History
title: Reading the hosted Fallow verdict
description: Two historical merge checkouts show which introduced findings failed the native complexity gate and which stayed advisory.
---

# Reading the hosted Fallow verdict

The [local boundary checks](2026-12-04-first-cleanup.md) exercised CLI versions 3.51.0 and 3.53.0.
The [docs audit](https://github.com/beep-effect/inventory-import/actions/runs/47491125880/job/145583853626)
ran CLI 3.53.0 from the workspace catalog through Action v3.51.0. Its sticky comment showed 78 warnings on
changed lines. Its failure message counted 30 introduced findings across all severities.

The hosted replay compared merge checkout `9d5a0f6` against its event base `6c7d088` and its first parent
`fd61af6`. Both comparisons found the same two blockers. In the docs CLI, `planLedger` measured 10 cyclomatic
and 10 cognitive, and `capture` measured 10 and 8. Both exceeded the cyclomatic cap of 7. The other introductions
were one warning in a test, 18 clone groups and nine diff-risk warnings. Fallow attributed the XLSX function
`styleFormat` to the base. [Docs replay artifact](https://github.com/beep-effect/inventory-import/actions/runs/47492002277/artifacts/15920797909)

On the pure-accumulation head `fd9215bf`, both comparisons found 53 blocking functions. Five introduced functions
had warning severity and three new clone groups were advisory. [Pure-accumulation replay artifact](https://github.com/beep-effect/inventory-import/actions/runs/47492002277/artifacts/15921765105)

Open the audit run's `fallow-audit` artifact to inspect the verdict on that specific checkout. For the
[recorded new-only complexity policy](../../../explorations/fallow/decisions/2026-12-04-fallow-new-complexity-gate.md),
this query lists the functions that blocked the native verdict. Run `bun run beep ci fallow-tests fallow-results.json` on the same report for the [additional test-function gate](../../../explorations/fallow/decisions/2026-12-05-fallow-test-functions.md). Check the report's dead-code and diff-risk sections
separately when those categories introduce errors.

```sh
jq -r '.complexity.findings[] | select(.introduced and .effective_severity == "error")
  | [.path, .line, .name, .cyclomatic, .cognitive] | @tsv' fallow-results.json
```
