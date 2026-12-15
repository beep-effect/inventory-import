import { assert, describe, it } from "@effect/vitest"
import { assertDefined, assertFailure, assertSuccess, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import { GitConfig, GitConfigEditError, GitConfigParseError } from "@beep/git/GitConfig"

import { isValidKey, isValidSectionName } from "../src/internal/config.ts"

const ok = <A, E>(result: Result.Result<A, E>): A => {
  assertSuccess(result, Result.getOrThrow(result))
  return result.success
}

const refused = <A, E>(result: Result.Result<A, E>): E => {
  assertFailure(result, result.pipe(Result.getFailure, O.getOrThrow))
  return result.failure
}

const parse = (text: string): GitConfig => ok(GitConfig.parseResult(text))

const failure = (text: string): GitConfigParseError => refused(GitConfig.parseResult(text))

interface CorpusCase {
  readonly lookups: ReadonlyArray<
    readonly [section: string, subsection: string | undefined, key: string, expectedInOrder: ReadonlyArray<string>]
  >
  readonly name: string
  readonly text: string
}

const corpus: ReadonlyArray<CorpusCase> = [
  {
    name: "plain section and entry",
    text: "[core]\n\tbare = false\n",
    lookups: [["core", undefined, "bare", ["false"]]]
  },
  {
    name: "section and key names are case-insensitive",
    text: "[CoRe]\n\tBARE = false\n",
    lookups: [
      ["core", undefined, "bare", ["false"]],
      ["CORE", undefined, "Bare", ["false"]]
    ]
  },
  {
    name: "quoted subsection names are case-sensitive",
    text: '[submodule "Alpha"]\n\tpath = a\n',
    lookups: [
      ["submodule", "Alpha", "path", ["a"]],
      ["submodule", "alpha", "path", []]
    ]
  },
  {
    name: "deprecated dotted subsection lowercases before case-sensitive lookup",
    text: "[branch.Master]\n\tremote = origin\n",
    lookups: [
      ["branch", "master", "remote", ["origin"]],
      ["Branch", "MASTER", "remote", []]
    ]
  },
  {
    name: "dotted form splits at the FIRST dot",
    text: "[a.b.c]\n\tkey = v\n",
    lookups: [["a", "b.c", "key", ["v"]]]
  },
  {
    name: "bare key is boolean-true shorthand",
    text: "[feature]\n\tenabled\n",
    lookups: [["feature", undefined, "enabled", ["true"]]]
  },
  {
    name: "multi-valued key keeps every value in order",
    text: '[remote "origin"]\n\tfetch = +refs/heads/*:refs/remotes/origin/*\n\tfetch = +refs/tags/*:refs/tags/*\n',
    lookups: [["remote", "origin", "fetch", ["+refs/heads/*:refs/remotes/origin/*", "+refs/tags/*:refs/tags/*"]]]
  },
  {
    name: "duplicate sections merge for lookup, last wins for get",
    text: "[core]\n\tval = one\n[other]\n\tx = y\n[core]\n\tval = two\n",
    lookups: [["core", undefined, "val", ["one", "two"]]]
  },
  {
    name: "trailing comment after a value is not part of it",
    text: "[core]\n\teditor = vim # the one true editor\n",
    lookups: [["core", undefined, "editor", ["vim"]]]
  },
  {
    name: "semicolon comments too",
    text: "[core]\n\teditor = vim ; also this\n",
    lookups: [["core", undefined, "editor", ["vim"]]]
  },
  {
    name: "comment characters inside quotes are literal",
    text: '[alias]\n\tgraph = "log --oneline # not a comment"\n',
    lookups: [["alias", undefined, "graph", ["log --oneline # not a comment"]]]
  },
  {
    name: "unquoted internal whitespace is kept verbatim, trailing discarded",
    text: "[user]\n\tname = Ada   Lovelace   \n",
    lookups: [["user", undefined, "name", ["Ada   Lovelace"]]]
  },
  {
    name: "quoted trailing whitespace survives",
    text: '[user]\n\tname = "Ada "\n',
    lookups: [["user", undefined, "name", ["Ada "]]]
  },
  {
    name: "escape sequences decode",
    text: '[test]\n\tvalue = "a\\"b\\\\c\\td\\ne"\n',
    lookups: [["test", undefined, "value", ['a"b\\c\td\ne']]]
  },
  {
    name: "quote concatenation mixes quoted and unquoted runs",
    text: '[test]\n\tvalue = one" two "three\n',
    lookups: [["test", undefined, "value", ["one two three"]]]
  },
  {
    name: "backslash-newline continues a value",
    text: "[test]\n\tvalue = first\\\nsecond\n",
    lookups: [["test", undefined, "value", ["firstsecond"]]]
  },
  {
    name: "empty explicit value",
    text: "[test]\n\tvalue =\n",
    lookups: [["test", undefined, "value", [""]]]
  },
  {
    name: "empty quoted value",
    text: '[test]\n\tvalue = ""\n',
    lookups: [["test", undefined, "value", [""]]]
  },
  {
    name: "subsection with escaped quote and backslash",
    text: '[submodule "a\\"b\\\\c"]\n\tpath = p\n',
    lookups: [["submodule", 'a"b\\c', "path", ["p"]]]
  },
  {
    name: "blank lines and full-line comments everywhere",
    text: "# leading comment\n\n[core]\n\n\t; interior comment\n\tbare = false\n\n# trailing comment\n",
    lookups: [["core", undefined, "bare", ["false"]]]
  },
  {
    name: "header with trailing comment",
    text: "[core] # about this section\n\tbare = false\n",
    lookups: [["core", undefined, "bare", ["false"]]]
  },
  {
    name: "CRLF line endings",
    text: "[core]\r\n\tbare = false\r\n",
    lookups: [["core", undefined, "bare", ["false"]]]
  },
  {
    name: "no trailing newline at EOF",
    text: "[core]\n\tbare = false",
    lookups: [["core", undefined, "bare", ["false"]]]
  },
  {
    name: "key with digits and dashes after the first letter",
    text: "[test]\n\tkey-2-name = v\n",
    lookups: [["test", undefined, "key-2-name", ["v"]]]
  },
  {
    name: "a real .gitmodules shape",
    text: '[submodule ".repos/effect"]\n\tpath = .repos/effect\n\turl = https://github.com/Effect-TS/effect.git\n\tshallow = true\n',
    lookups: [
      ["submodule", ".repos/effect", "path", [".repos/effect"]],
      ["submodule", ".repos/effect", "url", ["https://github.com/Effect-TS/effect.git"]],
      ["submodule", ".repos/effect", "shallow", ["true"]]
    ]
  },
  {
    name: "spaces (not tabs) as entry indentation",
    text: "[core]\n    bare = false\n",
    lookups: [["core", undefined, "bare", ["false"]]]
  },
  {
    name: "value with equals signs",
    text: "[test]\n\tcmd = a=b=c\n",
    lookups: [["test", undefined, "cmd", ["a=b=c"]]]
  }
]

describe("GitConfig", () => {
  it("invalid-line diagnostics retain JSON quoting for quotes, backslashes and control characters", () => {
    for (const [character, quoted] of [
      ['"', '"\\""'],
      ["\\", '"\\\\"'],
      ["\b", '"\\b"'],
      ["\r", '"\\r"']
    ] as const) {
      const error = failure(`[core]\nkey${character}junk\n`)
      assert.strictEqual(error.diagnostics[0]?.code, "InvalidLine")
      assert.strictEqual(error.diagnostics[0]?.message, `unexpected character ${quoted} after variable name "key"`)
    }
  })

  it("quoted subsection headers require a space or tab separator, including empty subsections", () => {
    for (const separator of [" ", "\t"]) {
      for (const subsection of ["origin", ""]) {
        const text = `[remote${separator}"${subsection}"]\nurl=u\n`
        const doc = parse(text)
        assert.deepStrictEqual(doc.get({ section: "remote", subsection, key: "url" }), O.some("u"))
        assert.strictEqual(doc.stringify(), text)
      }
    }
    for (const text of ['[remote"origin"]\nurl=u\n', '[remote""]\nurl=u\n']) {
      assert.strictEqual(failure(text).diagnostics[0]?.code, "InvalidSectionHeader")
    }
  })

  it("empty dotted subsections share the quoted-empty address and retain lookup boundaries", () => {
    const text = '[remote.]\nurl=one\n[remote ""]\nurl=two\n[remote]\nurl=plain\n'
    const doc = parse(text)
    assert.strictEqual(doc.sections[0]?.subsection, "")
    assert.deepStrictEqual(doc.getAll({ section: "REMOTE", subsection: "", key: "URL" }), ["one", "two"])
    assert.deepStrictEqual(doc.get({ section: "remote", subsection: "", key: "url" }), O.some("two"))
    assert.deepStrictEqual(doc.getAll({ section: "remote", key: "url" }), ["plain"])
    assert.deepStrictEqual(doc.getAll({ section: "remote", subsection: "origin", key: "url" }), [])
    assert.strictEqual(doc.stringify(), text)
    assert.strictEqual(
      ok(doc.set({ section: "remote", subsection: "", key: "url", value: "new" })).stringify(),
      Str.replace("url=two", "url=new")(text)
    )
  })

  it("an EOF backslash outside quotes is dropped from the value and included in the replaced span", () => {
    for (const [raw, value] of [
      ["first\\", "first"],
      ['"first"\\', "first"],
      ["\\", ""],
      ["first \t\\", "first \t"]
    ] as const) {
      const text = `[core]\nkey = ${raw}`
      const doc = parse(text)
      assert.deepStrictEqual(doc.get({ section: "core", key: "key" }), O.some(value))
      assert.strictEqual(doc.stringify(), text)
      assert.strictEqual(ok(doc.set({ section: "core", key: "key", value: "new" })).stringify(), "[core]\nkey = new")
    }
  })

  it("EOF backslashes still reject open quotes and a following terminal CR", () => {
    assert.include(
      A.map(failure('[core]\nkey="first\\').diagnostics, (diagnostic) => diagnostic.code),
      "UnterminatedQuote"
    )
    assert.strictEqual(failure("[core]\nkey=first\\\r").diagnostics[0]?.code, "InvalidEscape")
  })

  it("terminal CR ends empty and nonempty values without entering the edit span", () => {
    for (const value of ["", "a"]) {
      const text = `[core]\nkey=${value}\r`
      const doc = parse(text)
      assert.deepStrictEqual(doc.get({ section: "core", key: "key" }), O.some(value))
      assert.strictEqual(doc.stringify(), text)
      const edited = ok(doc.set({ section: "core", key: "key", value: "new" }))
      assert.strictEqual(edited.stringify(), "[core]\nkey=new\r")
      assert.deepStrictEqual(parse(edited.stringify()).get({ section: "core", key: "key" }), O.some("new"))
    }
  })

  it("embedded CR and CRLF retain decoded values and surgical line endings", () => {
    for (const [raw, value, ending] of [
      ["a\rb", "a\rb", "\n"],
      ['"a\rb"', "a\rb", "\n"],
      ["a", "a", "\r\n"]
    ] as const) {
      const text = `[core]\nkey=${raw}${ending}`
      const doc = parse(text)
      assert.deepStrictEqual(doc.get({ section: "core", key: "key" }), O.some(value))
      assert.strictEqual(doc.stringify(), text)
      assert.strictEqual(
        ok(doc.set({ section: "core", key: "key", value: "new" })).stringify(),
        `[core]\nkey=new${ending}`
      )
    }
  })

  describe("conformance corpus: git-config edge cases parse, answer lookups and round-trip byte-for-byte", () => {
    it("the corpus walk found the expected number of cases", () => {
      assert.strictEqual(
        corpus.length,
        27,
        "an empty or shrunk corpus would green every loop below; adding a case updates this count"
      )
    })

    for (const c of corpus) {
      it(`parses and answers lookups: ${c.name}`, () => {
        const doc = parse(c.text)
        for (const [section, subsection, key, expected] of c.lookups) {
          assert.deepStrictEqual(
            doc.getAll({ section, subsection, key }),
            expected,
            `getAll(${section}, ${String(subsection)}, ${key})`
          )
        }
      })

      it(`round-trips byte-for-byte: ${c.name}`, () => {
        assert.strictEqual(parse(c.text).stringify(), c.text)
      })
    }
  })

  describe("parse", () => {
    it.effect(
      "the Effect form derives from parseResult behind its span",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitConfigParseError> {
        const doc = yield* GitConfig.parse("[core]\n\tbare = false\n")
        assert.deepStrictEqual(doc.get({ section: "core", key: "bare" }), O.some("false"))
        const error = yield* Effect.flip(GitConfig.parse("[unclosed\n"))
        assertTrue(GitConfigParseError.is(error))
      })
    )

    it("get is last-wins, getAll is in order", () => {
      const doc = parse("[a]\n\tk = one\n[a]\n\tk = two\n")
      assert.deepStrictEqual(doc.get({ section: "a", key: "k" }), O.some("two"))
      assert.deepStrictEqual(doc.getAll({ section: "a", key: "k" }), ["one", "two"])
    })

    it("a missing key answers Option.none", () => {
      const doc = parse("[a]\n\tk = v\n")
      assert.deepStrictEqual(doc.get({ section: "a", key: "other" }), O.none())
      assert.deepStrictEqual(doc.get({ section: "b", key: "k" }), O.none())
    })

    it("the entry model preserves the bare-key / explicit-value distinction", () => {
      const doc = parse("[f]\n\ton\n\toff = false\n")
      const section = doc.sections[0]
      assertDefined(section)
      const [bare] = section.entries
      assertDefined(bare)
      assert.strictEqual(bare.key, "on")
      assert.notProperty(bare, "value")
      assert.strictEqual(section?.entries[1]?.value, "false")
    })
  })

  describe("malformed input fails typed, never a defect", () => {
    it("unterminated quoted value", () => {
      const error = failure('[a]\n\tk = "unclosed\n')
      assert.strictEqual(error.diagnostics[0]?.code, "UnterminatedQuote")
      assert.strictEqual(error.diagnostics[0]?.line, 1)
    })

    it("unterminated subsection name", () => {
      const error = failure('[submodule "unclosed]\n')
      assert.strictEqual(error.diagnostics[0]?.code, "UnterminatedQuote")
    })

    it("unclosed section header", () => {
      const error = failure("[core\n\tbare = false\n")
      assert.strictEqual(error.diagnostics[0]?.code, "InvalidSectionHeader")
    })

    it("header with illegal name characters", () => {
      const error = failure("[co re]\n")
      assert.strictEqual(error.diagnostics[0]?.code, "InvalidSectionHeader")
    })

    it("variable before any section header", () => {
      const error = failure("bare = false\n[core]\n")
      assert.strictEqual(error.diagnostics[0]?.code, "InvalidLine")
    })

    it("variable name starting with a digit", () => {
      const error = failure("[a]\n\t1key = v\n")
      assert.strictEqual(error.diagnostics[0]?.code, "InvalidKey")
    })

    it("invalid escape sequence", () => {
      const error = failure("[a]\n\tk = a\\qb\n")
      assert.strictEqual(error.diagnostics[0]?.code, "InvalidEscape")
    })

    it("NUL byte", () => {
      const error = failure("[a]\n\tk = v\0\n")
      assert.strictEqual(error.diagnostics[0]?.code, "UnexpectedCharacter")
    })

    it("collects multiple diagnostics in one pass", () => {
      const error = failure("[bad\n[worse\n")
      assert.strictEqual(error.diagnostics.length, 2)
      assert.include(error.message, "and 1 more")
    })

    it("parseResult never throws on hostile input", () => {
      const hostile = [Str.repeat(10_000)('"'), Str.repeat(10_000)("["), `[a]\n${Str.repeat(5_000)("\tk = v\\\n")}x\n`]
      for (const text of hostile) {
        const result = GitConfig.parseResult(text)
        result.pipe(Result.isResult, assertTrue)
      }
    })
  })

  describe("includes are recognized but not resolved", () => {
    it("surfaces include and includeIf directives", () => {
      const doc = parse('[include]\n\tpath = ~/.gitconfig.local\n[includeIf "gitdir:~/work/"]\n\tpath = work.inc\n')
      const directives = doc.includeDirectives()
      assert.lengthOf(directives, 2)
      assert.strictEqual(directives[0]?.path, "~/.gitconfig.local")
      const [first] = directives
      assertDefined(first)
      assert.notProperty(first, "condition")
      assert.strictEqual(directives[1]?.path, "work.inc")
      assert.strictEqual(directives[1]?.condition, "gitdir:~/work/")
    })
  })

  describe("surgical edits", () => {
    it("set replaces the value in place, preserving comments and formatting", () => {
      const doc = parse("# top\n[core]\n\teditor = vim # keep me\n\tbare = false\n")
      const edited = ok(doc.set({ section: "core", key: "editor", value: "emacs" }))
      assert.strictEqual(edited.stringify(), "# top\n[core]\n\teditor = emacs # keep me\n\tbare = false\n")
    })

    it("set matches the key case-insensitively and preserves the raw spelling", () => {
      const doc = parse("[core]\n\tEditor = vim\n")
      const edited = ok(doc.set({ section: "CORE", key: "editor", value: "emacs" }))
      assert.strictEqual(edited.stringify(), "[core]\n\tEditor = emacs\n")
    })

    it("set on a bare boolean-true key inserts an explicit value", () => {
      const doc = parse("[feature]\n\tenabled\n")
      const edited = ok(doc.set({ section: "feature", key: "enabled", value: "false" }))
      assert.strictEqual(edited.stringify(), "[feature]\n\tenabled = false\n")
    })

    it("set replaces the LAST occurrence of a multi-valued key", () => {
      const doc = parse("[a]\n\tk = one\n\tk = two\n")
      const edited = ok(doc.set({ section: "a", key: "k", value: "three" }))
      assert.strictEqual(edited.stringify(), "[a]\n\tk = one\n\tk = three\n")
    })

    it("set appends to the section when the key is absent, matching its indentation", () => {
      const doc = parse("[core]\n    bare = false\n")
      const edited = ok(doc.set({ section: "core", key: "editor", value: "vim" }))
      assert.strictEqual(edited.stringify(), "[core]\n    bare = false\n    editor = vim\n")
    })

    it("set creates the section at EOF when none matches", () => {
      const doc = parse("[core]\n\tbare = false\n")
      const edited = ok(doc.set({ section: "submodule", subsection: "lib", key: "path", value: "lib" }))
      assert.strictEqual(edited.stringify(), '[core]\n\tbare = false\n[submodule "lib"]\n\tpath = lib\n')
    })

    it("set quotes values that need quoting", () => {
      const doc = parse("[a]\n\tk = v\n")
      assert.strictEqual(
        ok(doc.set({ section: "a", key: "k", value: "has # hash" })).stringify(),
        '[a]\n\tk = "has # hash"\n'
      )
      assert.strictEqual(
        ok(doc.set({ section: "a", key: "k", value: " padded " })).stringify(),
        '[a]\n\tk = " padded "\n'
      )
      assert.strictEqual(ok(doc.set({ section: "a", key: "k", value: "" })).stringify(), '[a]\n\tk = ""\n')
      assert.strictEqual(
        ok(doc.set({ section: "a", key: "k", value: "tab\there" })).stringify(),
        '[a]\n\tk = "tab\\there"\n'
      )
    })

    it("a written value round-trips through parse", () => {
      const hostile = ' spaced "quoted" \\slashed\ttabbed\nnewlined '
      const doc = ok(parse("").set({ section: "test", key: "value", value: hostile }))
      assert.deepStrictEqual(parse(doc.stringify()).get({ section: "test", key: "value" }), O.some(hostile))
    })

    it("append adds a second value after the last occurrence", () => {
      const doc = parse('[remote "origin"]\n\tfetch = one\n\turl = u\n')
      const edited = ok(doc.append({ section: "remote", subsection: "origin", key: "fetch", value: "two" }))
      assert.strictEqual(edited.stringify(), '[remote "origin"]\n\tfetch = one\n\tfetch = two\n\turl = u\n')
    })

    it("unset removes only the last occurrence", () => {
      const doc = parse("[a]\n\tk = one\n\tk = two\n\tother = x\n")
      const edited = ok(doc.unset({ section: "a", key: "k" }))
      assert.strictEqual(edited.stringify(), "[a]\n\tk = one\n\tother = x\n")
    })

    it("unsetAll removes every occurrence across duplicate sections", () => {
      const doc = parse("[a]\n\tk = one\n[a]\n\tk = two\n\tother = x\n")
      const edited = ok(doc.unsetAll({ section: "a", key: "k" }))
      assert.strictEqual(edited.stringify(), "[a]\n[a]\n\tother = x\n")
    })

    it("unset on a missing key or section fails typed", () => {
      const doc = parse("[a]\n\tk = v\n")
      const missingKey = doc.unset({ section: "a", key: "nope" })
      assert.strictEqual(refused(missingKey).reason, "MissingKey")
      const missingSection = doc.unset({ section: "b", key: "k" })
      assert.strictEqual(refused(missingSection).reason, "MissingSection")
    })

    it("addSection appends an empty section, quoting the subsection", () => {
      const doc = parse("[core]\n\tbare = false\n")
      const edited = ok(doc.addSection({ section: "submodule", subsection: 'we"ird\\name' }))
      assert.strictEqual(edited.stringify(), '[core]\n\tbare = false\n[submodule "we\\"ird\\\\name"]\n')
      assert.deepStrictEqual(parse(edited.stringify()).sections[1]?.subsection, 'we"ird\\name')
    })

    it("removeSection removes every matching section span, comments included", () => {
      const doc = parse("[a]\n\tk = 1\n[b]\n\t# doomed\n\tx = y\n[a]\n\tk = 2\n[b]\n\tz = w\n")
      const edited = ok(doc.removeSection({ section: "b" }))
      assert.strictEqual(edited.stringify(), "[a]\n\tk = 1\n[a]\n\tk = 2\n")
    })

    it("renameSection rewrites only the headers, bodies untouched", () => {
      const doc = parse('[submodule "old"]\n\tpath = p # keep\n[other]\n\tx = y\n[submodule "old"]\n\turl = u\n')
      const edited = ok(
        doc.renameSection({ section: "submodule", subsection: "old", newSection: "submodule", newSubsection: "new" })
      )
      assert.strictEqual(
        edited.stringify(),
        '[submodule "new"]\n\tpath = p # keep\n[other]\n\tx = y\n[submodule "new"]\n\turl = u\n'
      )
    })

    it("renaming a deprecated dotted section normalizes to the quoted form", () => {
      const doc = parse("[branch.master]\n\tremote = origin\n")
      const edited = ok(
        doc.renameSection({ section: "branch", subsection: "master", newSection: "branch", newSubsection: "main" })
      )
      assert.strictEqual(edited.stringify(), '[branch "main"]\n\tremote = origin\n')
    })

    it("a dotted section NAME is refused on every write — it could never round-trip", () => {
      const doc = parse("")
      for (const rejected of [
        doc.addSection({ section: "a.b" }),
        doc.set({ section: "x.y", key: "k", value: "v" }),
        doc.append({ section: "x.y", key: "k", value: "v" }),
        parse("[a]\n").renameSection({ section: "a", newSection: "a.b" })
      ]) {
        assert.strictEqual(
          refused(rejected).reason,
          "InvalidSectionName",
          "[a.b] re-parses as section a, subsection b: an address never matched again, so set appends forever"
        )
      }
      const edited = ok(doc.addSection({ section: "a", subsection: "b" }))
      assert.strictEqual(
        edited.stringify(),
        '[a "b"]\n',
        "the dotted address as (name, subsection) works and round-trips"
      )
      assert.deepStrictEqual(
        ok(edited.set({ section: "a", subsection: "b", key: "k", value: "v" })).get({
          section: "a",
          subsection: "b",
          key: "k"
        }),
        O.some("v")
      )
    })

    it("invalid names and values are refused typed", () => {
      const doc = parse("[a]\n\tk = v\n")
      const badSection = doc.set({ section: "no spaces", key: "k", value: "v" })
      assert.strictEqual(refused(badSection).reason, "InvalidSectionName")
      const badKey = doc.set({ section: "a", key: "1bad", value: "v" })
      assert.strictEqual(refused(badKey).reason, "InvalidKey")
      const badSub = doc.set({ section: "a", subsection: "line\nbreak", key: "k", value: "v" })
      assert.strictEqual(refused(badSub).reason, "InvalidSubsection")
      const badValue = doc.set({ section: "a", key: "k", value: "nul\0byte" })
      assert.strictEqual(refused(badValue).reason, "InvalidValue")
      assertTrue(GitConfigEditError.is(refused(badValue)))
    })

    it("a GitConfig cannot be made over text that does not scan", () => {
      assert.throws(() => GitConfig.make({ text: "[unclosed\n", sections: [] }))
    })
  })
})

