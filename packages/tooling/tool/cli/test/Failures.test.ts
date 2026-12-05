/**
 * The failure laws (goals/failures-said): each refuses a broken case, passes the form it asks for, and reads no test.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"

import type { RepoError } from "../src/Cli.errors.ts"
import { render } from "../src/Report.schema.ts"
import {
  causeString,
  causeStringSentence,
  causeStringSpec,
  die,
  dieSentence,
  dieSpec,
  reporting,
  reportingSentence,
  reportingSpec,
  runs,
  runsSentence,
  runsSpec,
  squash,
  squashSentence,
  squashSpec,
  swallow,
  swallowSentence,
  swallowSpec
} from "../src/commands/Laws/Failures.check.ts"
import { foundIn } from "../src/commands/Laws/internal/budget.ts"
import {
  causeStrings,
  globalRuns,
  handWrittenAttributes,
  isBrowserCode,
  levelFor,
  openScopes,
  replacedLoggers,
  squashes,
  strayMetrics,
  stringDies,
  swallows,
  undeclaredRefusals
} from "../src/commands/Laws/internal/failuresCode.ts"
import { readListed } from "../src/commands/Laws/internal/listed.ts"
import { inTree, onMain, printed } from "./support/tree.ts"

const header = "/**\n * What the module is for.\n *\n * @packageDocumentation\n */\n"

it("reports the same source lines when the file is supplied before the syntax tree", () => {
  const source = "Cause.squash(first)\nCause.squash(second)"
  const file = "packages/x/src/read.ts"
  const byFile = foundIn(readListed({ file, source }, (program, read) => squashes(read)(program)))
  expect(byFile).toEqual([1, 2])
  expect(byFile).toEqual(foundIn(readListed({ file, source }, squashes)))
})

const squashed: {
  (source: string): (file: string) => ReadonlyArray<number>
  (file: string, source: string): ReadonlyArray<number>
} = dual(2, (file: string, source: string): ReadonlyArray<number> => foundIn(readListed({ file, source }, squashes)))

const stringed: {
  (source: string): (file: string) => ReadonlyArray<number>
  (file: string, source: string): ReadonlyArray<number>
} = dual(2, (file: string, source: string): ReadonlyArray<number> =>
  foundIn(readListed({ file, source }, causeStrings))
)

describe("laws squash", () => {
  it("refuses Cause.squash called and passed to a pipe", () => {
    const source = `${header}import * as Cause from "effect/Cause"
declare const cause: Cause.Cause<string>
export const a = Cause.squash(cause)
export const b = cause.pipe(Cause.squash)
`
    expect(squashed("packages/x/src/a.ts", source)).toEqual([8, 9])
  })

  it("passes the other readers of a cause, a squash of another module, and a test", () => {
    const source = `${header}import * as Cause from "effect/Cause"
declare const cause: Cause.Cause<string>
declare const Other: { readonly squash: (u: unknown) => unknown }
export const a = Cause.findErrorOption(cause)
export const b = Cause.pretty(cause)
export const c = Other.squash(cause)
`
    expect(squashed("packages/x/src/a.ts", source)).toEqual([])
    const inTest = `import * as Cause from "effect/Cause"\nexport const a = Cause.squash(Cause.fail(1))\n`
    expect(squashed("packages/x/test/a.test.ts", inTest)).toEqual([])
  })
})

describe("laws cause-string", () => {
  it("refuses String(cause), String(x.cause) and a cause in a template", () => {
    const source = `${header}declare const cause: unknown
declare const failure: { readonly cause: unknown }
export const a = String(cause)
export const b = String(failure.cause)
export const c = \`could not be read: \${cause}\`
`
    expect(stringed("packages/x/src/a.ts", source)).toEqual([8, 9, 10])
  })

  it("passes Formatter.format, String of another name, and a test", () => {
    const source = `${header}import * as Formatter from "effect/Formatter"
declare const cause: unknown
declare const count: number
export const a = Formatter.format(cause)
export const b = String(count)
export const c = \`\${count} rows\`
`
    expect(stringed("packages/x/src/a.ts", source)).toEqual([])
    expect(stringed("packages/x/test/a.test.ts", "export const a = (cause: unknown) => String(cause)\n")).toEqual([])
  })
})

