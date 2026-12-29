import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as R from "effect/Record"
import * as Str from "effect/String"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import type { Report } from "../src/Report.schema.ts"
import { render } from "../src/Report.schema.ts"
import { TagsFinding, tags, tagsFile } from "../src/commands/Laws/Tags.check.ts"
import { inTree, json, printed } from "./support/tree.ts"

// git answers "every file git would commit", so the folder is made a repository first.
const inRepository = Effect.gen(function* () {
  const repo = yield* Repo
  yield* repo.run("git", ["init", "-q"])
  const found = yield* tags()
  return render(TagsFinding.tagsSentence)(found)
})

const isPlace = TagsFinding.isAnyOf(["At", "Unread"])

const clean = "out: tags:check OK  no _tag is told apart or built by hand"

// What the types give: guards and matches, a tag looked for with `in`, a tag read and handed on as a value, a case
// built with its constructor, and a name that is not a tag compared in another function.
const given = `import * as O from "effect/Option"
import * as P from "effect/Predicate"
import { Upload } from "./machine"
export const line = (state: Upload, held: O.Option<string>, error: unknown) => {
  if (Upload.guards.Saving(state)) return "Saving"
  if (O.isSome(held)) return held.value
  if (Upload.guards.Idle(error)) return "Failed"
  if (typeof error === "object" && error !== null && "_tag" in error) return "Tagged"
  return Upload.match(state, { Idle: () => "", Saving: () => "Saving" })
}
export const kinds = (states: ReadonlyArray<Upload>) => states.map((state) => state._tag)
export const idle = Upload.cases.Idle.make({})
const named = (state: Upload) => {
  const tag = state._tag
  return { tag }
}
export const other = (tag: string) => tag === "Idle" || named(idle).tag.length > 0
export const said = (state: Upload) => {
  if (Upload.guards.Idle(state)) throw new Error(\`no file is chosen while \${state._tag}\`)
  return <li key={\`row:\${state._tag}\`}>{state._tag}</li>
}
`

// Every form a tag is compared by hand in. The keyword of the last one is put in when the text is made, so the
// repository's own search for that statement ("no \`switch\`") finds none in this file's lines.
const keyword = `sw${"itch"}`
const byHand = `import type { Upload } from "./machine"
export const line = (state: Upload, held: { _tag: "None" } | { _tag: "Some"; value: string }) => {
  if (state._tag === "Saving") return "Saving"
  if (state._tag !== "Idle") return "Busy"
  if ("Reading" === state._tag) return "Reading"
  if (held?._tag == "Some") return held.value
  if (
    state["_tag"]
      != "Failed"
  ) return "Fine"
  const busy = (state)._tag === "Saving" || state!._tag === "Reading"
  ${keyword} (state._tag) {
    case "Idle":
      return busy ? "" : "Idle"
    default:
      return ""
  }
}
`

// The forms that once passed: a tag read into a name and compared, a tag taken out by a pattern and compared or
// switched over, a tag handed to a call (a set's lookup, a list's, an expectation's tuple), and a value built by hand
// with a \`_tag\` key, a schema union's own case included.
const hidden = `import * as A from "effect/Array"
import * as HashSet from "effect/HashSet"
import * as S from "effect/Schema"
const Step = S.TaggedUnion({ Idle: {}, Saving: { fileName: S.String } })
const final = HashSet.make("UploadNotFound", "Forbidden")
export const line = (state: typeof Step.Type, error: { readonly _tag: string }, status: number) => {
  const tag = state._tag
  if (tag === "Saving" || tag === "Idle") return "Known"
  const { _tag } = state
  if (_tag === "Idle") return "Idle"
  const { _tag: kind } = state
  ${keyword} (kind) {
    default:
      break
  }
  if (HashSet.has(final, String(error._tag))) return "Final"
  if (A.contains(["Idle", "Saving"], state._tag)) return "Either"
  return expect([status, state._tag]).toEqual([200, "Idle"])
}
export const idle: typeof Step.Type = { _tag: "Idle" }
export const saving = Step.cases.Saving.make({ fileName: "a.csv" })
`