describe("GitConfig round-3 value and insertion regressions", () => {
  it("append closes EOF backslashes and final LF or CRLF continuations before a new value", () => {
    for (const [ending, separator] of [
      ["\\", "\n\n"],
      ["\\\n", "\n"],
      ["\\\r\n", "\r\n"]
    ] as const) {
      for (const value of ["a", "a \t", ""]) {
        const text = `[core]\nx=${value}${ending}`
        const doc = parse(text)
        assert.deepStrictEqual(doc.getAll({ section: "core", key: "x" }), [value])
        const edited = ok(doc.append({ section: "core", key: "x", value: "b" }))
        assert.strictEqual(edited.stringify(), `${text}${separator}x = b\n`)
        assert.deepStrictEqual(parse(edited.stringify()).getAll({ section: "core", key: "x" }), [value, "b"])
        assert.strictEqual(doc.stringify(), text)
      }
    }
  })

  it("set and append create missing keys after open EOF values in existing and new sections", () => {
    for (const [ending, separator] of [
      ["\\", "\n\n"],
      ["\\\n", "\n"],
      ["\\\r\n", "\r\n"]
    ] as const) {
      const text = `[core]\nx=a \t${ending}`
      const doc = parse(text)
      for (const [section, subsection, content] of [
        ["core", undefined, "y = b\n"],
        ["remote", "origin", '[remote "origin"]\n\ty = b\n']
      ] as const) {
        for (const edit of [
          doc.set({ section, subsection, key: "y", value: "b" }),
          doc.append({ section, subsection, key: "y", value: "b" })
        ]) {
          const edited = ok(edit)
          assert.strictEqual(edited.stringify(), text + separator + content)
          const reparsed = parse(edited.stringify())
          assert.deepStrictEqual(reparsed.getAll({ section: "core", key: "x" }), ["a \t"])
          assert.deepStrictEqual(reparsed.get({ section, subsection, key: "y" }), O.some("b"))
        }
      }
    }
  })

  it("addSection closes open EOF values before the new header", () => {
    for (const [ending, separator] of [
      ["\\", "\n\n"],
      ["\\\n", "\n"],
      ["\\\r\n", "\r\n"]
    ] as const) {
      const text = `[core]\nx=a \t${ending}`
      const edited = ok(parse(text).addSection({ section: "remote", subsection: "origin" }))
      assert.strictEqual(edited.stringify(), `${text}${separator}[remote "origin"]\n`)
      const reparsed = parse(edited.stringify())
      assert.deepStrictEqual(reparsed.getAll({ section: "core", key: "x" }), ["a \t"])
      assert.strictEqual(reparsed.sections.length, 2)
      assert.strictEqual(reparsed.sections[1]?.name, "remote")
      assert.strictEqual(reparsed.sections[1]?.subsection, "origin")
    }
  })

  it("ordinary EOF formatting, paired backslashes and comment backslashes need no extra separator", () => {
    for (const [raw, value, separator] of [
      ["a", "a", "\n"],
      ["a\n", "a", ""],
      ["a\r\n", "a", ""],
      ["a\\\\", "a\\", "\n"],
      ["a\\\\\n", "a\\", ""],
      ["a # comment\\", "a", "\n"],
      ["a # comment\\\n", "a", ""]
    ] as const) {
      const text = `[core]\nx=${raw}`
      const doc = parse(text)
      const appended = ok(doc.append({ section: "core", key: "x", value: "b" }))
      assert.strictEqual(appended.stringify(), `${text}${separator}x = b\n`)
      assert.deepStrictEqual(appended.getAll({ section: "core", key: "x" }), [value, "b"])
      assert.strictEqual(
        ok(doc.set({ section: "core", key: "y", value: "b" })).stringify(),
        `${text}${separator}y = b\n`
      )
      assert.strictEqual(ok(doc.addSection({ section: "other" })).stringify(), `${text}${separator}[other]\n`)
    }
  })

  it("continuations commit preceding spaces and tabs and set removes their entire raw span", () => {
    for (const ending of ["\n", "\r\n"]) {
      for (const whitespace of [" ", "\t", " \t"]) {
        for (const tail of [ending, `# keep${ending}`, `; keep${ending}`, ` \t # keep${ending}`]) {
          const text = `[core]${ending}key=a${whitespace}\\${ending}${tail}`
          const doc = parse(text)
          assert.deepStrictEqual(doc.get({ section: "core", key: "key" }), O.some(`a${whitespace}`))
          assert.strictEqual(doc.stringify(), text)
          const edited = ok(doc.set({ section: "core", key: "key", value: "z" }))
          assert.strictEqual(edited.stringify(), `[core]${ending}key=z${tail}`)
          assert.deepStrictEqual(parse(edited.stringify()).get({ section: "core", key: "key" }), O.some("z"))
        }
      }
    }
    const ordinary = parse("[core]\nkey=a \t # keep\n")
    assert.deepStrictEqual(ordinary.get({ section: "core", key: "key" }), O.some("a"))
    assert.strictEqual(
      ok(ordinary.set({ section: "core", key: "key", value: "z" })).stringify(),
      "[core]\nkey=z \t # keep\n"
    )
  })

  it("empty quotes and initial continuations discard leading unquoted whitespace but retain quoted and escaped spaces", () => {
    for (const [raw, value] of [
      ['"" \tb', "b"],
      ["\\\n \tb", "b"],
      ["\\\r\n \tb", "b"],
      ['""\\\n \t"" \tb', "b"],
      ['"" \t', ""],
      ["\\\n \t", ""],
      ['" " b', "  b"],
      ['" "\\\n b', "  b"],
      ["\\t b", "\t b"]
    ] as const) {
      const text = `[core]\nkey=${raw}\n`
      const doc = parse(text)
      assert.deepStrictEqual(doc.get({ section: "core", key: "key" }), O.some(value))
      assert.strictEqual(doc.stringify(), text)
      const tail = Str.isEmpty(value) ? " \t\n" : "\n"
      const edited = ok(doc.set({ section: "core", key: "key", value: "z" }))
      assert.strictEqual(edited.stringify(), `[core]\nkey=z${tail}`)
      assert.deepStrictEqual(parse(edited.stringify()).get({ section: "core", key: "key" }), O.some("z"))
    }
  })
})

