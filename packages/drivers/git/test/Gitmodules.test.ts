import { assert, describe, it } from "@effect/vitest"
import {
  assertDefined,
  assertExitFailure,
  assertFailure,
  assertNone,
  assertSome,
  assertSuccess,
  assertTrue
} from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { GitConfig, GitConfigParseError } from "@beep/git/GitConfig"
import type { GitmodulesParseError } from "@beep/git/Gitmodules"
import { Gitmodules, GitmodulesDecodeError, GitmodulesEntry } from "@beep/git/Gitmodules"

import { fcRuns } from "./support/fcRuns.ts"

const ok = <A, E>(result: Result.Result<A, E>): A => {
  assertSuccess(result, result.pipe(Result.getSuccess, O.getOrThrow))
  return result.success
}

const refused = <A, E>(result: Result.Result<A, E>): E => {
  assertFailure(result, result.pipe(Result.getFailure, O.getOrThrow))
  return result.failure
}

const decodeFailure = (text: string): GitmodulesParseError => refused(Gitmodules.parseResult(text))

const decodeErrorOf = (text: string): GitmodulesDecodeError =>
  pipe(decodeFailure(text), O.liftPredicate(GitmodulesDecodeError.is), O.getOrThrow)

const parseErrorOf = (text: string): GitConfigParseError =>
  pipe(decodeFailure(text), O.liftPredicate(GitConfigParseError.is), O.getOrThrow)

const REAL_WORLD = `# vendored reference repos
[submodule ".repos/effect"]
	path = .repos/effect
	url = https://github.com/Effect-TS/effect.git
	shallow = true
	branch = main
[submodule "docs"]
	path = vendor/docs
	url = ../docs.git
	update = none
	ignore = dirty
	fetchRecurseSubmodules = on-demand
`