const swallowed = (listed: { readonly file: string; readonly source: string }) => foundIn(readListed(listed, swallows))

describe("laws swallow", () => {
  it("refuses a bare Effect.ignore and ignoreCause, called or piped, and a .catch that does nothing", () => {
    const source = `${header}import * as Effect from "effect/Effect"
declare const task: Effect.Effect<void, string>
declare const sent: Promise<void>
export const a = task.pipe(Effect.ignore)
export const b = Effect.ignore(task)
export const c = task.pipe(Effect.ignoreCause)
export const d = task.pipe(Effect.ignore({ message: "no level" }))
export const e = sent.catch(() => {})
export const f = sent.catch(() => undefined)
`
    expect(swallowed({ file: "packages/x/src/a.ts", source: source })).toEqual([9, 10, 11, 12, 13, 14])
  })

  it("passes a swallow that names its level, a .catch that does something, Effect.catch, and a test", () => {
    const source = `${header}import * as Effect from "effect/Effect"
declare const task: Effect.Effect<void, string>
declare const sent: Promise<void>
declare const note: (cause: unknown) => void
export const a = task.pipe(Effect.ignore({ log: "Warn", message: "dropped" }))
export const b = Effect.ignore(task, { log: "Debug" })
export const c = task.pipe(Effect.ignoreCause({ log: "Debug" }))
export const d = sent.catch((cause: unknown) => {
  note(cause)
})
export const e = task.pipe(Effect.catch(() => Effect.void))
`
    expect(swallowed({ file: "packages/x/src/a.ts", source: source })).toEqual([])
    const inTest = `import * as Effect from "effect/Effect"\nexport const a = Effect.fail(1).pipe(Effect.ignore)\n`
    expect(swallowed({ file: "packages/x/test/a.test.ts", source: inTest })).toEqual([])
  })
})

/** The lines the reporting law refuses in one file. */
const refused = (input: { readonly file: string; readonly source: string }) =>
  foundIn(readListed(input, undeclaredRefusals))

describe("laws reporting", () => {
  it("refuses a 4xx class that declares nothing, and one that declares the wrong level", () => {
    const source = `${header}import * as S from "effect/Schema"
export class Gone extends S.TaggedError<Gone>()("Gone", {}, { httpApiStatus: 404 }) {}
export class Busy extends S.TaggedError<Busy>()("Busy", {}, { httpApiStatus: 409 }) {
  override get [ErrorReporter.severity](): LogLevel.Severity {
    return "Info"
  }
}
`
    expect(refused({ file: "packages/x/src/a.ts", source })).toEqual([7, 8])
  })

  it("passes a getter and a field at the level the status asks for, a 5xx, a class with no status, and a test", () => {
    const source = `${header}import * as S from "effect/Schema"
export class Gone extends S.TaggedError<Gone>()("Gone", {}, { httpApiStatus: 404 }) {
  override get [ErrorReporter.severity](): LogLevel.Severity {
    return "Info"
  }
}
export class Busy extends Domain.Rejection("Busy", {}, { description: "busy", httpApiStatus: 429 }) {
  override readonly [ErrorReporter.severity]?: LogLevel.Severity = "Warn"
}
export class Down extends S.TaggedError<Down>()("Down", {}, { httpApiStatus: 503 }) {}
export class Plain extends S.TaggedError<Plain>()("Plain", {}) {}
`
    expect(refused({ file: "packages/x/src/a.ts", source })).toEqual([])
    const inTest = `export class Gone extends S.TaggedError<Gone>()("Gone", {}, { httpApiStatus: 404 }) {}\n`
    expect(refused({ file: "packages/x/test/a.test.ts", source: inTest })).toEqual([])
  })

  it("asks Warn of a 409 and a 429 and Info of every other 4xx", () => {
    expect(A.map([400, 401, 403, 404, 409, 429], levelFor)).toEqual(["Info", "Info", "Info", "Info", "Warn", "Warn"])
  })
})

/** The lines the die law refuses in one file. */
const died = (input: { readonly file: string; readonly source: string }) => foundIn(readListed(input, stringDies))

