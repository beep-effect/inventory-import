/**
 * `hook edit`'s one read, format and write (`writtenOnce`) and the deadline its laws run under. The one thing not to
 * break: the file is written once, only when the formatted text differs and the file still holds, byte for byte, what
 * was read; a byte order mark is kept and never given to oxfmt; a file that is not UTF-8 is left alone.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as TestClock from "effect/testing/TestClock"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { ImportRepairs } from "../src/commands/Fix/ImportRepairs.service.ts"
import { SafeFixes } from "../src/commands/Fix/SafeFixes.service.ts"
import type { EditFixes } from "../src/commands/Hook/EditOnce.task.ts"
import { EDIT_HOOK_DEADLINE, withinDeadline, writtenOnce } from "../src/commands/Hook/EditOnce.task.ts"
import type { EditWrite } from "../src/commands/Hook/Hook.schema.ts"
import { inTree } from "./support/tree.ts"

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

/** `writtenOnce` with no fix on `src/a.ts`, `oxfmt` the checkout's formatter: what it did, and the bytes after. */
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
      const fiber = yield* withinDeadline(
        Deferred.succeed(started, undefined).pipe(Effect.andThen(Effect.never), Effect.as(O.some("late")))
      ).pipe(Effect.forkChild)
      yield* Deferred.await(started)
      yield* TestClock.adjust(EDIT_HOOK_DEADLINE)
      const late = yield* Fiber.join(fiber)
      assertNone(late)
      const quick = yield* withinDeadline(Effect.succeed(O.some("said")))
      assertSome(quick, "said")
    })
  )
})
