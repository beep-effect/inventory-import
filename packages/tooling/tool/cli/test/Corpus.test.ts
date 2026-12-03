/**
 * The corpus reader of goals/documents-graph, step 1: a fixture for each rule of the reader, each built so the rule
 * would fail it if the reader were wrong (a link in a code span, in a fence and in an indented block; a missing
 * target; an anchor; an external link; frontmatter that is a scalar, a list, invalid YAML, unclosed, or absent), and
 * `docs graph` run on a small repository, printing its counts and its two lists and failing nothing.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertFalse, assertSome, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Clock from "effect/Clock"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type { PlatformError } from "effect/PlatformError"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { render } from "../src/Report.schema.ts"
import {
  bodyOf,
  documentOf,
  frontmatterOf,
  graphOf,
  knownOf,
  targetOf,
  typeOf
} from "../src/commands/Docs/Corpus.rules.ts"
import type { Document } from "../src/commands/Docs/Corpus.schema.ts"
import { Edge, FieldTarget, Frontmatter, LinkTarget } from "../src/commands/Docs/Corpus.schema.ts"
import { CorpusLive } from "../src/commands/Docs/Corpus.service.ts"
import { DocumentIdentifier, identifierCases, linkFields } from "../src/commands/Docs/DocumentType.schema.ts"
import { resolveIdentifier } from "../src/commands/Docs/FieldLinks.rules.ts"
import { docsGraph, graphFindings, graphSentence } from "../src/commands/Docs/Graph.task.ts"
import { readBody, writtenLinks } from "../src/commands/Docs/Markdown.rules.ts"
import { inTree, onMain, printed } from "./support/tree.ts"

/** The destinations a body writes, each with its line, as `line destination`. */
const linksIn = (text: string): ReadonlyArray<string> =>
  A.map(writtenLinks(bodyOf(text)), (link) => `${link.line} ${link.destination}`)

/**
 * The printed lines with the YAML parser's own reason replaced: its words are the `yaml` package's, not ours, and an
 * upgrade may change them (SF-7: exact refusal words only where ours). That a reason is there is still checked.
 */
const ourWords = (lines: ReadonlyArray<string>): ReadonlyArray<string> =>
  A.map(lines, (line) =>
    Str.replace(
      /^(out: {3}frontmatter is no YAML mapping {2}\S+ {2})(?!not a mapping: ).+$/,
      "$1<the parser's reason>"
    )(line)
  )

const known = knownOf(["docs/a.md", "docs/sub/b.md", "goals/forms/SPEC.md", "packages/x/src/x.ts", "README.md"])

/** What a destination written in `docs/a.md` resolves to. */
const fromA = (destination: string): LinkTarget => targetOf({ from: "docs/a.md", destination, known })