describe("laws die", () => {
  it("refuses Effect.die given a string or a template, in a test too", () => {
    const source = `${header}import * as Effect from "effect/Effect"
declare const binding: string
export const a = Effect.die('no row')
export const b = Effect.die(\`no database bound as \${binding}\`)
`
    expect(died({ file: "packages/x/src/a.ts", source })).toEqual([8, 9])
    expect(
      died({ file: "packages/x/test/a.test.ts", source: `export const a = Effect.die('the test called it')\n` })
    ).toEqual([1])
  })

  it("passes a tagged error, a value by name and the die of another module", () => {
    const source = `${header}import * as Effect from "effect/Effect"
declare const Invariant: { readonly make: (input: { readonly message: string }) => unknown }
declare const Other: { readonly die: (u: unknown) => unknown }
declare const defect: unknown
export const a = Effect.die(Invariant.make({ message: "no row" }))
export const b = Effect.die(defect)
export const c = Other.die("not Effect's")
`
    expect(died({ file: "packages/x/src/a.ts", source })).toEqual([])
  })
})

/** The lines the runs law refuses in one file. */
const ran = (input: { readonly file: string; readonly source: string }) => foundIn(readListed(input, globalRuns))

describe("laws runs", () => {
  const source = `${header}import * as Effect from "effect/Effect"
export const a = Effect.runFork(Effect.void)
export const b = Effect.runSync(Effect.succeed(1))
export const c = Effect.runPromise(Effect.void)
`

  it("refuses an Effect.run* on the default runtime in browser code", () => {
    expect(ran({ file: "packages/client/src/a.ts", source })).toEqual([7, 8, 9])
    expect(ran({ file: "apps/inventory/src/web/lib/a.ts", source })).toEqual([7, 8, 9])
    expect(ran({ file: "packages/catalog/web/src/a.ts", source })).toEqual([7, 8, 9])
    expect(ran({ file: "packages/review/src/a.ts", source })).toEqual([7, 8, 9])
    expect(ran({ file: "packages/foundation/ui-system/ui/src/a.ts", source })).toEqual([7, 8, 9])
    expect(ran({ file: "packages/foundation/browser/browser/src/a.ts", source })).toEqual([7, 8, 9])
  })

  it("passes the server, the tooling, a test, a runtime's own run and a run on named services", () => {
    expect(ran({ file: "apps/inventory/src/server/a.ts", source })).toEqual([])
    expect(ran({ file: "packages/catalog/host/src/a.ts", source })).toEqual([])
    expect(ran({ file: "packages/tooling/tool/cli/src/a.ts", source })).toEqual([])
    expect(ran({ file: "packages/client/test/a.test.ts", source })).toEqual([])
    const onARuntime = `${header}import * as Effect from "effect/Effect"
declare const pageRuntime: () => { readonly runFork: (effect: unknown) => unknown }
declare const services: never
export const a = pageRuntime().runFork(Effect.void)
export const b = Effect.runForkWith(services)(Effect.void)
export const c = Effect.runPromiseWith(services)(Effect.void)
`
    expect(ran({ file: "packages/client/src/a.ts", source: onARuntime })).toEqual([])
  })

  it("knows browser code by its folder", () => {
    expect(isBrowserCode("apps/inventory/src/web/web.main.tsx")).toBe(true)
    expect(isBrowserCode("packages/access/web/src/Session.atoms.ts")).toBe(true)
    expect(isBrowserCode("packages/access/host/src/Session.adapter.ts")).toBe(false)
    expect(isBrowserCode("packages/kernel/src/Ids.id.ts")).toBe(false)
    expect(isBrowserCode("packages/foundation/browser/browser/src/PageRuntime.runtime.ts")).toBe(true)
    expect(isBrowserCode("packages/foundation/browser/browser/test/PerKey.test.ts")).toBe(false)
  })
})