describe("GitConfig round-1 scanner regressions", () => {
  it("inline declarations have entry spans separate from the header", () => {
    for (const text of ["[CoRe]bare=false # keep\nother=v\n", "[CoRe] \tbare=false # keep\r\nother=v\r\n"]) {
      const doc = parse(text)
      assert.strictEqual(doc.stringify(), text)
      assert.deepStrictEqual(doc.get({ section: "core", key: "bare" }), O.some("false"))
      const entry = doc.sections[0]?.entries[0]
      assert.strictEqual(entry?.offset, pipe(text, Str.indexOf("]"), O.getOrThrow) + 1)
      assert.strictEqual(
        entry?.length,
        pipe(text, Str.indexOf("\n"), O.getOrThrow) + 1 - (pipe(text, Str.indexOf("]"), O.getOrThrow) + 1)
      )
      assert.strictEqual(
        ok(doc.set({ section: "core", key: "bare", value: "true" })).stringify(),
        Str.replace("false", "true")(text)
      )
      const newline = Str.includes("\r\n")(text) ? "\r\n" : "\n"
      assert.strictEqual(
        ok(doc.unset({ section: "core", key: "bare" })).stringify(),
        `[CoRe]${newline}other=v${newline}`
      )
      assert.strictEqual(
        ok(doc.unsetAll({ section: "core", key: "bare" })).stringify(),
        `[CoRe]${newline}other=v${newline}`
      )
    }
  })

  it("inline bare keys, continuations and EOF declarations support surgical edits", () => {
    const bare = parse("[core] bare # keep\nother=v\n")
    assert.deepStrictEqual(bare.get({ section: "core", key: "bare" }), O.some("true"))
    assert.strictEqual(
      ok(bare.set({ section: "core", key: "bare", value: "false" })).stringify(),
      "[core] bare = false # keep\nother=v\n"
    )
    assert.strictEqual(
      ok(bare.append({ section: "core", key: "bare", value: "false" })).stringify(),
      "[core] bare # keep\n bare = false\nother=v\n"
    )
    const continued = parse("[core] key=one\\\ntwo # keep\nother=v\n")
    assert.deepStrictEqual(continued.get({ section: "core", key: "key" }), O.some("onetwo"))
    assert.strictEqual(
      ok(continued.set({ section: "core", key: "key", value: "three" })).stringify(),
      "[core] key=three # keep\nother=v\n"
    )
    assert.strictEqual(ok(continued.unset({ section: "core", key: "key" })).stringify(), "[core]\nother=v\n")
    const eof = parse("[core]bare=false")
    assert.strictEqual(ok(eof.unset({ section: "core", key: "bare" })).stringify(), "[core]")
    assert.strictEqual(
      ok(eof.append({ section: "core", key: "bare", value: "true" })).stringify(),
      "[core]bare=false\nbare = true\n"
    )
    const repeated = parse("[core]bare=false\nbare=true\n[core]bare=false\n")
    assert.strictEqual(ok(repeated.unsetAll({ section: "core", key: "bare" })).stringify(), "[core]\n[core]\n")
  })

  it("dotted and quoted subsection cases merge only at their decoded names", () => {
    const text = '[branch.Master]\nremote=one\n[branch "master"]\nremote=two\n[branch "Master"]\nremote=three\n'
    const doc = parse(text)
    assert.strictEqual(doc.sections[0]?.subsection, "master")
    assert.deepStrictEqual(doc.getAll({ section: "branch", subsection: "master", key: "remote" }), ["one", "two"])
    assert.deepStrictEqual(doc.getAll({ section: "branch", subsection: "Master", key: "remote" }), ["three"])
    assert.deepStrictEqual(doc.getAll({ section: "branch", subsection: "MASTER", key: "remote" }), [])
    assert.strictEqual(doc.stringify(), text)
  })

  it("nonterminal carriage returns diagnose line, header and bare-key suffixes", () => {
    for (const text of ["[core]\n\rbad@line\n", "[core]\nbare\rjunk\n", "[core]\rjunk\n"]) {
      const error = failure(text)
      assert.strictEqual(error.diagnostics.length, 1)
      assert.strictEqual(
        error.diagnostics[0]?.code,
        Str.startsWith("[core]\r")(text) ? "InvalidSectionHeader" : "InvalidLine"
      )
    }
  })

  it("CRLF and allowed terminal CR boundaries retain their original text", () => {
    for (const text of ["[core]\r\nbare\r\n", "[core]\r", "[core]\nbare\r", "[core]\n\r"]) {
      assert.strictEqual(parse(text).stringify(), text)
    }
  })

  it("only the initial BOM is accepted, preserving absolute spans and edit bytes", () => {
    const text = "\uFEFF[core]bare=false\nother=v\n"
    const doc = parse(text)
    assert.strictEqual(doc.stringify(), text)
    assert.strictEqual(doc.sections[0]?.offset, 0)
    assert.strictEqual(doc.sections[0]?.entries[0]?.offset, 7)
    assert.strictEqual(doc.sections[0]?.entries[1]?.offset, pipe(text, Str.indexOf("other"), O.getOrThrow))
    assert.deepStrictEqual(doc.get({ section: "core", key: "bare" }), O.some("false"))
    assert.strictEqual(
      ok(doc.set({ section: "core", key: "bare", value: "true" })).stringify(),
      Str.replace("false", "true")(text)
    )
    assert.strictEqual(ok(doc.unset({ section: "core", key: "bare" })).stringify(), "\uFEFF[core]\nother=v\n")
    const bad = failure("\uFEFF[core]\n1bad=v\n")
    assert.strictEqual(bad.diagnostics[0]?.offset, 8)
    assert.strictEqual(bad.diagnostics[0]?.line, 1)
    assert.strictEqual(bad.diagnostics[0]?.character, 0)
    assert.strictEqual(failure("[core]\n\uFEFFbare=false\n").diagnostics[0]?.code, "InvalidKey")
    assert.strictEqual(failure("\uFEFF\uFEFF[core]\n").diagnostics[0]?.code, "InvalidKey")
  })

  it("schema-derived key and section guards retain their exact boundaries", () => {
    for (const key of ["a", "Z", "a0", "a--", "Key-2"]) assert.isTrue(isValidKey(key), key)
    for (const key of ["", "0a", "-a", "a.b", "a_", "a b", "é", "a\n", "a\nb", "a\0"])
      assert.isFalse(isValidKey(key), key)
    for (const name of ["a", "0", "-", ".", "a.b", "0-a.B"]) assert.isTrue(isValidSectionName(name), name)
    for (const name of ["", "a_b", "a b", "é", "a\n", "a\nb", "a\0"]) assert.isFalse(isValidSectionName(name), name)
    const doc = parse("[a]\nk=v\n")
    const keyError = doc.set({ section: "a", key: "a_", value: "v" })
    assert.strictEqual(refused(keyError).reason, "InvalidKey")
    const sectionError = doc.addSection({ section: "a_b" })
    assert.strictEqual(refused(sectionError).reason, "InvalidSectionName")
  })
})