describe("the corpus reader, a body's links", () => {
  it("takes an inline link, an image and an autolink, each with the line its destination is on", () => {
    expect(
      linksIn(
        "---\ntype: Note\n---\n\n# Title\n\nSee [b](sub/b.md), ![shot](shot.webp)\nand <https://example.com/x>.\n"
      )
    ).toEqual(["7 sub/b.md", "7 shot.webp", "8 https://example.com/x"])
  })

  it("takes no link inside a code span, on one line or across the lines of a paragraph", () => {
    expect(linksIn("A `[ui](ui.md)` span, a ``[two](two.md)`` span, and [kept](kept.md).\n")).toEqual(["1 kept.md"])
    expect(linksIn("A span `that runs\n[on](on.md) to here` and [kept](kept.md).\n")).toEqual(["2 kept.md"])
  })

  it("reads a run of backticks no run as long closes as itself", () => {
    expect(linksIn("One ` alone, then [kept](kept.md).\n")).toEqual(["1 kept.md"])
  })

  it("takes no link inside a fenced block of backticks or tildes, and an unclosed fence runs to the end", () => {
    expect(linksIn("```md\n[in](in.md)\n```\n\n[out](out.md)\n")).toEqual(["5 out.md"])
    expect(linksIn("~~~\n[in](in.md)\n```\n[still](still.md)\n~~~\n[out](out.md)\n")).toEqual(["6 out.md"])
    expect(linksIn("[before](before.md)\n\n````\n[in](in.md)\n")).toEqual(["1 before.md"])
  })

  it("takes no link inside an indented block, and does take one in a list item's indented paragraph", () => {
    expect(linksIn("Text.\n\n    [in](in.md)\n\n[out](out.md)\n")).toEqual(["5 out.md"])
    expect(linksIn("- An item\n\n    [kept](kept.md), the item's second paragraph\n")).toEqual(["3 kept.md"])
    expect(linksIn("- An item\n\n        [in](in.md), code in the item\n")).toEqual([])
    expect(linksIn("- An item\n\nA paragraph after the list.\n\n    [in](in.md)\n")).toEqual([])
  })

  it("takes no link a backslash escapes, and none inside an HTML comment", () => {
    expect(linksIn("\\[not](a.md) <!-- [hidden](h.md) --> [kept](kept.md)\n")).toEqual(["1 kept.md"])
  })

  it("opens no code span on a backtick a backslash escapes", () => {
    expect(linksIn("\\`[a](a.md)`\n")).toEqual(["1 a.md"])
  })

  it("reads a link's destination and title past, so an address in them is no link of its own", () => {
    expect(linksIn('[a](x.md "see [b](y.md)") [s](<https://e.com>) [m](<mailto:a@b.com>)\n')).toEqual([
      "1 x.md",
      "1 https://e.com",
      "1 mailto:a@b.com"
    ])
    expect(linksIn('[a](x.md "<https://e.com>")\n')).toEqual(["1 x.md"])
  })

  it("takes no link whose text holds a link, but takes an image in a link and a link in an image", () => {
    expect(linksIn("[a [b](c.md)](d.md)\n")).toEqual(["1 c.md"])
    expect(linksIn("[a [b][l]](x.md)\n\n[l]: y.md\n")).toEqual(["3 y.md"])
    expect(linksIn("[![shot](s.png)](x.md)\n")).toEqual(["1 x.md", "1 s.png"])
    expect(linksIn("![a [b](c.md)](d.png)\n")).toEqual(["1 d.png", "1 c.md"])
  })

  it("takes no link whose title is never closed, nor one whose angle-bracket destination runs past its line", () => {
    expect(linksIn('[a](x.md "open)\n')).toEqual([])
    expect(linksIn("[a](<x\ny.md>)\n")).toEqual([])
  })

  it("reads on after an HTML comment closed on the line that opens it", () => {
    expect(linksIn("<!-- note -->\n[after](after.md)\n")).toEqual(["2 after.md"])
  })

  it("ends a comment opened inside a quote when the quote ends", () => {
    expect(linksIn("> <!-- open\n\n[after](after.md)\n")).toEqual(["3 after.md"])
  })

  it("counts a tab as reaching the next multiple of four columns, so a tab after a blank line opens code", () => {
    expect(linksIn("Text.\n\n\t[in](in.md)\n")).toEqual([])
  })

  it("reads a destination in angle brackets, with a title, and with its escapes undone", () => {
    expect(linksIn('[a](<with space.md>) [b](b.md "Title") [c](c\\_d.md)\n')).toEqual([
      "1 with space.md",
      "1 b.md",
      "1 c_d.md"
    ])
  })

  it("takes no link whose parentheses do not close, or hold more than a destination and a title", () => {
    expect(linksIn('[a](open.md and no close\n\n[b](b.md extra words) [c](c.md "Title" more)\n')).toEqual([])
  })

  it("takes a link whose text runs across two lines, at the line its destination is on", () => {
    expect(linksIn("Read [the\nbrief](BRIEF.md) first.\n")).toEqual(["2 BRIEF.md"])
  })

  it("reads a title in single quotes or parentheses, and brackets and parentheses nested in a link", () => {
    expect(linksIn("[a](a.md 'Title') [b](b.md (Title)) [c [d] e](x_(1).md)\n")).toEqual([
      "1 a.md",
      "1 b.md",
      "1 x_(1).md"
    ])
  })

  it("reads a line indented four columns with no blank line before it as the paragraph's, not as code", () => {
    expect(linksIn("Text.\n    [x](x.md)\n")).toEqual(["2 x.md"])
  })

  it("reads a heading and a table row as blocks of their own, so a code span cannot run into one", () => {
    expect(linksIn("A ` tick\n# Head [h](h.md) `\n")).toEqual(["2 h.md"])
    expect(linksIn("| a ` |\n| [t](t.md) ` |\n")).toEqual(["2 t.md"])
  })

  it("takes an autolink from a block that has no bracket, and an e-mail address as CommonMark does", () => {
    expect(linksIn("See <https://only.example>\n")).toEqual(["1 https://only.example"])
    expect(linksIn("<a@b.com> <https://x.y/z>\n")).toEqual(["1 mailto:a@b.com", "1 https://x.y/z"])
  })

  it("closes a fence only with a run as long or longer, of its own character, with nothing after it", () => {
    expect(linksIn("````\n```\n[in](in.md)\n````\n[out](out.md)\n")).toEqual(["5 out.md"])
    expect(linksIn("```\n[in](in.md)\n``` not a close\n[still](still.md)\n```\n[out](out.md)\n")).toEqual(["6 out.md"])
  })

  it("opens no fence on a backtick run with a backtick after it, nor on one indented four columns in a paragraph", () => {
    expect(linksIn("``` a`b\n[x](x.md)\n")).toEqual(["2 x.md"])
    expect(linksIn("Para\n    ```\n[x](x.md)\n")).toEqual(["3 x.md"])
  })

  it("reads code inside a block quote as code: a fence of tildes or backticks, and an indented block", () => {
    expect(linksIn("> ~~~\n> [l](quote-tilde.md)\n> ~~~\n\n[out](out.md)\n")).toEqual(["5 out.md"])
    expect(linksIn("> ```md\n> [l](quote-ticks.md)\n> ```\n")).toEqual([])
    expect(linksIn("> quote\n>\n>     [x](quote-indented.md)\n")).toEqual([])
    expect(linksIn("> > ~~~\n> > [deep](deep.md)\n> > ~~~\n")).toEqual([])
  })

  it("takes a link in a quote's prose, ends a quoted fence with its quote, and keeps a quote marker inside a fence as code", () => {
    expect(linksIn("> A [quoted](quoted.md) link\n")).toEqual(["1 quoted.md"])
    expect(linksIn("> ```\n> [in](in.md)\n\n[out](out.md)\n")).toEqual(["4 out.md"])
    expect(linksIn("```\n> [in](in.md)\n```\n")).toEqual([])
    expect(linksIn("> A paragraph\n    [lazy](lazy.md) goes on without its marker\n")).toEqual(["2 lazy.md"])
  })

  it("takes no link inside an HTML comment that runs across blank lines, and reads on after its -->", () => {
    expect(linksIn("<!-- note\n\n[l](commented-out.md)\n\n-->\n\n[after](after.md)\n")).toEqual(["7 after.md"])
    expect(linksIn("> <!--\n>\n> [l](quoted-comment.md)\n> -->\n")).toEqual([])
  })

  it("reads a comment left open inside a paragraph to the end of that paragraph only", () => {
    expect(linksIn("Text <!-- [h](h.md)\n\n[kept](kept.md)\n")).toEqual(["3 kept.md"])
  })

  it("takes a reference link in each of its three forms, at the line of its definition, the first definition winning", () => {
    expect(linksIn('[x][r], [r][] and [r]\n\n[r]: ref.md "Title"\n')).toEqual(["3 ref.md", "3 ref.md", "3 ref.md"])
    expect(linksIn("[X][Some  Label]\n\n[some label]: <a b.md>\n")).toEqual(["3 a b.md"])
    expect(linksIn("[r]\n\n[r]: one.md\n[r]: two.md\n")).toEqual(["3 one.md"])
  })

  it("takes no reference link whose label has no definition, and none inside code", () => {
    expect(linksIn("[x][nope] and [alone]\n")).toEqual([])
    expect(linksIn("`[r]`\n\n```\n[s]: s.md\n```\n\n[s]\n")).toEqual([])
  })

  it.live(
    "reads a long paragraph in time that grows with its length, not with its square",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      // 40,000 links on as many lines, and 40,000 unclosed brackets and backticks: read a line at a time, as once, each
      // took seconds; read once, each takes milliseconds. The bound is far above either, so a loaded machine passes.
      const links = A.join(
        A.makeBy(40_000, (index) => `word [l](f${index}.md) more`),
        "\n"
      )
      const unclosed = A.join(
        A.makeBy(40_000, () => "a `` b ["),
        " "
      )
      // And 40,000 parentheses opened after a link's text and never closed, 40,000 reference links, and 20,000
      // brackets one inside the next, which read with no bound on their depth would run the stack out.
      const opened = Str.repeat(40_000)("[a](")
      const references = `[l]: x.md\n\n${Str.repeat(40_000)("[l][] ")}`
      const nested = `${Str.repeat(20_000)("[a ")}[b](c.md)${Str.repeat(20_000)("](d.md)")}`
      const started = yield* Clock.currentTimeMillis
      expect(A.length(linksIn(links))).toBe(40_000)
      expect(linksIn(unclosed)).toEqual([])
      expect(linksIn(opened)).toEqual([])
      expect(A.length(linksIn(references))).toBe(40_000)
      expect(A.length(linksIn(nested))).toBe(1)
      const ended = yield* Clock.currentTimeMillis
      expect(ended - started).toBeLessThan(2_000)
    })
  )

  it("reads a body whose lines end in CR LF, and a file that opens with a byte-order mark", () => {
    expect(linksIn("---\r\ntype: Note\r\n---\r\n\r\n[a](a.md)\r\n")).toEqual(["5 a.md"])
    expect(linksIn("Text.\r\n\r\n    [in](in.md)\r\n")).toEqual([])
    expect(linksIn(`${String.fromCharCode(0xfeff)}---\ntype: Note\n---\n[a](a.md)\n`)).toEqual(["4 a.md"])
  })
})

