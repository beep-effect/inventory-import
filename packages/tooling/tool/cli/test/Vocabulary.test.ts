/**
 * Glossary definitions resolved through the owning CLI, including failure to read its response.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Result from "effect/Result"

import type { RepoError } from "../src/Cli.errors.ts"
import { toolAnswer } from "../src/Repo.service.ts"
import { resolveDefinitions } from "../src/commands/Docs/Vocabulary.task.ts"
import { inTree, repoRunLayer } from "./support/tree.ts"

const local = { slug: "work", term: { description: "Work." } }
const first = { slug: "one", term: { vocabulary: "Member" } }
const second = { slug: "two", term: { vocabulary: "membershipOf" } }

describe("the vocabulary lookup", () => {
  it.effect(
    "leaves local terms alone, and resolves every pointer in a batch from one call",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const calls: Array<ReadonlyArray<string>> = []
      const runner = repoRunLayer((command, args) => {
        calls.push([command, ...args])
        return Effect.succeed(
          toolAnswer({
            bytes: new Uint8Array(),
            stdout: '{"Member":"First.","membershipOf":"Second."}',
            stderr: "",
            code: 0
          })
        )
      })
      const run = <T extends typeof local | typeof first>(entries: ReadonlyArray<T>) =>
        inTree(
          {},
          runner.pipe(
            Layer.build,
            Effect.flatMap((context) => Effect.provideContext(resolveDefinitions(entries), context))
          )
        )
      const localResult = yield* run([local])
      expect(localResult).toEqual([{ ...local, description: "Work." }])
      expect(calls).toEqual([])
      const mixedResult = yield* run([first, second, local])
      expect(mixedResult).toEqual([
        { ...first, description: "First." },
        { ...second, description: "Second." },
        { ...local, description: "Work." }
      ])
      expect(calls).toEqual([["bun", "src/bin.main.ts", "definitions"]])
    })
  )

  it.effect(
    "refuses an unknown name, malformed output and an unsuccessful lookup",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      for (const [stdout, code, message] of [
        ['{"member":"Near miss."}', 0, "docs/terms/one.md names unknown vocabulary entry Member"],
        ['{"Member":"   "}', 0, "invalid dictionary"],
        ['{"Member":42}', 0, "invalid dictionary"],
        ["", 7, "definitions ended with 7"]
      ] as const) {
        const runner = repoRunLayer(() =>
          Effect.succeed(toolAnswer({ bytes: new Uint8Array(), stdout, stderr: "", code }))
        )
        const result = yield* inTree(
          {},
          runner.pipe(
            Layer.build,
            Effect.flatMap((context) => resolveDefinitions([first]).pipe(Effect.provideContext(context), Effect.result))
          )
        )
        expect(Result.isFailure(result) && result.failure.message).toContain(message)
      }
    })
  )
})
