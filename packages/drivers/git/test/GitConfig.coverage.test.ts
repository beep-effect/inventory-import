import { assert, describe, it } from "@effect/vitest"
import { assertFailure, assertSuccess } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Result from "effect/Result"

import { GitConfig, GitConfigEditError, GitConfigParseError } from "@beep/git/GitConfig"

describe("GitConfig coverage", () => {
  it.effect(
    "diagnostic messages include positions and additional diagnostic count",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitConfigParseError | GitConfigEditError> {
      assert.strictEqual(GitConfigParseError.make({ input: "", diagnostics: [] }).message, "malformed git-config text")
      const failed = GitConfig.parseResult("[broken\n# comment\n# another\n[also broken\n")
      assertFailure(failed, failed.pipe(Result.getFailure, O.getOrThrow))
      assert.deepStrictEqual(
        A.map(failed.failure.diagnostics, (d) => [d.line, d.character]),
        [
          [0, 0],
          [3, 0]
        ]
      )
      assert.strictEqual(failed.failure.message, `${failed.failure.diagnostics[0]?.message} (line 1) — and 1 more`)
      const exit = yield* Effect.result(GitConfig.parse("[broken"))
      assertFailure(exit, exit.pipe(Result.getFailure, O.getOrThrow))
      assert.strictEqual(exit.failure.input, "[broken")
    })
  )

  it("edit errors describe every reason with optional addresses and keys", () => {
    const messages: ReadonlyArray<readonly [GitConfigEditError["reason"], string]> = [
      ["MissingSection", "unset: section [core] does not exist"],
      ["MissingKey", "unset: [core] does not exist"],
      ["InvalidSectionName", 'unset: invalid section name "core"'],
      ["InvalidSubsection", "unset: invalid subsection name"],
      ["InvalidKey", 'unset: invalid variable name ""'],
      ["InvalidValue", "unset: the value cannot be represented in git-config syntax"]
    ]
    for (const [reason, message] of messages) {
      assert.strictEqual(GitConfigEditError.make({ op: "unset", section: "core", reason }).message, message)
    }
    assert.strictEqual(
      GitConfigEditError.make({
        op: "unset",
        section: "remote",
        subsection: "Origin",
        key: "url",
        reason: "MissingKey"
      }).message,
      'unset: [remote "Origin"] url does not exist'
    )
    assert.strictEqual(
      GitConfigEditError.make({ op: "set", section: "core", key: "1bad", reason: "InvalidKey" }).message,
      'set: invalid variable name "1bad"'
    )
  })

  it.effect(
    "include collection skips malformed addresses, unrelated keys and bare paths",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitConfigParseError | GitConfigEditError> {
      const config = yield* GitConfig.parse(
        '[core]\npath = other\n[include "ignored"]\npath = ignored\n[includeIf]\npath = ignored\n[include]\nother = ignored\npath\npath = plain\n[includeIf "gitdir:work/"]\npath = conditional\n'
      )
      assert.deepStrictEqual(
        A.map(config.includeDirectives(), (i) => [i.path, i.condition]),
        [
          ["plain", undefined],
          ["conditional", "gitdir:work/"]
        ]
      )
    })
  )

  it.effect(
    "append inserts separators at EOF and falls back to existing or new sections",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitConfigParseError | GitConfigEditError> {
      const config = yield* GitConfig.parse("[core]\nkey = first")
      const appended = yield* Effect.fromResult(config.append({ section: "core", key: "key", value: "second" }))
      assert.strictEqual(appended.stringify(), "[core]\nkey = first\nkey = second\n")
      const newKey = yield* Effect.fromResult(config.append({ section: "core", key: "new", value: "value" }))
      assert.strictEqual(newKey.stringify(), "[core]\nkey = first\nnew = value\n")
      const newSection = yield* Effect.fromResult(
        config.append({ section: "remote", subsection: "origin", key: "url", value: "u" })
      )
      assert.strictEqual(newSection.stringify(), '[core]\nkey = first\n[remote "origin"]\n\turl = u\n')
      const empty = yield* GitConfig.parse("")
      const inserted = yield* Effect.fromResult(empty.addSection({ section: "core" }))
      assert.strictEqual(inserted.stringify(), "[core]\n")
      const header = yield* GitConfig.parse("[core]")
      const value = yield* Effect.fromResult(header.set({ section: "core", key: "key", value: "v" }))
      assert.strictEqual(value.stringify(), "[core]\n\tkey = v\n")
      const invalid = config.append({ section: "core", key: "1invalid", value: "v" })
      assertFailure(invalid, invalid.pipe(Result.getFailure, O.getOrThrow))
    })
  )

  it.effect(
    "missing sections and keys fail unsetAll and renameSection",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitConfigParseError | GitConfigEditError> {
      const config = yield* GitConfig.parse("[core]\nkey = value\n")
      const missingSection = config.unsetAll({ section: "remote", subsection: "origin", key: "url" })
      assertFailure(missingSection, missingSection.pipe(Result.getFailure, O.getOrThrow))
      assert.strictEqual(missingSection.failure.reason, "MissingSection")
      const missingKey = config.unsetAll({ section: "core", key: "absent" })
      assertFailure(missingKey, missingKey.pipe(Result.getFailure, O.getOrThrow))
      assert.strictEqual(missingKey.failure.reason, "MissingKey")
      const missingRename = config.renameSection({
        section: "remote",
        subsection: "origin",
        newSection: "remote",
        newSubsection: "other"
      })
      assertFailure(missingRename, missingRename.pipe(Result.getFailure, O.getOrThrow))
      assert.strictEqual(missingRename.failure.reason, "MissingSection")
      const removed = config.unsetAll({ section: "core", key: "key" })
      assertSuccess(removed, Result.getOrThrow(removed))
      assert.strictEqual(removed.success.stringify(), "[core]\n")
    })
  )

  it.effect(
    "replacing empty values preserves comment separators",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitConfigParseError | GitConfigEditError> {
      for (const marker of ["#", ";"]) {
        const config = yield* GitConfig.parse(`[core]\nkey =${marker} comment\n`)
        const edited = yield* Effect.fromResult(config.set({ section: "core", key: "key", value: "v" }))
        assert.strictEqual(edited.stringify(), `[core]\nkey =v ${marker} comment\n`)
        assert.deepStrictEqual(edited.getAll({ section: "core", key: "key" }), ["v"])
      }
    })
  )

  it.effect(
    "removing header-line entries preserves CR, CRLF and an absent final newline",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitConfigParseError | GitConfigEditError> {
      for (const ending of ["\r", "\r\n", ""]) {
        const config = yield* GitConfig.parse(`[core] key = value${ending}`)
        const edited = yield* Effect.fromResult(config.unset({ section: "core", key: "key" }))
        assert.strictEqual(edited.stringify(), `[core]${ending}`)
        assert.deepStrictEqual(edited.getAll({ section: "core", key: "key" }), [])
      }
    })
  )
})