describe("the corpus reader, a link resolved", () => {
  it("finds a document of the corpus, from the file's folder or from the root", () => {
    expect(fromA("sub/b.md")).toEqual(LinkTarget.cases.Document.make({ path: "docs/sub/b.md", anchor: O.none() }))
    expect(fromA("../goals/forms/SPEC.md")).toEqual(
      LinkTarget.cases.Document.make({ path: "goals/forms/SPEC.md", anchor: O.none() })
    )
    expect(fromA("/goals/forms/SPEC.md")).toEqual(
      LinkTarget.cases.Document.make({ path: "goals/forms/SPEC.md", anchor: O.none() })
    )
  })

  it("keeps an anchor apart from its target, and reads an anchor alone as the document itself", () => {
    expect(fromA("sub/b.md#a-part")).toEqual(
      LinkTarget.cases.Document.make({ path: "docs/sub/b.md", anchor: O.some("a-part") })
    )
    expect(fromA("#here")).toEqual(LinkTarget.cases.Document.make({ path: "docs/a.md", anchor: O.some("here") }))
    expect(fromA("sub/b.md#")).toEqual(LinkTarget.cases.Document.make({ path: "docs/sub/b.md", anchor: O.none() }))
  })

  it("finds a file written with its spaces escaped, and leaves a query out of the path", () => {
    const spaced = knownOf(["docs/a.md", "docs/My File.md"])
    expect(targetOf({ from: "docs/a.md", destination: "My%20File.md", known: spaced })).toEqual(
      LinkTarget.cases.Document.make({ path: "docs/My File.md", anchor: O.none() })
    )
    expect(fromA("sub/b.md?plain=1#L3")).toEqual(
      LinkTarget.cases.Document.make({ path: "docs/sub/b.md", anchor: O.some("L3") })
    )
  })

  it("finds the repository's root, written from the root or climbed to, as a folder that is there", () => {
    expect(fromA("../")).toEqual(LinkTarget.cases.File.make({ path: ".", anchor: O.none() }))
    expect(fromA("..")).toEqual(LinkTarget.cases.File.make({ path: ".", anchor: O.none() }))
    expect(fromA("/")).toEqual(LinkTarget.cases.File.make({ path: ".", anchor: O.none() }))
    expect(fromA("./")).toEqual(LinkTarget.cases.File.make({ path: "docs", anchor: O.none() }))
  })

  it("finds a file or folder that is no document", () => {
    expect(fromA("../packages/x/src/x.ts")).toEqual(
      LinkTarget.cases.File.make({ path: "packages/x/src/x.ts", anchor: O.none() })
    )
    expect(fromA("../packages/x/")).toEqual(LinkTarget.cases.File.make({ path: "packages/x", anchor: O.none() }))
    expect(fromA("../README.md")).toEqual(LinkTarget.cases.File.make({ path: "README.md", anchor: O.none() }))
  })

  it("names a target that is not there, and one that climbs out of the repository, as missing", () => {
    expect(fromA("gone.md")).toEqual(LinkTarget.cases.Missing.make({ path: "docs/gone.md", anchor: O.none() }))
    expect(fromA("sub/b.md/../../c.md#x")).toEqual(
      LinkTarget.cases.Missing.make({ path: "docs/c.md", anchor: O.some("x") })
    )
    expect(fromA("../../outside.md")).toEqual(
      LinkTarget.cases.Missing.make({ path: "../../outside.md", anchor: O.none() })
    )
  })

  it("reads an address with a scheme as outside the repository", () => {
    expect(fromA("https://example.com/a.md")).toEqual(
      LinkTarget.cases.External.make({ url: "https://example.com/a.md" })
    )
    expect(fromA("mailto:someone@example.com")).toEqual(
      LinkTarget.cases.External.make({ url: "mailto:someone@example.com" })
    )
  })

  it("reads an address from // (a host, the page's scheme) as outside the repository", () => {
    expect(fromA("//example.com/a")).toEqual(LinkTarget.cases.External.make({ url: "//example.com/a" }))
  })
})

