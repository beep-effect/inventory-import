import { assert, describe, it, vi } from "@effect/vitest"
import * as A from "effect/Array"
import { identity } from "effect/Function"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import { parseBlocks } from "../src/internal/blockParser.ts"
import { rawHtmlConstruct } from "../src/internal/inlines/rawHtml.ts"

const withCleanup = <A>(args: { readonly run: () => A; readonly cleanup: () => void }): A => {
  const outcome = Result.try({ try: args.run, catch: identity })
  args.cleanup()
  return Result.getOrThrowWith(outcome, identity)
}

describe("raw HTML declaration missing-closer protection", () => {
  it("preserves invalid declaration prefixes with a distant closer without searching for it", () => {
    const parse = rawHtmlConstruct.parse
    let declarationCloserSearches = 0
    const spy = vi.spyOn(rawHtmlConstruct, "parse").mockImplementation((scanner) => {
      const hasAhead = scanner.hasAhead
      scanner.hasAhead = (closer) => {
        if (closer === ">") declarationCloserSearches += 1
        return hasAhead.call(scanner, closer)
      }
      return withCleanup({
        run: () => parse(scanner),
        cleanup: () => {
          scanner.hasAhead = hasAhead
        }
      })
    })
    withCleanup({
      run: () => {
        const source = `x ${Str.repeat(8000)("<!0")}>`
        const [paragraph] = parseBlocks(source).root.children
        assert.strictEqual(spy.mock.calls.length, 8000)
        assert.strictEqual(declarationCloserSearches, 0)
        assert.strictEqual(paragraph?.type, "paragraph")
        if (paragraph?.type !== "paragraph") return
        assert.strictEqual(paragraph.children.length, 1)
        const [text] = paragraph.children
        assert.strictEqual(text?.type, "text")
        assert.strictEqual(text?.type === "text" ? text.value : "", source)
        assert.strictEqual(text?.position.start.offset, 0)
        assert.strictEqual(text?.position.end.offset, source.length)
      },
      cleanup: () => {
        spy.mockRestore()
      }
    })
  })

  it("rejects repeated missing declaration closers before attempting the HTML regex", () => {
    const parse = rawHtmlConstruct.parse
    let matches = 0
    const spy = vi.spyOn(rawHtmlConstruct, "parse").mockImplementation((scanner) => {
      const match = scanner.match
      scanner.match = (pattern) => {
        matches += 1
        return match.call(scanner, pattern)
      }
      return withCleanup({
        run: () => parse(scanner),
        cleanup: () => {
          scanner.match = match
        }
      })
    })
    withCleanup({
      run: () => {
        parseBlocks(`x ${Str.repeat(8000)("<!A")}`)
        assert.strictEqual(spy.mock.calls.length, 8000)
        assert.strictEqual(matches, 0)
      },
      cleanup: () => {
        spy.mockRestore()
      }
    })
  })

  it.each([1, 8000, 16000, 32000])("preserves %i unterminated declarations as text", (count) => {
    const source = `x ${Str.repeat(count)("<!A")}`
    const [paragraph] = parseBlocks(source).root.children
    assert.strictEqual(paragraph?.type, "paragraph")
    if (paragraph?.type !== "paragraph") return
    assert.strictEqual(paragraph.children.length, 1)
    const [text] = paragraph.children
    assert.strictEqual(text?.type, "text")
    assert.strictEqual(text?.type === "text" ? text.value : "", source)
    assert.strictEqual(text?.position.start.offset, 0)
    assert.strictEqual(text?.position.end.offset, source.length)
  })

  it.each([
    "<!DOCTYPE html>",
    "<!A>",
    "<!alphabet payload>",
    "<!--comment-->",
    "<?pi?>",
    "<![CDATA[value]]>",
    "<span>"
  ])("continues to accept closed inline HTML %s", (html) => {
    const source = `x ${html} y`
    const [paragraph] = parseBlocks(source).root.children
    assert.strictEqual(paragraph?.type, "paragraph")
    if (paragraph?.type !== "paragraph") return
    assert.deepStrictEqual(
      A.map(paragraph.children, (node) => node.type),
      ["text", "html", "text"]
    )
    const node = paragraph.children[1]
    assert.strictEqual(node?.type === "html" ? node.value : "", html)
    assert.strictEqual(node?.position.start.offset, 2)
    assert.strictEqual(node?.position.end.offset, 2 + html.length)
  })

  it("accepts a declaration containing repeated openers once its closer exists", () => {
    const html = `<!A${Str.repeat(128)("<!A")}>`
    const [paragraph] = parseBlocks(`x ${html}`).root.children
    assert.strictEqual(paragraph?.type, "paragraph")
    if (paragraph?.type !== "paragraph") return
    const node = paragraph.children[1]
    assert.strictEqual(node?.type, "html")
    assert.strictEqual(node?.type === "html" ? node.value : "", html)
  })
})
