/**
 * `hook edit`'s one read, fix, format and write (`writtenOnce`) and the deadline its laws run under. The one thing not
 * to break: the file is written once, only when the text changed and the file still holds, byte for byte, what was
 * read; a byte order mark is kept and never given to oxfmt; a file that is not UTF-8 is left alone; a fixing that
 * stops, dies or cannot read the text leaves the file formatted only, and a law's ledger keeps that law's fix away.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Deferred from "effect/Deferred"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Sink from "effect/Sink"
import * as Stdio from "effect/Stdio"
import * as TestClock from "effect/testing/TestClock"

import { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { ImportRepairs } from "../src/commands/Fix/ImportRepairs.service.ts"
import { leftAsIs } from "../src/commands/Fix/SafeFixes.rules.ts"
import type { SafeFixesShape } from "../src/commands/Fix/SafeFixes.service.ts"
import { SafeFixes } from "../src/commands/Fix/SafeFixes.service.ts"
import type { EditDone } from "../src/commands/Hook/EditOnce.schema.ts"
import { editNotice } from "../src/commands/Hook/EditOnce.schema.ts"
import type { EditFixes } from "../src/commands/Hook/EditOnce.task.ts"
import {
  EDIT_HOOK_DEADLINE,
  adviceFits,
  adviceGroups,
  adviceInTime,
  deliver,
  judgedReply,
  withinDeadline,
  writtenOnce
} from "../src/commands/Hook/EditOnce.task.ts"
import type { EditWrite } from "../src/commands/Hook/Hook.schema.ts"
import { within } from "../src/commands/Hook/Hook.task.ts"
import type { ListedSpec } from "../src/commands/Laws/internal/listed.ts"
import { exportsLaw, lets, stopping } from "./support/toyLaws.ts"
import { inGitTree, inTree } from "./support/tree.ts"

/** This checkout's oxfmt, for the case that needs the real formatter and its configuration. */
const realOxfmt = new URL("../../../../../node_modules/.bin/oxfmt", import.meta.url).pathname

// Stand-ins for oxfmt, each given the text on standard input and `--stdin-filepath=<file>` as its one argument.
const printsFormatted = '#!/bin/sh\ncat > /dev/null\nprintf "formatted\\n"\n'
const echoes = "#!/bin/sh\ncat\n"
const fails = "#!/bin/sh\ncat > /dev/null\nexit 1\n"
const rewritesTheFileFirst =
  '#!/bin/sh\ncat > /dev/null\nprintf "changed\\n" > "${1#--stdin-filepath=}"\nprintf "formatted\\n"\n'
const printsThePathItWasGiven = '#!/bin/sh\ncat > /dev/null\nprintf "%s\\n" "${1#--stdin-filepath=}"\n'
const spacesTheAssignment = "#!/bin/sh\nsed 's/a=1/a = 1/'\n"

/** No safe fix and no import repair: the hook only formats. */
const noFixes: EditFixes = Layer.merge(SafeFixes.layerOf([]), ImportRepairs.layerNone)

/** The text of some bytes as they are, a byte order mark kept. */
const textOf = (bytes: Uint8Array): string => new TextDecoder("utf-8", { ignoreBOM: true }).decode(bytes)

/** `writtenOnce` with no fix on a source file, `oxfmt` the checkout's formatter: what it did, and the bytes after. */
const formattedWith = Effect.fn("EditOnceTest.formattedWith")(function* (
  oxfmt: string
): Effect.fn.Return<readonly [EditWrite, Uint8Array], RepoError, Repo> {
  const repo = yield* Repo
  const bin = repo.join(repo.root, "node_modules", ".bin", "oxfmt")
  yield* repo.write(bin, oxfmt)
  yield* repo.run("chmod", ["+x", bin])
  const file = repo.join(repo.root, "src", "a.ts")
  const done = yield* writtenOnce({ edited: { file, root: repo.root }, fixes: noFixes })
  const bytes = yield* repo.bytes(file)
  return [done.written, bytes] as const
})