describe("the corpus reader, a document's frontmatter", () => {
  it("reads a mapping with the line of each top-level key, a list and a quoted colon included", () => {
    const read = frontmatterOf('---\ntype: Decision\ntitle: "A: b"\ntags:\n  - one\n  - two\n---\n\nBody.\n')
    expect(read).toEqual(
      Frontmatter.cases.Mapping.make({
        fields: { type: "Decision", title: "A: b", tags: ["one", "two"] },
        itemLines: { tags: [5, 6] },
        keys: { type: 2, title: 3, tags: 4 }
      })
    )
  })

  it("reads a file that does not open with --- as having none", () => {
    expect(frontmatterOf("# Title\n\n---\ntype: Note\n---\n")).toEqual(Frontmatter.cases.Absent.make({}))
  })

  it("reads a block that is one value, a list or nothing as no mapping", () => {
    expect(frontmatterOf("---\njust words\n---\n")).toEqual(
      Frontmatter.cases.NotMapping.make({ line: 2, holds: "scalar" })
    )
    expect(frontmatterOf("---\n- one\n- two\n---\n")).toEqual(
      Frontmatter.cases.NotMapping.make({ line: 2, holds: "list" })
    )
    expect(frontmatterOf("---\n---\n")).toEqual(Frontmatter.cases.NotMapping.make({ line: 2, holds: "empty" }))
  })

  it("finds a block whose fences have white space after them, and refuses it at the fence: OKF 0.3 asks for ---", () => {
    const loose = "the --- on this line has white space after it, and a frontmatter fence is a line that is exactly ---"
    expect(frontmatterOf("---  \ntype: Note\n---\t\n[a](a.md)\n")).toEqual(
      Frontmatter.cases.Unparsed.make({ line: 1, reason: loose })
    )
    expect(frontmatterOf("---\ntype: Note\n--- \n")).toEqual(
      Frontmatter.cases.Unparsed.make({ line: 3, reason: loose })
    )
    expect(frontmatterOf("\uFEFF---\ntype: Note\n---\n")).toEqual(
      Frontmatter.cases.Mapping.make({ fields: { type: "Note" }, itemLines: {}, keys: { type: 2 } })
    )
    expect(linksIn("---  \ntype: Note\n---\t\n[a](a.md)\n")).toEqual(["4 a.md"])
  })

  it("reads a body's ATX headings outside code, each with its level, its words and its line", () => {
    const { headings } = readBody(
      bodyOf(
        "---\ntype: Log\n---\n# Log #\n\n## 2026-12-03\n\n```md\n## in a fence\n```\n\n    ## indented code\n\n" +
          "###### six#\n####### seven is text\n#no space is text\n  ### closed ###   \n#\n"
      )
    )
    expect(A.map(headings, (heading) => `${heading.line} ${heading.level} ${heading.text}`)).toEqual([
      "4 1 Log",
      "6 2 2026-12-03",
      "14 6 six#",
      "17 3 closed",
      "18 1 "
    ])
  })

  it("reads a paragraph of many setext headings in one pass, each at its line, with no stack to run out of", () => {
    const many = 60_000
    const { headings } = readBody(
      bodyOf(
        A.join(
          A.makeBy(many, (index) => `h${index}\n${index % 2 === 0 ? "===" : "---"}`),
          "\n"
        )
      )
    )
    expect(headings).toHaveLength(many)
    expect(A.map(A.take(headings, 3), (heading) => `${heading.line} ${heading.level} ${heading.text}`)).toEqual([
      "1 1 h0",
      "3 2 h1",
      "5 1 h2"
    ])
  })

  it("reads a heading inside a list item, ATX or setext, as the item's and not the body's", () => {
    const { headings } = readBody(bodyOf("* entry\n\n  ## nested\n\n## 2026-06-01\n\n- item\n\n  Nested\n  ===\n"))
    expect(A.map(headings, (heading) => `${heading.line} ${heading.level} ${heading.text}`)).toEqual(["5 2 2026-06-01"])
  })

  it("names a mapping the parser cannot give values for with the parser's reason, not as empty", () => {
    const ten = (item: string): string =>
      `[${A.join(
        A.makeBy(10, () => item),
        ", "
      )}]`
    const read = frontmatterOf(`---\na: &a ${ten("x")}\nb: &b ${ten("*a")}\nc: &c ${ten("*b")}\n---\n`)
    expect(Frontmatter.guards.Unparsed(read) && read.line).toBe(2)
    expect(Frontmatter.guards.Unparsed(read) && read.reason).not.toBe("")
  })

  it("reads a type that is not text, or holds no words, as none", () => {
    expect(typeOf(frontmatterOf("---\ntype: 5\n---\n"))).toEqual(O.none())
    expect(typeOf(frontmatterOf('---\ntype: ""\n---\n'))).toEqual(O.none())
    expect(typeOf(frontmatterOf("---\ntype: '  '\n---\n"))).toEqual(O.none())
    expect(typeOf(frontmatterOf("---\ntype: Note\n---\n"))).toEqual(O.some("Note"))
  })

  it("names a block that is no mapping at the line its value is on", () => {
    expect(frontmatterOf("---\n\n\njust words\n---\n")).toEqual(
      Frontmatter.cases.NotMapping.make({ line: 4, holds: "scalar" })
    )
  })

  it("names a key that is not text, at its line, and reads the block no further", () => {
    expect(frontmatterOf("---\n? [a, b]\n: c\ntype: Note\n---\n")).toEqual(
      Frontmatter.cases.Unparsed.make({ line: 2, reason: "the key on this line is a list, not text" })
    )
    expect(frontmatterOf("---\ntype: Note\n1: x\n---\n")).toEqual(
      Frontmatter.cases.Unparsed.make({ line: 3, reason: "the key on this line is a number, not text" })
    )
  })

  it("reads lines that end in CR LF, and a block after a byte-order mark", () => {
    expect(frontmatterOf("---\r\ntype: Note\r\n---\r\n")).toEqual(
      Frontmatter.cases.Mapping.make({ fields: { type: "Note" }, itemLines: {}, keys: { type: 2 } })
    )
    expect(frontmatterOf(`${String.fromCharCode(0xfeff)}---\ntype: Note\n---\n`)).toEqual(
      Frontmatter.cases.Mapping.make({ fields: { type: "Note" }, itemLines: {}, keys: { type: 2 } })
    )
  })

  it("names the line and the parser's reason for a block that is no YAML", () => {
    const read = frontmatterOf("---\ntype: Decisions\ndescription: one: two\n---\n")
    expect(Frontmatter.guards.Unparsed(read) && read.line).toBe(3)
    expect(Frontmatter.guards.Unparsed(read) && read.reason).not.toBe("")
    const twice = frontmatterOf("---\ntype: A\ntype: B\n---\n")
    expect(Frontmatter.guards.Unparsed(twice) && twice.line).toBe(3)
  })

  it("names a block that is never closed, at its first line, and reads the whole file as the body", () => {
    expect(frontmatterOf("---\ntype: Note\n\n[a](a.md)\n")).toEqual(
      Frontmatter.cases.Unparsed.make({ line: 1, reason: "the block opened on this line is never closed by ---" })
    )
    expect(linksIn("---\ntype: Note\n\n[a](a.md)\n")).toEqual(["4 a.md"])
  })
})