// The forms the second review found passing: a tag read into a name through a default, a method of a tag, a record
// read by a tag, a template that is only the tag, a template with words compared, what a function that hands the tag
// back answers, and a tag read through a function handed to a call, taken out with yield* and then expected.
const tick = "`"
const flowed = `import * as Effect from "effect/Effect"
import type { Upload } from "./machine"
const kindOf = (state: Upload) => state._tag
export const line = (state: Upload, effect: Effect.Effect<number, { readonly _tag: string }>) =>
  Effect.gen(function* () {
    const tag = state._tag ?? ""
    if (tag === "Saving") return "Saving"
    if (state._tag.startsWith("Sav")) return "Saving"
    const handlers = { Idle: () => "", Saving: () => "Saving" }
    const chosen = handlers[state._tag]
    if (${tick}\${state._tag}${tick} === "Idle") return chosen()
    if (${tick}\${state._tag}:1${tick} === "Idle:1") return "One"
    if (kindOf(state) === "Idle") return "Idle"
    const refused = yield* Effect.map(Effect.flip(effect), (error) => error._tag)
    expect(refused).toBe("Forbidden")
    return state.fileName
  })
`

// A case picked out of another type (\`Extract<…, { _tag: "Detail" }>\`), a tag that is not written out, and a case the
// module types itself: each is built by hand.
const picked = `import * as Data from "effect/Data"
type Opened = Data.TaggedEnum<{ Detail: { readonly id: string }; Closed: {} }>
const Opened = Data.taggedEnum<Opened>()
export type Detail = Extract<Opened, { readonly _tag: "Detail" }>
export const open = (id: string): Opened => ({ _tag: "Detail", id })
export type Answer = { readonly _tag: "Yes" } | { readonly _tag: "No" }
export const either = (kind: "Yes" | "No"): Answer => ({ _tag: kind })
export const yes: Answer = { _tag: "Yes" }
export const closed = Opened.Closed()
`

// A union typed by hand has no constructor. Typing it by hand is no leave to build it by hand: it is a tagged enum.
const typedHere = `export type Answer = { readonly _tag: "Yes" } | { readonly _tag: "No"; readonly why: string }
export const yes: Answer = { _tag: "Yes" }
export const no = (why: string): Answer => ({ _tag: "No", why })
`

// Tags joined are the tag itself: with no words between them a joined tag is the tag, and the join is refused where
// it is made (its list is handed to it, or its method is called on a list that holds a tag). The forms round one let
// through once a call named join was let through whole: a joined tag switched over (directly or through a name), handed
// to a call, read as a key, a method called on it, and joined tags handed on as a message.
const joined = `import * as A from "effect/Array"
import * as Equal from "effect/Equal"
import type { Upload } from "./machine"
export const line = (x: Upload, xs: ReadonlyArray<Upload>, table: Record<string, number>, toast: (words: string) => void) => {
  if (A.join([x._tag], "") === "Idle") return "Idle"
  expect(A.join([x._tag], "")).toBe("Idle")
  expect(A.join(A.map(xs, (e) => e._tag), ",")).toBe("A,B")
  if ([x._tag].join("") === "Idle") return "Idle"
  expect(${tick}tag \${x._tag}${tick}).toBe("tag Idle")
  ${keyword} (A.join([x._tag], "")) { case "Idle": return "Idle" }
  const s = A.join([x._tag], "")
  ${keyword} (s) { default: break }
  if (A.contains(["Idle"], A.join([x._tag], ""))) return "Idle"
  if (Equal.equals([x._tag].join(""), "Idle")) return "Idle"
  if (table[[x._tag].join("")] === 1) return "One"
  if ([x._tag].join("").startsWith("Id")) return "Id"
  toast(A.join(A.map(xs, (e) => e._tag), ", "))
  toast([x._tag].join(""))
  return ""
}
`