describe("hook edit's one read, format and write", () => {
  it.effect.each([
    { case: "writes what oxfmt prints", oxfmt: printsFormatted, did: "Written", after: "formatted\n" },
    { case: "writes nothing when oxfmt prints the text back", oxfmt: echoes, did: "Kept", after: "const a=1\n" },
    { case: "keeps the text when oxfmt fails", oxfmt: fails, did: "Kept", after: "const a=1\n" },
    {
      case: "writes nothing when the file changed under it",
      oxfmt: rewritesTheFileFirst,
      did: "ChangedUnder",
      after: "changed\n"
    },
    {
      case: "names the file to oxfmt from the checkout's root",
      oxfmt: printsThePathItWasGiven,
      did: "Written",
      after: "src/a.ts\n"
    }
  ])(
    "$case",
    Effect.fnUntraced(function* ({ oxfmt, did, after }): Effect.fn.Return<void, RepoError> {
      const [done, bytes] = yield* inTree({ "src/a.ts": "const a=1\n" }, formattedWith(oxfmt))
      expect([done, textOf(bytes)]).toEqual([did, after])
    })
  )

  it.effect(
    "keeps a byte order mark, which oxfmt never sees",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const [done, bytes] = yield* inTree({ "src/a.ts": "﻿const a=1\n" }, formattedWith(spacesTheAssignment))
      expect([done, textOf(bytes)]).toEqual(["Written", "﻿const a = 1\n"])
      expect(A.fromIterable(bytes.subarray(0, 3))).toEqual([0xef, 0xbb, 0xbf])
    })
  )

  it.effect(
    "leaves a file that is not UTF-8 as it is",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const written = Uint8Array.of(0x63, 0xff, 0x0a)
      const [done, bytes] = yield* inTree(
        {},
        Effect.flatMap(Repo.use(Effect.succeed), (repo) =>
          repo
            .writeBytes(repo.join(repo.root, "src", "a.ts"), written)
            .pipe(Effect.andThen(formattedWith(printsFormatted)))
        )
      )
      expect([done, A.fromIterable(bytes)]).toEqual(["Undecoded", [0x63, 0xff, 0x0a]])
    })
  )

  it.effect(
    "applies an .oxfmtrc.json override that names files from the root, with the real oxfmt",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const chain =
        "export const f = aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa > 1 && bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb > 2 && cccccccccccccccccccccccccccccc > 3\n"
      const tree = {
        ".oxfmtrc.json":
          '{"overrides":[{"files":["src/**/*.rules.ts"],"options":{"experimentalOperatorPosition":"start"}}]}\n',
        "src/a.rules.ts": chain,
        "src/a.ts": chain
      }
      const [rules, plain] = yield* inTree(
        tree,
        Effect.gen(function* () {
          const repo = yield* Repo
          const bin = repo.join(repo.root, "node_modules", ".bin")
          yield* repo.run("mkdir", ["-p", bin])
          yield* repo.run("ln", ["-s", realOxfmt, repo.join(bin, "oxfmt")])
          const rulesFile = repo.join(repo.root, "src", "a.rules.ts")
          const plainFile = repo.join(repo.root, "src", "a.ts")
          yield* writtenOnce({ edited: { file: rulesFile, root: repo.root }, fixes: noFixes })
          yield* writtenOnce({ edited: { file: plainFile, root: repo.root }, fixes: noFixes })
          const rulesText = yield* repo.text(rulesFile)
          const plainText = yield* repo.text(plainFile)
          return [rulesText, plainText] as const
        })
      )
      expect(rules).toContain("\n  && bbbb")
      expect(plain).toContain("> 1 &&\n")
    })
  )
})

describe("the deadline of hook edit's laws", () => {
  it.effect(
    "says nothing once the deadline passes, and gives the answer of a stage that ends before it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const started = yield* Deferred.make<void>()
      const stage: Effect.Effect<O.Option<string>> = Deferred.succeed(started, undefined).pipe(
        Effect.andThen(Effect.never),
        Effect.as(O.some("late"))
      )
      const fiber = yield* stage.pipe(withinDeadline, Effect.forkChild)
      yield* Deferred.await(started)
      yield* TestClock.adjust(EDIT_HOOK_DEADLINE)
      const late = yield* Fiber.join(fiber)
      assertNone(late)
      const quick = yield* Effect.succeedSome("said").pipe(withinDeadline)
      assertSome(quick, "said")
    })
  )
})

/** The file the fixing cases edit: code in a package's source, which every law of the test reads. */
const stageFile = "packages/x/src/a.ts"

/** `writtenOnce` on `stageFile` with `input.fixes`, `input.oxfmt` the formatter: what it did, and the text after. */
const writtenWith = Effect.fn("EditOnceTest.writtenWith")(function* (input: {
  readonly oxfmt: string
  readonly fixes: EditFixes
}): Effect.fn.Return<readonly [EditDone, string], RepoError, Repo> {
  const repo = yield* Repo
  const bin = repo.join(repo.root, "node_modules", ".bin", "oxfmt")
  yield* repo.write(bin, input.oxfmt)
  yield* repo.run("chmod", ["+x", bin])
  const file = repo.join(repo.root, stageFile)
  const done = yield* writtenOnce({ edited: { file, root: repo.root }, fixes: input.fixes })
  const text = yield* repo.text(file)
  return [done, text] as const
})

