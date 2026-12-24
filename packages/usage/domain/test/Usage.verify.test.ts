/**
 * The whole usage model under Verify: the allowance's proof again, then a search of every sequence of up to three
 * commands through its Apis, each event delivered twice, and 200 longer walks of commands picked at random, each run
 * on the real model as a story. The allowance's rules are proved for every state and every input; the `sometimes`
 * rule is only reached, which means one sequence was found. The view is exercised by its API and replay tests.
 *
 * Both the verification lock and Verify's proved list hold the rules. The lock
 * file beside this test keeps every rule as it is written: a rule taken out or renamed fails here, and so does one
 * whose text changes, except an aggregate's invariant that still says at least as much, which is locked again as
 * written. In CI a rule the file does not list fails too, and nothing is written. To change a rule on purpose, run
 * this once with UPDATE_VERIFY_LOCK=1 and commit the file: never to make a failing run pass. And Verify's
 * `require.proved` names every rule that must stay proved, given as the lock's rules of the kinds a proof covers, so
 * the two never disagree and nothing is listed twice.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Path from "effect/Path"
import type { BadArgument, PlatformError } from "effect/PlatformError"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import { Story } from "@alchemy.run/domain/Story"
import * as Verify from "@alchemy.run/domain/Verify"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { UsageServerApi } from "@inventory/usage-domain/Usage.api"
import { Usage } from "@inventory/usage-domain/Usage.model"
import { UsageMemberApi } from "@inventory/usage-domain/UsageMember.api"

import { ReadsAnyone } from "./session.ts"

/**
 * How many commands deep the search goes. Verify's own default is two; three is what the catalog's search runs, and
 * the allowance's forty-first call is out of reach of any short search: its refusal is proved, and told as a story.
 */
const DEPTH = 3

/**
 * Each sequence the search finds, run as a story. The allowance's `decide` reads `now` for its day, and the search
 * runs a short sequence at the solver's first time, the epoch. The patched story runner sets that clock before replay.
 */
const story = Story.make(Usage, { layer: ReadsAnyone })

// literal-case: rule kinds in Alchemy Verify lockfiles.
const RuleKind = LiteralKit([
  "invariant",
  "transition",
  "relation",
  "model invariant",
  "eventually",
  "sometimes"
]).annotate({ description: "The rule kinds written by Verify" })

/** The kinds of rule a proof covers: an aggregate's invariant and transition, a decision's rule, a relation. */
const provedKinds = RuleKind.pick(["invariant", "transition", "relation"])

const Rules = S.Record(
  S.String,
  S.Struct({
    kind: RuleKind.pipe(S.annotateKey({ description: "The kind of rule Verify recorded" })),
    source: S.String.pipe(S.annotateKey({ description: "The rule's source as Verify recorded it" }))
  })
)

/** The lock file as Verify writes it: each rule's kind and text, under the model's name. */
const LockFile = S.fromJsonString(
  S.Struct({
    version: S.tag(1).pipe(S.annotateKey({ description: "The lock format version" })),
    rules: S.StructWithRest(
      S.Struct({
        Usage: Rules.check(
          S.makeFilter((rules) => R.some(rules, (rule) => provedKinds.is(rule.kind)), {
            identifier: "UsageHasProvedRules",
            title: "Usage has rules a proof covers",
            description: "At least one locked usage rule has a kind covered by a proof",
            message: "the lock names no proved rule"
          })
        ).pipe(S.annotateKey({ description: "The rules locked for the Usage model" }))
      }),
      [S.Record(S.String, Rules)]
    ).pipe(S.annotateKey({ description: "The locked rules by model name" }))
  })
)
  .annotate({ description: "The lock file Verify keeps beside this test" })
  .pipe(
    withStatics((schema) => ({
      decodeEffect: S.decodeEffect(schema)
    }))
  )

