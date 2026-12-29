/**
 * How often one edit asks git for the checkout's files. The one thing not to break: the fixing and the laws share one
 * answer, and the laws still see a file the fixing made.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { identity } from "effect/Function"
import * as Layer from "effect/Layer"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import * as Ref from "effect/Ref"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo, toolAnswer } from "../src/Repo.service.ts"
import { ImportRepairs } from "../src/commands/Fix/ImportRepairs.service.ts"
import { leftAsIs } from "../src/commands/Fix/SafeFixes.rules.ts"
import type { SafeFixesShape } from "../src/commands/Fix/SafeFixes.service.ts"
import { SafeFixes } from "../src/commands/Fix/SafeFixes.service.ts"
import type { EditFixes } from "../src/commands/Hook/EditOnce.task.ts"
import { checkSource } from "../src/commands/Hook/EditOnce.task.ts"
import { within } from "../src/commands/Hook/Hook.task.ts"
import { listedOnce } from "../src/commands/Hook/ListedOnce.service.ts"
import { editLedger, readLedger } from "../src/commands/Laws/internal/ledger.ts"
import { inGitTree, inTree, json, repoRunLayer } from "./support/tree.ts"

const edited = "packages/x/src/a.ts"
const declaring = "packages/x/src/Status.schema.ts"
const files = { "packages/x/package.json": json({ name: "@x/x" }) }

/** Whether a program about to start lists every file of the checkout: git's list, asked for with no path. */
const listsAll = (command: ChildProcess.Command): boolean =>
  ChildProcess.isStandardCommand(command) && O.exists(A.last(command.args), (word) => word === "--deduplicate")

/** What one edit of `edited` says, with how many times it asked git for every file of the checkout. */
const editing = Effect.fn("ListedOnceTest.editing")(function* (
  fixes: EditFixes
): Effect.fn.Return<
  { readonly refusal: O.Option<string>; readonly text: string; readonly listings: number },
  RepoError,
  Repo | Exclude<Effect.Services<ReturnType<typeof checkSource>>, Digest.Digest>
> {
  const repo = yield* Repo
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const listings = yield* Ref.make(0)
  const counting = ChildProcessSpawner.make((command) =>
    Ref.update(listings, listsAll(command) ? Num.increment : identity).pipe(Effect.andThen(spawner.spawn(command)))
  )
  const file = repo.join(repo.root, edited)
  const call = yield* checkSource({
    edited: { file, root: repo.root },
    here: repo.root,
    payload: "",
    fixes,
    main: editLedger(),
    started: 0,
    recipient: { shared: false, harness: O.none(), relay: false }
  }).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, counting), within(Digest.layerWebCrypto))
  const listed = yield* Ref.get(listings)
  const text = yield* repo.text(file)
  return {
    refusal: O.flatMap(call.answer, ({ refusal }) => refusal),
    text,
    listings: listed
  }
})

/** Fixes that read a ledger, which lists the files, and then add a schema that declares the word `Moved`. */
const declaresWhileFixing: EditFixes = Repo.use(Effect.succeed).pipe(
  Effect.map((repo) => {
    const fixFile: SafeFixesShape["fixFile"] = Effect.fn("SafeFixes.fixFile")(({ source }) =>
      readLedger("ledgers/any.json").pipe(
        Effect.andThen(repo.write(repo.join(repo.root, declaring), 'export const Status = LiteralKit(["Moved"])\n')),
        Effect.provideService(Repo, repo),
        Effect.orDie,
        Effect.as(leftAsIs(source))
      )
    )
    return SafeFixes.of({ fixFile })
  }),
  Layer.effect(SafeFixes),
  Layer.merge(ImportRepairs.layerNone)
)

describe("the files of a checkout, over one edit", () => {
  it.effect(
    "are listed once for the hook's own fixes and laws together, a fix written between them",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | PlatformError.PlatformError> {
      const said = yield* inGitTree(
        { ...files, [edited]: "export const one = () => {\n  // Hazard: spelt with a capital.\n  return 1\n}\n" },
        editing(SafeFixes.layer.pipe(Layer.merge(ImportRepairs.layer)))
      )
      expect(said.text).toBe("export const one = () => {\n  // hazard: spelt with a capital.\n  return 1\n}\n")
      expect(said.listings).toBe(1)
    })
  )

  it.effect(
    "are listed again once the fixing has added one, and the laws judge by it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | PlatformError.PlatformError> {
      const said = yield* inGitTree(
        { ...files, [edited]: 'export const v = (r: Row) => r.kind === "Moved"\n' },
        editing(declaresWhileFixing)
      )
      expect(O.exists(said.refusal, Str.includes("unions:check"))).toBe(true)
      expect(said.listings).toBe(2)
    })
  )
})

describe("a listing held", () => {
  /** The exit codes git gives in turn, the last one again and again, and how often it was asked. */
  const asking = Effect.fn("ListedOnceTest.asking")(function* <A, E>(input: {
    readonly codes: readonly [number, number]
    readonly rule: (list: Effect.Effect<number, RepoError>) => Effect.Effect<A, E, Repo>
  }): Effect.fn.Return<readonly [A, number], E | RepoError, Repo> {
    const asked = yield* Ref.make(0)
    const run = () =>
      Ref.getAndUpdate(asked, Num.increment).pipe(
        Effect.map((count) =>
          toolAnswer({ bytes: new Uint8Array(), stdout: "", stderr: "", code: input.codes[count === 0 ? 0 : 1] })
        )
      )
    const repo = yield* listedOnce.pipe(within(repoRunLayer(run)))
    const list = Effect.map(repo.run("git", ["ls-files"]), ({ code }) => code)
    const said = yield* input.rule(list).pipe(Effect.provideService(Repo, repo))
    const count = yield* Ref.get(asked)
    return [said, count] as const
  })

  it.effect(
    "is never one git refused",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const [codes] = yield* inTree(
        {},
        asking({ codes: [128, 0], rule: (list) => Effect.all([list, list, list], { concurrency: 1 }) })
      )
      expect(codes).toEqual([128, 0, 0])
    })
  )

  it.effect.each([
    { case: "a rewritten file", path: "a.ts", removed: false, asked: 1 },
    { case: "a new file", path: "b.ts", removed: false, asked: 2 },
    { case: "a removed file", path: "a.ts", removed: true, asked: 2 }
  ])(
    "is asked for $asked time(s) around $case",
    Effect.fnUntraced(function* ({ path, removed, asked }): Effect.fn.Return<void, RepoError> {
      const change = Repo.use((repo) => {
        const file = repo.join(repo.root, path)
        return removed ? repo.remove(file) : repo.write(file, "text")
      })
      const [, count] = yield* inTree(
        R.singleton("a.ts", ""),
        asking({ codes: [0, 0], rule: (list) => list.pipe(Effect.andThen(change), Effect.andThen(list)) })
      )
      expect(count).toBe(asked)
    })
  )
})