/** The safe fixes of `specs`, guarded, and no import repair. */
const fixesOf = (specs: ReadonlyArray<ListedSpec>): EditFixes =>
  Layer.merge(SafeFixes.layerOf(specs), ImportRepairs.layerNone)

/** Safe fixes that write `stageFile` while they run, as another edit would, and then give `let a = 1`. */
const writesTheFileWhileFixing: EditFixes = Repo.use(Effect.succeed).pipe(
  Effect.map((repo) => {
    const fixFile: SafeFixesShape["fixFile"] = Effect.fn("SafeFixes.fixFile")(() =>
      repo.write(repo.join(repo.root, stageFile), "changed\n").pipe(Effect.orDie, Effect.as(leftAsIs("let a = 1\n")))
    )
    return SafeFixes.of({ fixFile })
  }),
  Layer.effect(SafeFixes),
  Layer.merge(ImportRepairs.layerNone)
)

/** What a fix that throws past the runner would throw. */
const thrown = RepoError.make({ path: stageFile, message: "a fix threw past the runner" })

/** Safe fixes that die on every file, as a fix that throws past the runner would. */
const dying: EditFixes = Layer.merge(
  Layer.sync(SafeFixes, () => {
    const fixFile: SafeFixesShape["fixFile"] = Effect.fn("SafeFixes.fixFile")(() => Effect.die(thrown))
    return SafeFixes.of({ fixFile })
  }),
  ImportRepairs.layerNone
)

/** What a stage's outcome says, as the case compares it. */
const sayingOf = (done: EditDone) => ({
  written: done.written,
  fixEnd: done.fixEnd,
  fixed: A.map(done.fixed, ({ law, places }) => [law, places] as const),
  repaired: done.repaired,
  failed: done.failed,
  noticed: O.isSome(editNotice(done))
})

// The Effect package, written in two halves so the imports law does not read this file's fixtures as its imports.
const effectPackage = "effect"

describe("hook edit's fixing, before it formats", () => {
  it.effect(
    "writes a law's fixes and the formatting once, and says so",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const [done, text] = yield* inTree(
        R.singleton(stageFile, "var a=1\n"),
        writtenWith({ oxfmt: spacesTheAssignment, fixes: fixesOf([lets]) })
      )
      expect([sayingOf(done), text]).toEqual([
        { written: "Written", fixEnd: "Settled", fixed: [["lets", 1]], repaired: [], failed: [], noticed: true },
        "let a = 1\n"
      ])
      assertSome(
        editNotice(done),
        "The hook changed this file after your edit: it applied the safe fixes of lets (1 place) and formatted it. The file on disk now differs from what you wrote, so read it before your next edit."
      )
    })
  )

  it.effect(
    "repairs an import of the Effect package's root to its module's own path",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const tree = {
        [`node_modules/${effectPackage}/package.json`]: "{}\n",
        [`node_modules/${effectPackage}/dist/Option.js`]: "\n",
        [`node_modules/${effectPackage}/dist/Function.d.ts`]: "\n",
        [stageFile]: `import { Option } from "${effectPackage}"\n\nexport const none = Option.none()\n`
      }
      const [done, text] = yield* inGitTree(
        tree,
        writtenWith({ oxfmt: echoes, fixes: Layer.merge(SafeFixes.layerOf([]), ImportRepairs.layer) })
      )
      expect([sayingOf(done), text]).toEqual([
        { written: "Written", fixEnd: "Settled", fixed: [], repaired: ["Effect"], failed: [], noticed: true },
        `import * as O from "${effectPackage}/Option"\n\nexport const none = O.none()\n`
      ])
    })
  )

  it.effect(
    "leaves a file a law's ledger holds to that law, and still writes another law's fix",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const ledgered: ListedSpec = { ...lets, ledger: O.some("ledgers/lets.json") }
      const tree = { "ledgers/lets.json": `{\n  "${stageFile}": 2\n}\n`, [stageFile]: "var a = 1\n" }
      const [done, text] = yield* inTree(tree, writtenWith({ oxfmt: echoes, fixes: fixesOf([ledgered, exportsLaw]) }))
      expect([sayingOf(done), text]).toEqual([
        { written: "Written", fixEnd: "Settled", fixed: [["exports", 1]], repaired: [], failed: [], noticed: true },
        "export var a = 1\n"
      ])
    })
  )

  it.effect.each([
    { case: "a fix that stops", fixes: fixesOf([stopping, lets]), fixEnd: "Erred", failed: ["stopping"] },
    { case: "fixing that dies", fixes: dying, fixEnd: "Erred", failed: [] }
  ])(
    "formats only, counted, after $case",
    Effect.fnUntraced(function* ({ fixes, fixEnd, failed }): Effect.fn.Return<void, RepoError> {
      const [done, text] = yield* inTree(
        R.singleton(stageFile, "var a=1\n"),
        writtenWith({ oxfmt: spacesTheAssignment, fixes })
      )
      expect([sayingOf(done), text]).toEqual([
        { written: "Written", fixEnd, fixed: [], repaired: [], failed, noticed: false },
        "var a = 1\n"
      ])
    })
  )

  it.effect(
    "writes nothing when the file changed on disk while the fixes ran",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const [done, text] = yield* inTree(
        R.singleton(stageFile, "var a = 1\n"),
        writtenWith({ oxfmt: echoes, fixes: writesTheFileWhileFixing })
      )
      expect([done.written, text, O.isSome(editNotice(done))]).toEqual(["ChangedUnder", "changed\n", false])
    })
  )

  it.effect(
    "leaves a file it cannot read alone, its fixing counted as unreadable",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const [done, text] = yield* inTree(
        R.singleton(stageFile, "var = ;\n"),
        writtenWith({ oxfmt: echoes, fixes: fixesOf([lets]) })
      )
      expect([done.written, done.fixEnd, text]).toEqual(["Kept", "Unreadable", "var = ;\n"])
    })
  )
})