/** The rules the lock keeps that must stay proved, by the names the report gives them. */
const lockedProved = Effect.fnUntraced(function* (): Effect.fn.Return<
  ReadonlyArray<string>,
  BadArgument | PlatformError | S.SchemaError,
  FileSystem.FileSystem | Path.Path
> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const file = yield* path.fromFileUrl(new URL("./Usage.lock.json", import.meta.url))
  const lock = yield* fs.readFileString(file).pipe(Effect.flatMap(LockFile.decodeEffect))
  return A.map(
    A.filter(R.toEntries(lock.rules.Usage), ([, rule]) => provedKinds.is(rule.kind)),
    ([name]) => name
  )
}, Effect.orDie)

layer(NodeServices.layer)("Usage", (it) => {
  it.effect.each([
    {
      issue: "an unknown rule kind",
      input:
        '{"version":1,"rules":{"Usage":{"Proved":{"kind":"invariant","source":"true"},"Misspelled":{"kind":"invarant","source":"true"}}}}'
    },
    { issue: "a missing version", input: '{"rules":{"Usage":{"Rule":{"kind":"invariant","source":"true"}}}}' },
    {
      issue: "an unsupported version",
      input: '{"version":2,"rules":{"Usage":{"Rule":{"kind":"invariant","source":"true"}}}}'
    },
    { issue: "a missing Usage entry", input: '{"version":1,"rules":{}}' },
    { issue: "an empty Usage record", input: '{"version":1,"rules":{"Usage":{}}}' },
    {
      issue: "a Usage record with only sometimes rules",
      input: '{"version":1,"rules":{"Usage":{"Rule":{"kind":"sometimes","source":"true"}}}}'
    }
  ])(
    "refuses a lock with $issue",
    Effect.fnUntraced(function* ({ input }): Effect.fn.Return<void> {
      const decoded = yield* Effect.result(LockFile.decodeEffect(input))
      expect(Result.isFailure(decoded)).toBe(true)
    })
  )

  it.effect(
    "every rule the lock keeps of a kind a proof covers is proved, the others hold in every sequence of up to three commands, and every command can be taken",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Verify.VerifyError, FileSystem.FileSystem | Path.Path> {
      const proved = yield* lockedProved()
      // The allowance's ten rules: one invariant and nine transitions. A rule added or taken out on purpose changes
      // this number, with the lock.
      expect(proved.length).toBe(10)
      const report = yield* Verify.replayed(Usage, {
        apis: [UsageServerApi, UsageMemberApi],
        story,
        source: new URL("../src/Usage.model.ts", import.meta.url),
        depth: DEPTH,
        lock: "./Usage.lock.json",
        require: { proved }
      })
      const said = Verify.render(report)
      // The bound a checked rule and a reached rule stand on.
      expect(report.explored.depth, said).toBe(DEPTH)
      // Nothing is left undone: no rule broken, none the lock holds differently, none required to be proved and only
      // searched, no command never accepted, no sequence that does something else when run as a story.
      expect(report.undone, said).toEqual([])
      expect(Verify.verified(report), said).toBe(true)
      // This checks that Verify found the registered rewrite. Prove accepts a delete by definition.
      // The two-organization story checks what disappears and what the views retain.
      expect(report.changes, said).toContainEqual(
        expect.objectContaining({ name: "ForgetAllowance", kind: "rewrite", standing: "proved" })
      )
      // Set only by UPDATE_VERIFY_LOCK=1: a run that relocked a rule is not a run that checked it.
      expect(report.relocked, said).toEqual([])
      // What every line above takes for granted, in Verify's own words. The fifth is why the session is tested apart
      // (`UsageApi.test.ts`): a proof holds for every actor the schema allows, and says nothing of who is let in.
      expect(report.assumptions).toEqual([
        "whole numbers are exact: a number stays within ±2^53, and a bigint has no limit",
        "a duration an input holds is a whole number of milliseconds",
        "a list, a hash set or a hash map an input holds has up to 2 items more than its schema asks for",
        "an external system answers what its schema allows, and nothing else",
        "middleware lets every caller in: who sends a command is anyone its request context allows",
        "what a projection writes, and what a stream or a query gives, is not checked: only what a projection is given"
      ])
    }),
    3_000_000
  )
})