describe("Gitmodules", () => {
  describe("decode", () => {
    it("invalid field diagnostics preserve JSON quoting and control-character escaping", () => {
      const error = decodeErrorOf('[submodule "a"]\npath=p\nurl=u\nignore="bad\\"\\\\\\t\\n\\b"\n')
      assert.strictEqual(error.reason, "InvalidValue")
      assert.strictEqual(error.field, "ignore")
      assert.strictEqual(error.value, 'bad"\\\t\n\b')
      assert.strictEqual(error.message, 'submodule "a": invalid value "bad\\"\\\\\\t\\n\\b" for ignore')
    })

    it("quoted submodule headers require separators and accept space, tab and empty names", () => {
      for (const separator of [" ", "\t"]) {
        for (const name of ["a", ""]) {
          const modules = ok(Gitmodules.parseResult(`[submodule${separator}"${name}"]\npath=p\nurl=u\n`))
          assert.strictEqual(modules.entries[0]?.name, name)
          assert.strictEqual(modules.entries[0]?.path, "p")
        }
      }
      for (const name of ["a", ""]) {
        const error = parseErrorOf(`[submodule"${name}"]\npath=p\nurl=u\n`)
        assert.strictEqual(error.diagnostics[0]?.code, "InvalidSectionHeader")
      }
    })

    it("terminal CR shallow values decode as booleans and retain the config line ending", () => {
      for (const [value, expected] of [
        ["0", false],
        ["1", true]
      ] as const) {
        const text = `[submodule "a"]\npath=p\nurl=u\nshallow=${value}\r`
        assert.strictEqual(ok(Gitmodules.parseResult(text)).entries[0]?.shallow, expected)
        assert.strictEqual(ok(GitConfig.parseResult(text)).stringify(), text)
      }
    })

    it("decodes a real-world document into typed entries, in order", () => {
      const modules = ok(Gitmodules.parseResult(REAL_WORLD))
      assert.lengthOf(modules.entries, 2)
      assert.deepStrictEqual(
        modules.entries[0],
        GitmodulesEntry.make({
          name: ".repos/effect",
          path: ".repos/effect",
          url: "https://github.com/Effect-TS/effect.git",
          shallow: true,
          branch: "main"
        })
      )
      assert.deepStrictEqual(
        modules.entries[1],
        GitmodulesEntry.make({
          name: "docs",
          path: "vendor/docs",
          url: "../docs.git",
          update: "none",
          ignore: "dirty",
          fetchRecurseSubmodules: "on-demand"
        })
      )
    })

    it("absent optional fields are ABSENT keys, not undefined values", () => {
      const modules = ok(Gitmodules.parseResult('[submodule "a"]\n\tpath = a\n\turl = u\n'))
      const entry = modules.entries[0]
      assertDefined(entry)
      assert.notProperty(entry, "branch")
      assert.notProperty(entry, "shallow")
    })

    it("git's boolean vocabulary decodes for shallow, including the bare shorthand", () => {
      const cases: ReadonlyArray<readonly [string, boolean]> = [
        ["shallow = true", true],
        ["shallow = YES", true],
        ["shallow = on", true],
        ["shallow = 1", true],
        ["shallow", true],
        ["shallow = false", false],
        ["shallow = no", false],
        ["shallow = off", false],
        ["shallow = 0", false],
        ["shallow =", false]
      ]
      for (const [line, expected] of cases) {
        const modules = ok(Gitmodules.parseResult(`[submodule "a"]\n\tpath = a\n\turl = u\n\t${line}\n`))
        assert.strictEqual(modules.entries[0]?.shallow, expected, line)
      }
    })

    it("fetchRecurseSubmodules decodes booleans and on-demand", () => {
      const text = (value: string): string =>
        `[submodule "a"]\n\tpath = a\n\turl = u\n\tfetchRecurseSubmodules = ${value}\n`
      assert.strictEqual(ok(Gitmodules.parseResult(text("true"))).entries[0]?.fetchRecurseSubmodules, true)
      assert.strictEqual(ok(Gitmodules.parseResult(text("on-demand"))).entries[0]?.fetchRecurseSubmodules, "on-demand")
      assert.strictEqual(ok(Gitmodules.parseResult(text("false"))).entries[0]?.fetchRecurseSubmodules, false)
    })

    it("duplicate sections for one name merge with last-wins", () => {
      const modules = ok(
        Gitmodules.parseResult('[submodule "a"]\n\tpath = first\n\turl = u\n[submodule "a"]\n\tpath = second\n')
      )
      assert.lengthOf(modules.entries, 1)
      assert.strictEqual(modules.entries[0]?.path, "second")
    })

    it("submodule names are case-sensitive — Alpha and alpha are distinct", () => {
      const modules = ok(
        Gitmodules.parseResult(
          '[submodule "Alpha"]\n\tpath = a\n\turl = u\n[submodule "alpha"]\n\tpath = b\n\turl = v\n'
        )
      )
      assert.lengthOf(modules.entries, 2)
    })

    it("a section without a subsection is not a submodule entry", () => {
      const modules = ok(Gitmodules.parseResult("[submodule]\n\tpath = a\n"))
      assertTrue(A.isReadonlyArrayEmpty(modules.entries))
    })

    it("missing path and missing url fail typed, naming the entry", () => {
      const noPath = decodeErrorOf('[submodule "a"]\n\turl = u\n')
      assert.strictEqual(noPath.reason, "MissingPath")
      assert.strictEqual(noPath.submodule, "a")
      const noUrl = decodeErrorOf('[submodule "a"]\n\tpath = p\n')
      assert.strictEqual(noUrl.reason, "MissingUrl")
    })

    it("an undecodable ignore or shallow value fails typed with the offending value", () => {
      const badIgnore = decodeErrorOf('[submodule "a"]\n\tpath = p\n\turl = u\n\tignore = bogus\n')
      assert.strictEqual(badIgnore.reason, "InvalidValue")
      assert.strictEqual(badIgnore.field, "ignore")
      assert.strictEqual(badIgnore.value, "bogus")
      const badShallow = decodeErrorOf('[submodule "a"]\n\tpath = p\n\turl = u\n\tshallow = maybe\n')
      assert.strictEqual(badShallow.reason, "InvalidValue")
    })

    it("malformed git-config text surfaces the underlying parse error", () => {
      assertTrue(GitConfigParseError.is(decodeFailure('[submodule "unclosed\n')))
    })

    it.effect(
      "the Effect form derives from parseResult behind its span",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | GitmodulesParseError> {
        const modules = yield* Gitmodules.parse(REAL_WORLD)
        assert.lengthOf(modules.entries, 2)
        const error = yield* Effect.flip(Gitmodules.parse('[submodule "a"]\n\turl = u\n'))
        assertTrue(GitmodulesDecodeError.is(error))
      })
    )
  })

  describe("FromString codec", () => {
    it.effect(
      "decodes text and re-encodes the canonical document",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | GitmodulesParseError> {
        const modules = yield* S.decodeEffect(Gitmodules.FromString)(REAL_WORLD)
        assert.lengthOf(modules.entries, 2)
        const encoded = yield* S.encodeUnknownEffect(Gitmodules.FromString)(modules)
        const again = yield* S.decodeEffect(Gitmodules.FromString)(encoded)
        assert.deepStrictEqual(again, modules, "a decode of the canonical rendering agrees with the original decode")
      })
    )

    it.effect(
      "a malformed document fails schema decode",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | GitmodulesParseError> {
        const exit = yield* Effect.exit(S.decodeEffect(Gitmodules.FromString)('[submodule "a"]\n'))
        assertExitFailure(exit, exit.pipe(Exit.getCause, O.getOrThrow))
      })
    )
  })

  describe("stringify", () => {
    it("renders the canonical document with quoting where needed", () => {
      const modules = Gitmodules.make({
        entries: [
          GitmodulesEntry.make({
            name: "with space",
            path: "a path",
            branch: "release # 1",
            url: "https://example.com/r.git",
            shallow: false
          })
        ]
      })
      assert.strictEqual(
        modules.stringify(),
        '[submodule "with space"]\n\tpath = a path\n\turl = https://example.com/r.git\n\tbranch = "release # 1"\n\tshallow = false\n',
        "internal whitespace needs no quoting in git-config; a comment character does"
      )
    })

    it("renders nothing for zero entries", () => {
      assert.strictEqual(Gitmodules.make({ entries: [] }).stringify(), "")
    })

    it("a hand-built entry name with a newline is refused at construction — render cannot emit a broken document", () => {
      for (const name of ['"]\nurl = evil\n[x "', "cr\rbad", "nul\0bad"]) {
        assert.throws(
          () => GitmodulesEntry.make({ name, path: "p", url: "u" }),
          undefined,
          undefined,
          "the subsection grammar escapes only quote and backslash, so make refuses [\\n\\r\\0] as GitConfig.addSection does"
        )
      }
    })
  })

  describe("entry-level mutations compile to surgical GitConfig edits", () => {
    const doc = ok(GitConfig.parseResult(REAL_WORLD))

    it("setUrl rewrites only the url value — comments and formatting survive", () => {
      const edited = ok(Gitmodules.setUrl(doc, ".repos/effect", "https://github.com/effect-ts/effect.git"))
      assert.strictEqual(
        edited.stringify(),
        Str.replace("https://github.com/Effect-TS/effect.git", "https://github.com/effect-ts/effect.git")(REAL_WORLD)
      )
      assert.isTrue(
        Str.startsWith("# vendored reference repos\n")(edited.stringify()),
        "the leading comment is untouched: the edit was surgical"
      )
    })

    it("setBranch sets, and unsets when omitted", () => {
      const set = ok(Gitmodules.setBranch(doc, "docs", "v2"))
      assert.include(set.stringify(), "\tbranch = v2\n")
      const unset = ok(Gitmodules.setBranch(set, "docs"))
      assert.notInclude(unset.stringify(), "branch = v2")
    })

    it("setShallow writes booleans as git spells them", () => {
      const edited = ok(Gitmodules.setShallow(doc, "docs", true))
      assert.include(edited.stringify(), "\tshallow = true\n")
    })

    it("setPath rewrites the path in place", () => {
      const edited = ok(Gitmodules.setPath(doc, "docs", "vendor/docs2"))
      assert.include(edited.stringify(), "\tpath = vendor/docs2\n")
      assert.notInclude(edited.stringify(), "\tpath = vendor/docs\n\turl")
    })

    it("add appends a canonical section and the document re-decodes with the new entry", () => {
      const entry = GitmodulesEntry.make({
        name: "new",
        path: "vendor/new",
        url: "https://example.com/new.git",
        shallow: true,
        fetchRecurseSubmodules: "on-demand"
      })
      const edited = ok(Gitmodules.add(doc, entry))
      const decoded = ok(Gitmodules.fromConfigResult(edited))
      assert.lengthOf(decoded.entries, 3)
      assert.deepStrictEqual(decoded.entries[2], entry)
      assert.isTrue(Str.startsWith(REAL_WORLD)(edited.stringify()), "the pre-existing text is untouched")
    })

    it("remove deletes the named section only", () => {
      const edited = ok(Gitmodules.remove(doc, "docs"))
      const decoded = ok(Gitmodules.fromConfigResult(edited))
      assert.lengthOf(decoded.entries, 1)
      assert.strictEqual(decoded.entries[0]?.name, ".repos/effect")
    })

    it("remove of an unknown name fails typed", () => {
      assert.strictEqual(refused(Gitmodules.remove(doc, "nope")).reason, "MissingSection")
    })

    it("rename rewrites the header and leaves the body bytes alone", () => {
      const edited = ok(Gitmodules.rename(doc, "docs", "documentation"))
      assert.include(edited.stringify(), '[submodule "documentation"]\n\tpath = vendor/docs\n')
      const decoded = ok(Gitmodules.fromConfigResult(edited))
      assert.strictEqual(decoded.entries[1]?.name, "documentation")
      assert.strictEqual(decoded.entries[1]?.path, "vendor/docs")
    })
  })

  describe("schema-derived round trip", () => {
    it.effect.prop(
      "every schema-generated GitmodulesEntry survives encode then decode",
      [Arbitrary.schema(GitmodulesEntry)],
      Effect.fnUntraced(function* ([entry]): Effect.fn.Return<void, S.SchemaError> {
        const encoded = yield* S.encodeEffect(GitmodulesEntry)(entry)
        const decoded = yield* S.decodeEffect(GitmodulesEntry)(encoded)
        assert.deepStrictEqual(decoded, entry)
      }),
      { arbitrary: fcRuns(50) }
    )
  })

  describe("JSON Schema export", () => {
    it("GitmodulesEntry exports its name pattern", () => {
      const document = S.toJsonSchemaDocument(GitmodulesEntry)
      assert.nestedPropertyVal(
        document,
        "definitions.@beep/git/GitmodulesEntry.properties.name.pattern",
        String.raw`^[^\n\r\0]*$`
      )
    })
  })
})