describe("the corpus reader, the graph", () => {
  const read = (input: { readonly path: string; readonly text: string }): ReadonlyArray<Document> =>
    A.fromOption(documentOf({ ...input, known }))

  it("keeps the kind, the packet and the first cell in the identity of a target", () => {
    const packets = ["fallow", "merge-conflicts", "repository-acceptance"]
    const ids = A.flatMap(packets, (slug) => [
      { value: `goals/${slug}`, path: `goals/${slug}/SPEC.md`, type: "Goal" },
      { value: `explorations/${slug}`, path: `explorations/${slug}/README.md`, type: "Exploration" }
    ])
    const decisions = A.map(["merge-conflicts", "observability"], (packet) => {
      const value = `explorations/${packet}/decisions/2026-11-29-packet-home`
      return { value, path: `${value}.md`, type: "Decision" }
    })
    const files = A.append(A.appendAll(ids, decisions), {
      value: "goals/forms",
      path: "goals/forms/SPEC.md",
      type: "Goal"
    })
    const plan = "goals/forms/PLAN.md"
    const documents = A.appendAll(
      A.flatMap(files, ({ path, type }) => read({ path, text: `---\ntype: ${type}\n---\n` })),
      read({
        path: plan,
        text: "---\ntype: Plan\n---\n# 8\n| # | Status |\n| --- | --- |\n| 7. The kit form | todo |\n| 0 | todo |\n| 7a. Another step | todo |\n"
      })
    )
    const byPath = graphOf({ documents, unread: [] }).documents
    const targets = ["Goal", "Exploration", "Decision", "Step"]
    const resolve = (value: string) => resolveIdentifier({ value, byPath, targets })
    for (const { value, path } of files)
      expect(resolve(value)).toEqual(FieldTarget.cases.Resolved.make({ path, part: O.none(), line: O.none() }))
    expect(resolve("goals/forms#7")).toEqual(
      FieldTarget.cases.Resolved.make({ path: plan, part: O.some("7"), line: O.some(7) })
    )
    expect(resolve("goals/forms#0")).toEqual(
      FieldTarget.cases.Resolved.make({ path: plan, part: O.some("0"), line: O.some(8) })
    )
    expect(resolve("goals/forms#8")).toEqual(
      FieldTarget.cases.Missing.make({
        reason: "goal exists but has no step 8 in goals/forms/PLAN.md"
      })
    )
    expect(resolve("decisions/missing")).toEqual(
      FieldTarget.cases.Missing.make({
        reason: "no such decision at decisions/missing.md"
      })
    )
  })

  it("decodes and encodes the identifier kinds and validates decision file placement", () => {
    const cases = [
      ["terms/goal", identifierCases.Term.make({ slug: "goal" })],
      ["goals/forms", identifierCases.Goal.make({ slug: "forms" })],
      ["explorations/forms", identifierCases.Exploration.make({ slug: "forms" })],
      ["goals/forms#7", identifierCases.Step.make({ slug: "forms", number: "7" })],
      [
        "goals/g/decisions/a#one",
        identifierCases.Decision.make({ decision: "goals/g/decisions/a", part: O.some("one") })
      ]
    ] as const
    for (const [written, id] of cases) {
      assertSome(S.decodeOption(DocumentIdentifier)(written), id)
      assertSome(S.encodeOption(DocumentIdentifier)(id), written)
    }
    assertFalse(
      S.is(DocumentIdentifier)({
        ...identifierCases.Decision.make({ decision: "decisions/example", part: O.none() }),
        decision: "hello"
      })
    )
    const paths = [
      "decisions/other/a",
      "explorations/x/sub/decisions/a",
      "explorations/x/decisions/a",
      "goals/g/decisions/archive/a",
      "decisions/index"
    ]
    const documents = A.flatMap(paths, (id) => read({ path: id + ".md", text: "---\ntype: Decision\n---\n" }))
    const byPath = graphOf({ documents, unread: [] }).documents
    expect(
      A.map(paths, (value) => FieldTarget.guards.Resolved(resolveIdentifier({ value, byPath, targets: ["Decision"] })))
    ).toEqual([false, false, true, false, false])
    const edge = Edge.cases.Field.make({
      from: "docs/a.md",
      field: "goals",
      written: "g",
      line: 2,
      target: FieldTarget.cases.Missing.make({ reason: "gone" })
    })
    assertFalse(S.is(Edge)({ ...edge, field: "banana" }))
  })

  it("indexes only the first numbered status table and refuses competing rows", () => {
    const header = "| # | Status |\n| --- | --- |"
    const code = "~~~md\n" + header + "\n| 98 | todo |\n~~~"
    const plan = "goals/g/PLAN.md"
    const text = A.join(
      [
        "---",
        "type: Plan",
        "---",
        code,
        "| Layer | Status |",
        "| --- | --- |",
        "| 91 | todo |",
        "",
        header,
        "| 1 | todo |",
        "| 2 | todo |",
        "| 2 | done |",
        "",
        header,
        "| 1 | done |",
        "| 90 | todo |",
        "",
        code
      ],
      "\n"
    )
    const documents = [
      ...read({ path: plan, text }),
      ...read({ path: "goals/g/SPEC.md", text: "---\ntype: Goal\n---\n" })
    ]
    const byPath = graphOf({ documents, unread: [] }).documents
    const resolve = (number: string) => resolveIdentifier({ value: "goals/g#" + number, byPath, targets: ["Step"] })
    expect(resolve("1")).toEqual(FieldTarget.cases.Resolved.make({ path: plan, line: O.some(15), part: O.some("1") }))
    expect(resolve("2")).toEqual(
      FieldTarget.cases.Ambiguous.make({ reason: "step 2 occurs on lines 16, 17 in goals/g/PLAN.md" })
    )
    for (const n of ["90", "91", "98"]) assertTrue(FieldTarget.guards.Missing(resolve(n)))
  })

  it("keeps the destination and named part of each written field", () => {
    const files = [
      ["goals/g/SPEC.md", "Goal", "from: explorations/e"],
      ["explorations/e/README.md", "Exploration", "goals: [g]"],
      ["decisions/a.md", "Decision", "supersedes: [decisions/b#one clause]"],
      ["decisions/b.md", "Decision", "superseded_by: [decisions/a]"]
    ] as const
    const documents = A.flatMap(files, ([path, type, fields]) =>
      read({ path, text: `---\ntype: ${type}\n${fields}\n---\n` })
    )
    const edges = A.filter(graphOf({ documents, unread: [] }).edges, Edge.guards.Field)
    expect(edges).toHaveLength(4)
    expect(A.map(edges, ({ field, written, target }) => [field, written, target])).toEqual(
      expect.arrayContaining(
        A.map(
          [
            ["from", "explorations/e", "explorations/e/README.md", O.none<string>()],
            ["goals", "g", "goals/g/SPEC.md", O.none<string>()],
            ["supersedes", "decisions/b#one clause", "decisions/b.md", O.some("one clause")],
            ["superseded_by", "decisions/a", "decisions/a.md", O.none<string>()]
          ] as const,
          ([field, written, path, part]) => [
            field,
            written,
            FieldTarget.cases.Resolved.make({ path, part, line: O.none() })
          ]
        )
      )
    )
  })

  it("declares each link kind, target, inverse and published mapping", () => {
    expect(
      A.map(linkFields, (field) => [field.name, field.kind, field.targets, field.inverse, field.property])
    ).toEqual([
      ["from", "opened-from", ["Exploration"], "goals", O.some("prov:wasDerivedFrom")],
      ["about", "about", ["Goal", "Exploration"], "subject of", O.none()],
      ["carriedFrom", "carried-from", ["Goal"], "continued by", O.some("prov:wasDerivedFrom")],
      ["goals", "goals", ["Goal"], "opened-from", O.none()],
      ["supersedes", "supersedes", ["Decision"], "superseded_by", O.some("dcterms:replaces")],
      ["superseded_by", "superseded_by", ["Decision"], "supersedes", O.none()],
      ["confirms", "confirms", ["Decision"], "confirmed_by", O.none()],
      ["broader", "broader", ["Term"], "narrower", O.some("skos:broader")],
      ["decides", "decides", ["Goal", "Step", "Exploration"], "decided_by", O.none()],
      ["terms", "uses-term", ["Term"], "used-by", O.none()]
    ])
  })

  it("reads a document's type, leaves a path outside the four folders out, and makes an edge of a link to a document", () => {
    const documents = A.flatten([
      read({
        path: "docs/a.md",
        text: "---\ntype: Note\n---\n\nSee [b](sub/b.md#x), [code](../packages/x/src/x.ts), [gone](gone.md).\n"
      }),
      read({ path: "docs/sub/b.md", text: "No frontmatter, [back](../a.md).\n" }),
      read({ path: "README.md", text: "[a](docs/a.md)\n" })
    ])
    expect(A.map(documents, (document) => [document.path, document.folder, document.type])).toEqual([
      ["docs/a.md", "docs", O.some("Note")],
      ["docs/sub/b.md", "docs", O.none()]
    ])
    const graph = graphOf({ documents: A.reverse(documents), unread: [] })
    expect(HashMap.size(graph.documents)).toBe(2)
    expect(
      A.map(
        A.filter(graph.edges, Edge.guards.Body),
        (edge) =>
          `${edge.from}:${edge.line} -> ${edge.to}${O.getOrElse(
            O.map(edge.anchor, (anchor) => `#${anchor}`),
            () => ""
          )}`
      )
    ).toEqual(["docs/a.md:5 -> docs/sub/b.md#x", "docs/sub/b.md:1 -> docs/a.md"])
  })

  it("says one of a count as one: a document, a type, a link", () => {
    const graph = graphOf({
      documents: read({ path: "docs/a.md", text: "---\ntype: Upstream Note\n---\n[gone](gone.md)\n" }),
      unread: []
    })
    expect(A.map(graphFindings(graph), (finding) => graphSentence(finding).text)).toEqual([
      "docs graph  1 document in docs/, goals/, explorations/, decisions/ read as one corpus\n" +
        "docs graph  1 type, 0 of them of the sixteen a schema declares; 0 documents name none\n" +
        "    Upstream Note: 1 (no schema declares it)\n" +
        "docs graph  1 link outside code: 0 to a file or folder that is there (0 of them to a document), 1 to a path where nothing is, 0 outside the repository\n" +
        "docs graph  0 frontmatter blocks are no YAML mapping; 1 link names a path where nothing is",
      "  link to a path where nothing is  docs/a.md:4  gone.md"
    ])
  })
})

describe("docs graph", () => {
  const tree = {
    "docs/a.md":
      "---\ntype: Note\n---\n\nSee [b](../goals/g/SPEC.md), `[ui](ui.md)`, [data](data.yaml) and [gone](gone.md).\n",
    "docs/scalar.md": "---\njust words\n---\n",
    "docs/list.md": "---\n- a\n---\n",
    "docs/empty.md": "---\n---\n",
    "goals/g/SPEC.md": "---\ntype: Goal\n---\n\n[web](https://example.com) and [a](../../docs/a.md#top)\n",
    "explorations/e/DECISIONS.md": "---\ntype: Decisions\ndescription: one: two\n---\n",
    "decisions/2026-12-03-a.md": "---\ntype: Decision\n---\n\n```\n[x](x.md)\n```\n",
    "docs/b.md": "---\ntype: Note\n---\n",
    "docs/data.yaml": "type: Note\n",
    "packages/p/README.md": "[not read](nowhere.md)\n"
  }

  it.effect(
    "prints the counts and the two lists from what git would commit, and fails nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        tree,
        Effect.gen(function* () {
          yield* onMain()
          const corpus = yield* Layer.build(CorpusLive)
          return yield* Effect.provideContext(Effect.map(docsGraph(), render(graphSentence)), corpus)
        })
      )
      expect(report.failed).toBe(false)
      expect(ourWords(printed(report))).toEqual([
        "out: docs graph  8 documents in docs/, goals/, explorations/, decisions/ read as one corpus\n" +
          "docs graph  3 types, 3 of them of the sixteen a schema declares; 4 documents name none\n" +
          "    Note: 2\n" +
          "    Decision: 1\n" +
          "    Goal: 1\n" +
          "docs graph  5 links outside code: 3 to a file or folder that is there (2 of them to a document), 1 to a path where nothing is, 1 outside the repository\n" +
          "docs graph  4 frontmatter blocks are no YAML mapping; 1 link names a path where nothing is",
        "out:   frontmatter is no YAML mapping  docs/empty.md:2  not a mapping: it is empty",
        "out:   frontmatter is no YAML mapping  docs/list.md:2  not a mapping: YAML reads it as a list",
        "out:   frontmatter is no YAML mapping  docs/scalar.md:2  not a mapping: YAML reads it as one value",
        "out:   frontmatter is no YAML mapping  explorations/e/DECISIONS.md:3  <the parser's reason>",
        "out:   link to a path where nothing is  docs/a.md:5  gone.md"
      ])
    })
  )

  it.effect(
    "reads no file git ignores and none deleted from the working tree, and a link to a deleted one finds nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        { ...tree, ".gitignore": "docs/ignored.md\n", "docs/ignored.md": "---\ntype: Note\n---\n" },
        Effect.gen(function* () {
          yield* onMain()
          const repo = yield* Repo
          yield* repo.remove(repo.join(repo.root, "goals/g/SPEC.md"))
          yield* repo.write(repo.join(repo.root, "docs/new.md"), "---\ntype: Note\n---\n\n[spec](../goals/g/SPEC.md)\n")
          const corpus = yield* Layer.build(CorpusLive)
          return yield* Effect.provideContext(Effect.map(docsGraph(), render(graphSentence)), corpus)
        })
      )
      expect(A.drop(ourWords(printed(report)), 1)).toEqual([
        "out:   frontmatter is no YAML mapping  docs/empty.md:2  not a mapping: it is empty",
        "out:   frontmatter is no YAML mapping  docs/list.md:2  not a mapping: YAML reads it as a list",
        "out:   frontmatter is no YAML mapping  docs/scalar.md:2  not a mapping: YAML reads it as one value",
        "out:   frontmatter is no YAML mapping  explorations/e/DECISIONS.md:3  <the parser's reason>",
        "out:   link to a path where nothing is  docs/a.md:5  ../goals/g/SPEC.md",
        "out:   link to a path where nothing is  docs/a.md:5  gone.md",
        "out:   link to a path where nothing is  docs/new.md:5  ../goals/g/SPEC.md"
      ])
      expect(O.exists(A.head(printed(report)), Str.includes("  8 documents in"))).toBe(true)
    })
  )

  it.effect(
    "names a document git lists that cannot be read, a link to nothing or to a folder, and reads the others",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | PlatformError> {
      const report = yield* inTree(
        { ...tree, "docs/sub/x.txt": "x\n" },
        Effect.gen(function* () {
          const repo = yield* Repo
          const fs = yield* FileSystem.FileSystem
          yield* fs.symlink("nowhere.md", repo.join(repo.root, "docs/dangling.md"))
          yield* fs.symlink("sub", repo.join(repo.root, "docs/linkdir.md"))
          yield* onMain()
          const corpus = yield* Layer.build(CorpusLive)
          return yield* Effect.provideContext(Effect.map(docsGraph(), render(graphSentence)), corpus)
        })
      )
      expect(report.failed).toBe(false)
      const lines = printed(report)
      expect(O.exists(A.head(lines), Str.includes("  8 documents in"))).toBe(true)
      // The reason is the file system's words, not ours: that one is there is what is checked.
      expect(
        A.getSomes(
          A.map(lines, (line) =>
            O.flatMap(Str.match(/^out: {3}document could not be read {2}(\S+) {2}\S/)(line), (found) => A.get(found, 1))
          )
        )
      ).toEqual(["docs/dangling.md", "docs/linkdir.md"])
    })
  )
})
