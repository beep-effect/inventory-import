# Mutants of the usage contract

What the contract's tests are worth, measured by breaking its rules on purpose. The runner, the classes (`rule`,
`proof`, `story`, `neither`, `timeout`, `error`), how a run compares with what each mutant keeps, and how to add one
are the review's: `packages/catalog/domain/mutants/README.md`. This page says only what is here.

No proof reads a contract, so no mutant names one: each runs the two test files `mutants.json` names in `stories`
alone (`test/AllowanceAnswer.test.ts`, `test/ModelCall.test.ts`), each is kept as `expect: "Story"`, and only a test
can hold it.

`mutants.json` holds 11 mutants:

| Target | File | What is changed |
| --- | --- | --- |
| `dailyModelCalls` (1) | `src/Allowance/ModelCall.payload.ts` | the day's 40 calls made 41 |
| `ModelCallPurpose` (3) | `src/Allowance/values/ModelCallPurpose.value.ts` | each of the three purposes (`view`, `check`, `suggest`) dropped from the set |
| `ModelAllowance` (4) | `src/Allowance/ModelAllowance.port.ts` | the used-up sentence's "midnight UTC" made "midnight"; the uncounted sentence's "Try again in a moment." dropped; the used-up refusal's 429 and the uncounted refusal's 503 each made 500 |
| `AllowanceAnswer` (3) | `src/Allowance/values/AllowanceAnswer.value.ts` | the used-up answer's `reason` dropped; `uncounted` made a used-up answer; the uncounted case dropped from the union |

What is not mutated: the refusals' log severity (an operator reads it, not the person or a client), the schemas'
descriptions, and the sentence's own bounds, which are the kernel's (`Sentence`).

How the expectations were recorded, on 2026-12-03, two at a time. The first run of the 11 exited 1: six held by a
test, five by `neither`, none out of time, no error. The five, and what killed each:

- `uncounted-sentence`: no test read the sentence a person gets when the calls could not be counted. Killed by
  "keeps the exact sentence for calls that could not be counted, which tells the person to try again", beside the
  used-up sentence's test.
- `usedup-status`, `uncounted-status`: no test read the statuses. A client tells a used day (429, wait for midnight
  UTC) from a pause in counting (503, try again) by them. Killed by "answers a used-up allowance 429 and calls that
  could not be counted 503", which reads each refusal's `httpApiStatus` as `SharedSchemas.test.ts` of the catalog
  contract does.
- `uncounted-answer`, `uncounted-kind`: no test decoded or encoded an uncounted answer. Killed by "decodes and encodes
  calls that could not be counted, with their reason".

The run after that exited 0, every one held by a test (4 s of wall time), and its results became `trialStories`.
`usedup-reason` is held by four tests: with the field gone, the reason is never read, so the missing, blank and
over-long reasons all decode.

```sh
bun run beep mutants packages/usage/contract --sample     # the four of the sample, about 2 s
bun run beep mutants packages/usage/contract --all --jobs 2
```

From this folder the same is `beep-cli mutants . --sample` (the `mutants:sample` script) and `beep-cli mutants . --all`
(`mutants`). The sample is in `bun run beep check proofs` (`check proofs` runs every package's `mutants:sample` through turbo),
and all of them are in `bun run beep check proofs --nightly`. The nightly workflow (`.github/workflows/proofs-nightly.yml`) runs the
mutants of the two domain packages only: these have no job there yet.