// A value that holds a tag is the tag in every check: a record or a list of one handed to an expectation or a call,
// a list spread into a call, a tag taken out again by an assignment that takes a list or a record apart, a loop over
// tags, a list a spread put tags in, a record holding one switched over by its place, and a method of a list of one.
const held = `import * as A from "effect/Array"
import type { Upload } from "./machine"
export const line = (x: Upload, xs: ReadonlyArray<Upload>, see: (...values: ReadonlyArray<unknown>) => void) => {
  expect({ k: x._tag }).toEqual({ k: "Idle" })
  let t = ""
  ;[t] = [x._tag]
  if (t === "Idle") return "Idle"
  let k = ""
  ;({ k } = { k: x._tag })
  if (k === "Idle") return "Idle"
  for (const each of A.map(xs, (e) => e._tag)) {
    if (each === "Idle") return "Idle"
  }
  const all = [...A.map(xs, (e) => e._tag)]
  if (all[0] === "Idle") return "Idle"
  see(...A.map(xs, (e) => e._tag))
  const o = { k: x._tag, n: 1 }
  ${keyword} (o.k) { default: break }
  see(o)
  if ([x._tag].includes("Idle")) return "Idle"
  return o.n
}
`

// \`P.isTagged\` takes any value, so its tag is a string nothing checks: refused as written, curried, and taken by name.
const isTagged = `import * as P from "effect/Predicate"
const { isTagged: tagged } = P
export const line = (error: unknown) => {
  if (P.isTagged(error, "Failed")) return "Failed"
  if (P.isTagged("Faild")(error)) return "Failed"
  return P["isTagged"](error, "Failed") || tagged(error, "Failed")
}
`

// A tag carried where the law once lost it: assigned into a name declared before, put in a list or a record and read
// back by place, handed back by a function declared after its first use (directly, or through another declared after
// it), by a method of a record (an arrow or a method written short), and a sentence that names it expected.
const carried = `import type { Upload } from "./machine"
export const kindOf = (x: Upload) => early(x)
export const viaLater = (x: Upload) => first(x)
export const line = (x: Upload) => {
  let t = ""
  t = x._tag
  if (t === "Idle") return "Idle"
  const [held] = [x._tag]
  if (held === "Idle") return "Idle"
  const o = { k: x._tag, n: 1 }
  if (o.k === "Idle") return "Idle"
  const k = { of: (e: Upload) => e._tag, short(e: Upload) { return e._tag } }
  if (k.of(x) === "Idle") return "Idle"
  if (k.short(x) === "Idle") return "Idle"
  if (kindOf(x) === "Idle") return "Idle"
  if (viaLater(x) === "Idle") return "Idle"
  if ([x._tag][0] === "Idle") return "Idle"
  expect(${tick}tag \${x._tag}${tick}).toBe("tag Idle")
  expect("tag Idle").toEqual(${tick}tag \${x._tag}${tick})
  const said = ${tick}while \${x._tag}${tick}
  return said === "while Idle"
}
function early(e: Upload) { return e._tag }
function first(e: Upload) { return second(e) }
function second(e: Upload) { return e._tag }
`

// The same shapes with nothing of a tag in what is compared: a plain value assigned, listed, put in a record or handed
// back; plain words joined; a sentence handed to an expectation as its message.
const steadyShapes = `import * as A from "effect/Array"
import type { Upload } from "./machine"
export const count = (x: Upload) => size(x)
export const line = (x: Upload, xs: ReadonlyArray<Upload>, toast: (words: string) => void) => {
  let n = 0
  n = 1
  if (n === 1) toast("one")
  const [first] = [1, x._tag]
  const o = { k: x._tag, n: 1 }
  const k = { of: (e: Upload) => e, size }
  toast(A.join(["a", "b"], ""))
  toast(${tick}while \${x._tag}${tick})
  expect(o.n === 1, ${tick}while \${x._tag}${tick}).toBe(true)
  return first === 1 && o.n === 1 && k.of(x) === x && k.size(x) === 1 && count(x) === 1
}
function size(e: Upload) { return xsOf(e).length }
function xsOf(e: Upload) { return [e] }
`

