---
type: Decision
title: "Dual, widened again: a class's static function of two values or more is dual"
date: 2026-11-30
state: answered
reversal: "Drop the static-member reader (staticsNotDual) from dual:check in packages/tooling/tool/cli/src/commands/Laws/, and restore SH-3's wording to functions at module scope."
governs:
  - packages/tooling/tool/cli/src/commands/Laws/internal/shapesCode.ts
  - packages/tooling/tool/cli/src/commands/Laws/ShapeRules.check.ts
---

Question: `Csv.parseResult(text, options)` in `packages/foundation/modeling/csv/src/Csv.ts` is a static method of two
values, not dual, and `bun run check` passed it after goals/dual-everywhere closed. Should the dual law read a class's
static members?

Why it slipped: "dual, widened" (2026-11-29) reads a function given a name at module scope: a `function` declaration
or a `const`. A class's static method (`static f(a, b) {}`) and a static field holding a function
(`static readonly f = (a, b) => …`) are members of a class, not declarations at module scope, so neither reader saw
them. The law, once widened, found 44 on 2026-11-30: 18 in the `Csv` and `Xlsx` facades, 26 on schema, service and test-layer
classes (`Member.allows`, `XlsxSerial.fromSerial`, `OpenRouterTest.scripted`).

Answer (Benjamin, 2026-11-30, who found the case; for the rollout, one pull request with no ledger, I chose; the agent
recommended the same):
a static member of a class declared at module scope that is a function of two values or more is `dual`, its subject
first, written as a typed field:

```ts
static readonly parseResult: {
  (text: string, options: CsvReadOptions): Result.Result<CsvRead, CsvParseError>
  (options: CsvReadOptions): (text: string) => Result.Result<CsvRead, CsvParseError>
} = dual(2, (text: string, options: CsvReadOptions): Result.Result<CsvRead, CsvParseError> =>
  readText(text, options, WHOLE, noProgress)
)
```

What stays as it was: an instance method acts on `this`, which sets its subject, and is not read; a static field with
a type of its own that is not written `dual(…)` is typed by that type and not read, as a `const` is; a React hook's
name is left out; a TypeScript `this` parameter is not a value; an optional or rest value becomes one options value.