describe("the failure laws over a repository", () => {
  it.effect(
    "with no ledger, refuses every place and names the line with what to write",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const said = yield* inTree(
        {
          "packages/x/src/a.ts": `${header}import * as Cause from "effect/Cause"\nexport const a = Cause.squash(Cause.fail(1))\n`,
          "packages/x/src/d.ts": `${header}import * as Effect from "effect/Effect"\nexport const d = Effect.fail(1).pipe(Effect.ignore)\n`,
          "packages/x/src/b.ts": `${header}export const b = (cause: unknown) => String(cause)\n`,
          "packages/x/src/e.ts": `${header}import * as S from "effect/Schema"\nexport class Gone extends S.TaggedError<Gone>()("Gone", {}, { httpApiStatus: 404 }) {}\n`,
          "packages/x/test/f.test.ts": `import * as Effect from "effect/Effect"\nexport const f = Effect.die('the test called it')\n`,
          "packages/client/src/g.ts": `${header}import * as Effect from "effect/Effect"\nexport const g = Effect.runFork(Effect.void)\n`,
          "packages/x/test/c.test.ts": `import * as Cause from "effect/Cause"\nexport const c = (cause: Cause.Cause<1>) => String(Cause.squash(cause))\n`
        },
        Effect.gen(function* () {
          yield* onMain()
          const squashedHere = yield* squash([])
          const stringedHere = yield* causeString([])
          const swallowedHere = yield* swallow([])
          const reportedHere = yield* reporting([])
          const diedHere = yield* die([])
          const ranHere = yield* runs([])
          return {
            reporting: printed(render(reportingSentence)(reportedHere)),
            die: printed(render(dieSentence)(diedHere)),
            runs: printed(render(runsSentence)(ranHere)),
            swallow: printed(render(swallowSentence)(swallowedHere)),
            squash: printed(render(squashSentence)(squashedHere)),
            string: printed(render(causeStringSentence)(stringedHere))
          }
        })
      )
      expect(said.squash).toContain(`err: packages/x/src/a.ts:7  ${squashSpec.instead}`)
      expect(said.string).toContain(`err: packages/x/src/b.ts:6  ${causeStringSpec.instead}`)
      expect(said.swallow).toContain(`err: packages/x/src/d.ts:7  ${swallowSpec.instead}`)
      expect(said.reporting).toContain(`err: packages/x/src/e.ts:7  ${reportingSpec.instead}`)
      expect(said.die).toContain(`err: packages/x/test/f.test.ts:2  ${dieSpec.instead}`)
      expect(said.runs).toContain(`err: packages/client/src/g.ts:7  ${runsSpec.instead}`)
      expect(A.join([...said.squash, ...said.string], "\n")).not.toContain("c.test.ts")
    })
  )
})

/** The lines the loggers law refuses in one file. */
const replaced = (input: { readonly file: string; readonly source: string }) =>
  foundIn(readListed(input, replacedLoggers))

describe("laws loggers", () => {
  const source = `${header}import * as Logger from "effect/Logger"
export const a = Logger.layer([Logger.consoleJson])
export const b = Logger.layer([Logger.consoleJson], { mergeWithExisting: false })
export const c = Logger.layer([Logger.consoleJson, Logger.tracerLogger])
export const d = Logger.layer([Logger.consoleJson], { mergeWithExisting: true })
`

  it("refuses a Logger.layer on the server that drops the tracer's logger", () => {
    expect(replaced({ file: "apps/inventory/src/server/a.ts", source })).toEqual([7, 8])
    expect(replaced({ file: "apps/model/src/a.ts", source })).toEqual([7, 8])
    expect(replaced({ file: "packages/foundation/primitive/observability/src/a.ts", source })).toEqual([7, 8])
  })

  it("passes the browser, which plugs its exporters in later, and a test", () => {
    expect(replaced({ file: "apps/inventory/src/web/lib/a.ts", source })).toEqual([])
    expect(replaced({ file: "packages/client/src/a.ts", source })).toEqual([])
    expect(replaced({ file: "apps/inventory/test/server/a.test.ts", source })).toEqual([])
  })
})

/** The lines the span-keys law refuses in one file. */
const byHand = (input: { readonly file: string; readonly source: string }) =>
  foundIn(readListed(input, handWrittenAttributes))