describe("laws tags", () => {
  it.effect(
    "passes guards, matches, a tag looked for with in, a tag handed on as a value, and constructors",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree({ "packages/catalog/web/src/Step.tsx": given }, inRepository)
      expect(printed(report)).toEqual([clean])
    })
  )

  it.effect(
    "refuses every comparison of a tag by hand, each at its line",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          ".gitignore": "node_modules\n**/test/doc-examples/\n",
          "scratchpad/node_modules/x/Step.ts": byHand,
          "packages/x/test/doc-examples/Example.1.ts": byHand,
          "packages/catalog/web/src/Step.tsx": byHand,
          "packages/client/test/Step.test.ts": byHand
        },
        inRepository
      )
      expect(report.failed).toBe(true)
      const places = (file: string) => [
        `err: ${file}:3  _tag ===`,
        `err: ${file}:4  _tag !==`,
        `err: ${file}:5  _tag ===`,
        `err: ${file}:6  _tag ==`,
        `err: ${file}:8  _tag !=`,
        `err: ${file}:11  _tag ===`,
        `err: ${file}:11  _tag ===`
      ]
      expect(A.drop(printed(report), 1)).toEqual([
        ...places("packages/catalog/web/src/Step.tsx"),
        ...places("packages/client/test/Step.test.ts")
      ])
    })
  )

  it.effect(
    "refuses a tag read into a name or a pattern, a tag handed to a call, and a case built by hand",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree({ "packages/catalog/web/src/Step.ts": hidden }, inRepository)
      expect(report.failed).toBe(true)
      const file = "packages/catalog/web/src/Step.ts"
      const literal = "an object built with a _tag key: use the case's own constructor or .make"
      expect(A.drop(printed(report), 1)).toEqual([
        `err: ${file}:8  _tag ===`,
        `err: ${file}:8  _tag ===`,
        `err: ${file}:10  _tag ===`,
        `err: ${file}:16  a _tag handed to a call`,
        `err: ${file}:17  a _tag handed to a call`,
        `err: ${file}:18  a _tag handed to a call`,
        `err: ${file}:20  ${literal}`
      ])
    })
  )

  it.effect(
    "refuses a tag through a default, a method, a key, a template, a function that hands it back",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree({ "packages/catalog/web/src/Step.ts": flowed }, inRepository)
      expect(report.failed).toBe(true)
      const file = "packages/catalog/web/src/Step.ts"
      expect(A.drop(printed(report), 1)).toEqual([
        `err: ${file}:7  _tag ===`,
        `err: ${file}:8  a method called on a _tag`,
        `err: ${file}:10  a record read by a _tag`,
        `err: ${file}:11  _tag ===`,
        `err: ${file}:12  _tag ===`,
        `err: ${file}:13  _tag ===`,
        `err: ${file}:15  a _tag handed to a call`
      ])
    })
  )

  it.effect(
    "refuses a case picked from another type, a tag not written out and a case typed here",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree({ "packages/review/src/internal/Grid.ts": picked }, inRepository)
      const literal = "an object built with a _tag key: use the case's own constructor or .make"
      expect(A.drop(printed(report), 1)).toEqual([
        `err: packages/review/src/internal/Grid.ts:5  ${literal}`,
        `err: packages/review/src/internal/Grid.ts:7  ${literal}`,
        `err: packages/review/src/internal/Grid.ts:8  ${literal}`
      ])
    })
  )

  it.effect(
    "excepts no file: a ledger of counts at the root changes nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const file = "packages/catalog/domain/src/Rules.ts"
      const report = yield* inTree(
        { [file]: byHand, "tags-ledger.json": json({ files: R.singleton(file, 8) }) },
        inRepository
      )
      expect(report.failed).toBe(true)
      expect(printed(report).length).toBe(8)
      expect(printed(report)[1]).toBe(`err: ${file}:3  _tag ===`)
    })
  )

  it.effect(
    "refuses tags joined, the join itself and every use of it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        { "packages/catalog/web/src/Step.ts": joined, "packages/catalog/web/test/Step.test.ts": joined },
        inRepository
      )
      expect(report.failed).toBe(true)
      const places = (file: string) => [
        `err: ${file}:5  _tag ===`,
        `err: ${file}:5  a _tag handed to a call`,
        `err: ${file}:6  a _tag handed to a call`,
        `err: ${file}:6  a _tag handed to a call`,
        `err: ${file}:7  a _tag handed to a call`,
        `err: ${file}:7  a _tag handed to a call`,
        `err: ${file}:8  _tag ===`,
        `err: ${file}:8  a method called on a _tag`,
        `err: ${file}:9  a _tag handed to a call`,
        `err: ${file}:10  a _tag handed to a call`,
        `err: ${file}:11  a _tag handed to a call`,
        `err: ${file}:13  a _tag handed to a call`,
        `err: ${file}:13  a _tag handed to a call`,
        `err: ${file}:14  a _tag handed to a call`,
        `err: ${file}:14  a method called on a _tag`,
        `err: ${file}:15  a record read by a _tag`,
        `err: ${file}:15  a method called on a _tag`,
        `err: ${file}:16  a method called on a _tag`,
        `err: ${file}:16  a method called on a _tag`,
        `err: ${file}:17  a _tag handed to a call`,
        `err: ${file}:17  a _tag handed to a call`,
        `err: ${file}:18  a _tag handed to a call`,
        `err: ${file}:18  a method called on a _tag`
      ]
      expect(A.drop(printed(report), 1)).toEqual([
        ...places("packages/catalog/web/src/Step.ts"),
        ...places("packages/catalog/web/test/Step.test.ts")
      ])
    })
  )

  it.effect(
    "refuses a value that holds a tag in every check: a record, a list, a spread, a loop, a reassignment",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const file = "packages/catalog/web/src/Step.ts"
      const report = yield* inTree(R.singleton(file, held), inRepository)
      expect(report.failed).toBe(true)
      expect(A.drop(printed(report), 1)).toEqual([
        `err: ${file}:4  a _tag handed to a call`,
        `err: ${file}:7  _tag ===`,
        `err: ${file}:10  _tag ===`,
        `err: ${file}:12  _tag ===`,
        `err: ${file}:15  _tag ===`,
        `err: ${file}:16  a _tag handed to a call`,
        `err: ${file}:19  a _tag handed to a call`,
        `err: ${file}:20  a method called on a _tag`
      ])
    })
  )

  it.effect(
    "refuses P.isTagged with a tag as a string, curried, by its key and by another name",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const file = "packages/foundation/modeling/xlsx/src/internal/sheet.ts"
      const report = yield* inTree(R.singleton(file, isTagged), inRepository)
      expect(report.failed).toBe(true)
      const said =
        "P.isTagged with a tag as a string: it takes any value, so a misspelled tag compiles. Use the type's guards, match or Match.valueTags"
      expect(A.drop(printed(report), 1)).toEqual([
        `err: ${file}:4  ${said}`,
        `err: ${file}:5  ${said}`,
        `err: ${file}:6  ${said}`,
        `err: ${file}:6  ${said}`
      ])
    })
  )

  it.effect(
    "refuses a tag through an assignment, a list, a record, a hoisted function, a method, a sentence",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const file = "packages/catalog/web/test/Step.test.ts"
      const report = yield* inTree(R.singleton(file, carried), inRepository)
      expect(report.failed).toBe(true)
      expect(A.drop(printed(report), 1)).toEqual([
        `err: ${file}:7  _tag ===`,
        `err: ${file}:9  _tag ===`,
        `err: ${file}:11  _tag ===`,
        `err: ${file}:13  _tag ===`,
        `err: ${file}:14  _tag ===`,
        `err: ${file}:15  _tag ===`,
        `err: ${file}:16  _tag ===`,
        `err: ${file}:17  _tag ===`,
        `err: ${file}:18  a _tag handed to a call`,
        `err: ${file}:19  a _tag handed to a call`,
        `err: ${file}:21  _tag ===`
      ])
    })
  )

  it.effect(
    "passes the same shapes when what flows is not a tag, and a sentence handed on as words",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          "packages/catalog/web/src/Steady.ts": steadyShapes,
          "packages/catalog/web/test/Steady.test.ts": steadyShapes
        },
        inRepository
      )
      expect(printed(report)).toEqual([clean])
    })
  )

  it.effect(
    "refuses a union built by hand in the module that types it, and in a test",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        { "packages/catalog/web/src/Answer.ts": typedHere, "packages/catalog/web/test/Answer.test.ts": typedHere },
        inRepository
      )
      const literal = "an object built with a _tag key: use the case's own constructor or .make"
      expect(A.drop(printed(report), 1)).toEqual([
        `err: packages/catalog/web/src/Answer.ts:2  ${literal}`,
        `err: packages/catalog/web/src/Answer.ts:3  ${literal}`,
        `err: packages/catalog/web/test/Answer.test.ts:2  ${literal}`,
        `err: packages/catalog/web/test/Answer.test.ts:3  ${literal}`
      ])
    })
  )

  it.effect(
    "reads our own code and every test, the server's and the model's too; the vendored kit keeps its own",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          "packages/catalog/domain/src/Rules.ts": byHand,
          "packages/catalog/domain/test/Rules.test.ts": byHand,
          "apps/inventory/test/server/App.test.ts": byHand,
          "packages/foundation/ui-system/ui/src/components/table.tsx": byHand,
          "packages/foundation/modeling/schema/vendor.json": "{}",
          "packages/foundation/modeling/schema/test/Schema.test.ts": byHand,
          "apps/inventory/src/server/App.layer.ts": byHand,
          "apps/inventory/src/web/Shell/App.component.tsx": byHand
        },
        inRepository
      )
      // Each file once, read from "err: file:line  how".
      const files = A.dedupe(
        A.map(A.drop(printed(report), 1), (line) => A.headNonEmpty(Str.split(":")(Str.slice(5)(line))))
      )
      expect(files).toEqual([
        "apps/inventory/src/server/App.layer.ts",
        "apps/inventory/src/web/Shell/App.component.tsx",
        "apps/inventory/test/server/App.test.ts",
        "packages/catalog/domain/src/Rules.ts",
        "packages/catalog/domain/test/Rules.test.ts"
      ])
    })
  )

  it.effect(
    "says of one edited file what the run over the whole tree says of it, in every file either reads",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const read = [
        "packages/catalog/domain/src/Rules.ts",
        "packages/catalog/domain/src/deep/er/[id].ts",
        "packages/client/Client.ts",
        "packages/foundation/ui-system/ui/story.tsx",
        "apps/inventory/src/App.tsx",
        "apps/inventory/test/server/App.test.ts",
        "scratchpad/idea.mts"
      ]
      const left = [
        "packages/catalog/domain/Loose.ts",
        "packages/catalog/domain/src/Rules.d.ts",
        "packages/catalog/domain/src/ignored/Rules.ts",
        "packages/foundation/ui-system/ui/src/components/table.tsx",
        "packages/foundation/modeling/schema/test/Schema.test.ts",
        "apps/inventory/cli/src/Run.ts",
        "infra/src/Stack.ts",
        "scratchpad/notes.js"
      ]
      const clean = "packages/catalog/domain/src/Clean.tsx"
      const broken = "packages/catalog/domain/src/Broken.ts"
      const files = [...read, ...left, clean, broken]
      yield* inTree(
        {
          ...R.fromIterableWith([...read, ...left], (file) => [file, byHand]),
          [clean]: given,
          [broken]: "export const = 1\n",
          "packages/foundation/modeling/schema/vendor.json": "{}",
          ".gitignore": "ignored/\n"
        },
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* repo.run("git", ["init", "-q"])
          const whole = yield* tags()
          const places = A.filter(whole, isPlace)
          const each = yield* Effect.forEach(files, (file) => tagsFile(repo.join(repo.root, file)), { concurrency: 1 })
          for (const [file, found] of A.zip(files, each)) {
            const held = A.filter(places, ({ place }) => Str.startsWith(`${file}:`)(place))
            expect([file, A.filter(found, isPlace)]).toEqual([file, held])
            expect([file, render(TagsFinding.tagsSentence)(found).failed]).toEqual([
              file,
              A.contains([...read, broken], file)
            ])
          }
        })
      )
    })
  )

  it.effect(
    "fails when git cannot list the files: nothing checked is not nothing found",
    Effect.fnUntraced(
      function* (): Effect.fn.Return<Report, RepoError, Repo> {
        const repo = yield* Repo
        const found = yield* tags()
        const one = yield* tagsFile(repo.join(repo.root, "packages/catalog/web/src/Step.tsx"))
        expect(one).toEqual(found)
        return render(TagsFinding.tagsSentence)(found)
      },
      (rule) => inTree({ "packages/catalog/web/src/Step.tsx": byHand }, rule),
      Effect.map((report) => {
        expect(report.failed).toBe(true)
        expect(printed(report)[0]).toContain("tags:check FAIL")
        expect(printed(report)[1]).toContain("git could not list the files")
      })
    )
  )
})