describe("Gitmodules round-1 codec regressions", () => {
  it.effect(
    "NUL-containing field values fail construction, typed decode and codec encode",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | GitmodulesParseError> {
      for (const field of ["path", "url", "branch", "update"]) {
        const fields = { name: "a", path: "p", url: "u", [field]: "bad\0value" }
        assert.throws(() => GitmodulesEntry.make(fields), /Schema validation failed/, field)
        const decoded = yield* Effect.exit(S.decodeEffect(GitmodulesEntry)(fields))
        assertExitFailure(decoded, decoded.pipe(Exit.getCause, O.getOrThrow))
        const encoded = yield* Effect.exit(S.encodeUnknownEffect(Gitmodules.FromString)({ entries: [fields] }))
        assertExitFailure(encoded, encoded.pipe(Exit.getCause, O.getOrThrow))
      }
    })
  )

  it.effect(
    "NUL-free escaped fields round-trip and absent optionals stay absent",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | GitmodulesParseError> {
      const value = ' spaced\t"quoted" \\ slash\nline '
      const modules = Gitmodules.make({
        entries: [
          GitmodulesEntry.make({ name: "a", path: value, url: value, branch: value, update: value }),
          GitmodulesEntry.make({ name: "b", path: "p", url: "u" })
        ]
      })
      const encoded = yield* S.encodeEffect(Gitmodules.FromString)(modules)
      const decoded = yield* S.decodeEffect(Gitmodules.FromString)(encoded)
      assert.deepStrictEqual(decoded, modules)
      const second = decoded.entries[1]
      assertDefined(second)
      assert.notProperty(second, "branch")
      assert.notProperty(second, "update")
    })
  )

  it.effect(
    "duplicate typed names fail construction, decoding and encoding",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | GitmodulesParseError> {
      const entries = [
        GitmodulesEntry.make({ name: "a", path: "first", url: "u" }),
        GitmodulesEntry.make({ name: "a", path: "second", url: "v" })
      ]
      assert.throws(() => Gitmodules.make({ entries }))
      const decoded = yield* Effect.exit(S.decodeEffect(Gitmodules)({ entries }))
      assertExitFailure(decoded, decoded.pipe(Exit.getCause, O.getOrThrow))
      const encoded = yield* Effect.exit(S.encodeUnknownEffect(Gitmodules.FromString)({ entries }))
      assertExitFailure(encoded, encoded.pipe(Exit.getCause, O.getOrThrow))
    })
  )

  it.effect(
    "case-distinct typed names retain order and all fields on round-trip",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | GitmodulesParseError> {
      const modules = Gitmodules.make({
        entries: [
          GitmodulesEntry.make({ name: "Alpha", path: "first", url: "u" }),
          GitmodulesEntry.make({ name: "alpha", path: "second", url: "v" })
        ]
      })
      const text = yield* S.encodeEffect(Gitmodules.FromString)(modules)
      const value1 = yield* S.decodeEffect(Gitmodules.FromString)(text)
      assert.deepStrictEqual(value1, modules)
    })
  )

  it("dotted names lowercase before last-wins merging with quoted names", () => {
    const modules = ok(
      Gitmodules.parseResult(
        '[submodule.AlPhA]\npath=first\nurl=u\n[submodule "alpha"]\npath=second\n[submodule "Alpha"]\npath=third\nurl=v\n'
      )
    )
    assert.deepStrictEqual(modules.entries, [
      GitmodulesEntry.make({ name: "alpha", path: "second", url: "u" }),
      GitmodulesEntry.make({ name: "Alpha", path: "third", url: "v" })
    ])
    assert.deepStrictEqual(ok(Gitmodules.parseResult(modules.stringify())), modules)
  })

  it("both boolean fields accept Git integer syntax, word aliases and bare keys", () => {
    const cases: ReadonlyArray<readonly [string | undefined, boolean]> = [
      [undefined, true],
      ["", false],
      ["TRUE", true],
      ["YES", true],
      ["on", true],
      ["false", false],
      ["NO", false],
      ["off", false],
      ["2", true],
      ["-1", true],
      ["+1", true],
      ["0x10", true],
      ["0X10", true],
      ["-0x10", true],
      ["+0x10", true],
      ["00", false],
      ["+00", false],
      ["010", true],
      ["0", false],
      ["-0", false],
      ["1k", true],
      ["1M", true],
      ["1g", true],
      ["0K", false],
      ["-2g", true],
      ["2147483647", true],
      ["-2147483648", true],
      ['" \t2"', true]
    ]
    for (const field of ["shallow", "fetchRecurseSubmodules"] as const) {
      for (const [value, expected] of cases) {
        const line = P.isString(value) ? `${field}=${value}` : field
        const modules = ok(Gitmodules.parseResult(`[submodule "a"]\npath=p\nurl=u\n${line}\n`))
        assert.strictEqual(modules.entries[0]?.[field], expected, line)
        assert.deepStrictEqual(ok(Gitmodules.parseResult(modules.stringify())), modules, line)
      }
    }
  })

  it("both boolean fields reject malformed numbers and signed 32-bit overflow", () => {
    for (const field of ["shallow", "fetchRecurseSubmodules"]) {
      for (const value of [
        "08",
        "0x",
        "1.0",
        "1e2",
        "1_0",
        "2junk",
        "1kb",
        "2147483648",
        "-2147483649",
        "2g",
        '"2 "'
      ]) {
        const error = decodeErrorOf(`[submodule "a"]\npath=p\nurl=u\n${field}=${value}\n`)
        assert.strictEqual(error.reason, "InvalidValue")
        assert.strictEqual(error.field, field)
      }
    }
  })

  it("the ignore schema and decoder share every accepted case-folded policy", () => {
    for (const [ignore, written] of [
      ["all", "ALL"],
      ["dirty", "DIRTY"],
      ["untracked", "UNTRACKED"],
      ["none", "NONE"]
    ] as const) {
      const modules = ok(Gitmodules.parseResult(`[submodule "a"]\npath=p\nurl=u\nignore=${written}\n`))
      assert.strictEqual(modules.entries[0]?.ignore, ignore)
      assert.deepStrictEqual(modules.entries[0], GitmodulesEntry.make({ name: "a", path: "p", url: "u", ignore }))
    }
  })
})

describe("Gitmodules setters, data-last", () => {
  const text = '[submodule "lib"]\n\tpath = lib\n\turl = ../lib.git\n'

  it("pipes a document through the fixed-arity setters", () => {
    const edited = ok(pipe(ok(GitConfig.parseResult(text)), Gitmodules.setUrl("lib", "../new.git")))
    assertSome(edited.get({ section: "submodule", subsection: "lib", key: "url" }), "../new.git")
  })

  it("dispatches the optional setters on a GitConfig subject, so omitting the value still removes it", () => {
    const config = ok(GitConfig.parseResult(text))
    const withBranch = ok(pipe(config, Gitmodules.setBranch("lib", "main")))
    assertSome(withBranch.get({ section: "submodule", subsection: "lib", key: "branch" }), "main")
    const cleared = ok(Gitmodules.setBranch(withBranch, "lib"))
    assertNone(cleared.get({ section: "submodule", subsection: "lib", key: "branch" }))
    const piped = ok(pipe(withBranch, Gitmodules.setBranch("lib")))
    assertNone(piped.get({ section: "submodule", subsection: "lib", key: "branch" }))
  })
})