it("starts a program only while the reply it delays can still arrive", () => {
  expect(adviceFits(EDIT_HOOK_DEADLINE)).toBe(true)
  expect(adviceFits(Duration.seconds(5))).toBe(true)
  expect(adviceFits(Duration.millis(4999))).toBe(false)
  expect(adviceFits(Duration.zero)).toBe(false)
})

it("shares a program between the files of one checkout, and gives a file of globals its own", () => {
  const candidate = (at: { readonly root: string; readonly file: string }) => ({ ...at, separate: false })
  const first = candidate({ root: "/a", file: "first.ts" })
  const second = candidate({ root: "/a", file: "second.ts" })
  const elsewhere = candidate({ root: "/b", file: "first.ts" })
  const globals = { root: "/a", file: "globals.ts", separate: true }
  const groups = adviceGroups([first, elsewhere, globals, second])
  expect(groups).toHaveLength(3)
  expect(groups).toContainEqual([first, second])
  expect(groups).toContainEqual([elsewhere])
  expect(groups).toContainEqual([globals])
})

it("says the type reply when the laws ran out of time, and reports a timeout only when neither answered", () => {
  const types = { refusal: O.some("a.ts:1:1 TS2322"), hint: "", refused: [] }
  expect(judgedReply({ judging: O.none(), types: O.some(types) })).toEqual({ answer: O.some(types), timedOut: false })
  expect(judgedReply({ judging: O.none(), types: O.none() })).toEqual({ answer: O.none(), timedOut: true })
  expect(judgedReply({ judging: O.some(O.none()), types: O.none() })).toEqual({ answer: O.none(), timedOut: false })
})

it.effect(
  "counts a call's files as delivered when its one object went out, and none when the write failed",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const recipient = { shared: false, harness: O.none(), relay: false }
    const answers = [O.some({ refusal: O.none(), hint: "one", refused: [] }), O.none()]
    const closed = Stdio.layerTest({ stdout: () => Sink.die("closed") })
    const sent = yield* deliver({ answers, recipient }).pipe(within(Stdio.layerTest({})))
    const lost = yield* deliver({ answers, recipient }).pipe(within(closed))
    const silent = yield* deliver({ answers: [O.none(), O.none()], recipient }).pipe(within(closed))
    expect(sent).toEqual({ refused: false, complete: 2 })
    expect(lost).toEqual({ refused: false, complete: 0 })
    expect(silent).toEqual({ refused: false, complete: 2 })
  })
)

it("keeps a slow file from spending another file's time for advice", () => {
  const setup = 3000
  expect(adviceInTime({ elapsed: 11500, setup, visit: 500 })).toBe(false)
  expect(adviceInTime({ elapsed: 11499, setup, visit: 500 })).toBe(true)
  expect(adviceInTime({ elapsed: 100, setup, visit: 12000 })).toBe(false)
})