describe("laws span-keys", () => {
  const source = `${header}import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Span from "@beep/observability/Span"
export const a = Effect.annotateCurrentSpan("import.id", "x")
export const b = Effect.void.pipe(Effect.annotateSpans({ "actor.id": "x" }))
export const c = Effect.void.pipe(Effect.withSpan("A.b", { attributes: { anything: 1 } }))
export const d = Effect.fn("A.b", { attributes: { anything: 1 } })(function* () {})
export const e = Layer.span("A.b", { attributes: { anything: 1 } })
export const f = Effect.void.pipe(Span.before({ "import.id": "x" }), Effect.withSpan("A.b", { kind: "client" }))
export const g = Effect.void.pipe(Effect.annotateLogs({ anything: 1 }))
`

  it("refuses an attribute written by Effect's own annotators or in a span's options", () => {
    expect(byHand({ file: "packages/catalog/host/src/a.ts", source })).toEqual([9, 10, 11, 12, 13])
    expect(byHand({ file: "apps/inventory/src/web/lib/a.ts", source })).toEqual([9, 10, 11, 12, 13])
  })

  it("passes the helpers' own package, where those calls live, and a test", () => {
    expect(byHand({ file: "packages/foundation/primitive/observability/src/Span.rules.ts", source })).toEqual([])
    expect(byHand({ file: "packages/catalog/host/test/a.test.ts", source })).toEqual([])
  })
})

/** The lines the metrics law refuses in one file. */
const stray = (input: { readonly file: string; readonly source: string }) => foundIn(readListed(input, strayMetrics))

describe("laws metrics", () => {
  const source = `${header}import * as Metric from "effect/Metric"
import * as Meter from "@beep/observability/Meter"
export const a = Metric.counter("a", { incremental: true })
export const b = Metric.histogram("b", { boundaries: [1, 2] })
export const c = Metric.update(Metric.withAttributes(a, { "organization.id": "org_1" }), 1)
export const d = Meter.put(a, { "app.outcome": "Ok" }, 1)
export const e = Metric.value(a)
`

  it("refuses an instrument made outside a .metrics.ts file, and a label written past the helpers", () => {
    expect(stray({ file: "packages/catalog/host/src/a.ts", source })).toEqual([8, 9, 10])
    expect(stray({ file: "apps/inventory/src/web/lib/a.ts", source })).toEqual([8, 9, 10])
  })

  it("passes the makers in a .metrics.ts file, the label in the helpers' own module, and a test", () => {
    expect(stray({ file: "packages/catalog/host/src/Upload.metrics.ts", source })).toEqual([10])
    expect(stray({ file: "packages/foundation/primitive/observability/src/Meter.rules.ts", source })).toEqual([8, 9])
    expect(stray({ file: "packages/catalog/host/test/a.test.ts", source })).toEqual([])
  })
})

/** The lines the scopes law refuses in one file. */
const open = (input: { readonly file: string; readonly source: string }) => foundIn(readListed(input, openScopes))

describe("laws scopes", () => {
  const unguarded = `${header}import * as Effect from "effect/Effect"
import * as Scope from "effect/Scope"
export const a = Effect.gen(function* () {
  const scope = yield* Scope.make()
  yield* Scope.close(scope, Exit.void)
})
`
  const guarded = `${header}import * as Effect from "effect/Effect"
import * as Scope from "effect/Scope"
export const a = Effect.flatMap(Scope.make(), (scope) =>
  build(scope).pipe(Effect.onError((cause) => Scope.close(scope, Exit.failCause(cause))))
)
`
  const another = `${header}import { Scope } from "./Scope.id.ts"
export const a = Scope.make({ org: "org_1", id: "imp_1" })
`

  it("refuses a scope opened by hand in a file with no guard that closes it", () => {
    expect(open({ file: "apps/inventory/src/server/a.ts", source: unguarded })).toEqual([9])
  })

  it("passes a scope its file closes on failure, a Scope that is not Effect's, and a test", () => {
    expect(open({ file: "apps/inventory/src/server/a.ts", source: guarded })).toEqual([])
    expect(open({ file: "packages/catalog/host/src/a.ts", source: another })).toEqual([])
    expect(open({ file: "apps/inventory/test/a.test.ts", source: unguarded })).toEqual([])
  })
})
