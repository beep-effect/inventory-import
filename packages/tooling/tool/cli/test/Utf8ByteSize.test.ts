/**
 * Exercises the UTF-8 byte-size law on Git-visible files with the real platform declarations.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Str from "effect/String"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import type { Line } from "../src/Report.schema.ts"
import { utf8ByteSize } from "../src/commands/Laws/Utf8ByteSize.check.ts"
import type { Tree } from "./support/tree.ts"
import { inGitTree } from "./support/tree.ts"
import { real } from "./support/typedLaw.ts"

const measure = Effect.fn("Utf8ByteSizeTest.measure")(function* (): Effect.fn.Return<
  ReadonlyArray<Line>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  yield* repo.run("ln", ["-s", real(repo, "node_modules"), repo.join(repo.root, "node_modules")])
  yield* repo.write(repo.join(repo.root, "src/New.ts"), 'export const bytes = Buffer.byteLength("new")\n')
  return yield* utf8ByteSize()
})

const measuredSize = 'export const size = new TextEncoder().encode("東京").byteLength\n'
const paths = (lines: ReadonlyArray<Line>) => A.map(A.drop(lines, 1), ({ text }) => Str.split("  ")(text)[0])

describe("laws utf8-byte-size", () => {
  it.effect(
    "resolves platform APIs and aliases while leaving binary uses, other encodings and shadowed names alone",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const files: Tree = {
        ".gitignore": "node_modules/\nignored/\n",
        "src/Inputs.ts": `export const text: string = "é"
export const binary = new Uint8Array(3)
export const encoding: "utf8" | "utf-8" = "utf8"
`,
        "src/Measurements.ts": `import { TextEncoder as Encoder } from "node:util"
import { Buffer as Bytes } from "node:buffer"
import * as node from "node:buffer"
import { binary, encoding, text } from "./Inputs.ts"
export const immediate = (new globalThis.TextEncoder().encode(text))["length"]
const encoder = new Encoder()
const alias = encoder
export const cached = alias.encode(text).byteLength
export const implicit = Buffer.byteLength(text)
export const explicit = Bytes["byteLength"](text, "UTF-8")
export const namespace = node.Buffer.byteLength(text, encoding)
const { byteLength: count } = Bytes
export const renamed = count(text, undefined)
export const generic = <T extends string>(value: T) => Bytes.byteLength(value, "utf8")
export const otherEncoding = Bytes.byteLength(text, "hex")
export const unknownEncoding = (codec: BufferEncoding) => Bytes.byteLength(text, codec)
export const views = [Bytes.byteLength(binary), Bytes.byteLength(binary.buffer), Bytes.byteLength(Bytes.from(text))]
export const mixed = (value: string | Uint8Array) => Bytes.byteLength(value)
export const missingType = (value: unknown) => Bytes.byteLength(value)
export const wire = alias.encode(text)
export const shadowed = (Buffer: { byteLength: (text: string) => number }) => Buffer.byteLength(text)
export const shadowClass = () => {
  class TextEncoder {
    encode(value: string) { return [value] }
  }
  return new TextEncoder().encode(text).length
}
export const otherEncoder = { encode: (value: string) => new Uint8Array(value.length) }
export const other = otherEncoder.encode(text).byteLength
export const lookalike = "new TextEncoder().encode(text).length"
declare const choose: boolean
const mixedEncoder = choose ? new Encoder() : { encode: (value: string) => new Uint16Array(value.length) }
export const mixedSize = mixedEncoder.encode(text).byteLength
const mixedBuffer = choose ? Bytes : { byteLength: (value: string) => value.length }
export const mixedCount = mixedBuffer.byteLength(text)
`,
        "src/Module.ts": `const bytes = new TextEncoder().encode("é")
export const size = bytes.length
export const nested = () => bytes.byteLength
export const published = new TextEncoder().encode("data")
export const publishedSize = published.length
const renamed = new TextEncoder().encode("data")
export { renamed as payload }
export const renamedSize = renamed.length
const forwarded = new TextEncoder().encode("data")
export { forwarded }
export const forwardedSize = forwarded.length
const binary = new TextEncoder().encode("data")
export const prefix = binary.subarray(0, binary.byteLength)
`,
        "src/Temps.ts": `export const measured = (text: string) => {
  const bytes = new TextEncoder().encode(text)
  const copied = () => {
    const bytes = [1, 2]
    return bytes[0]
  }
  return (bytes).length + bytes["byteLength"] + copied()
}
export const binary = (text: string) => {
  const bytes = new TextEncoder().encode(text)
  return { bytes, width: bytes.byteLength }
}
export const sliced = (text: string) => {
  const bytes = new TextEncoder().encode(text)
  return bytes.subarray(0, bytes.length)
}
`,
        "src/Plain.js": 'export const bytes = Buffer.byteLength("plain JS")\n',
        "ignored/Skip.ts": measuredSize,
        "src/Thing.test.ts": measuredSize,
        "test/oracles/Encoder.ts": measuredSize,
        "src/fixtures/Encoder.ts": measuredSize,
        "packages/foundation/modeling/text/src/Utf8.ts": measuredSize,
        "packages/elsewhere/src/Utf8.ts": measuredSize
      }
      const lines = yield* inGitTree(files, measure())
      expect(lines[0]?.to).toBe("Err")
      expect(paths(lines)).toEqual([
        "packages/elsewhere/src/Utf8.ts:1:21",
        "src/Measurements.ts:5:26",
        "src/Measurements.ts:8:23",
        "src/Measurements.ts:9:25",
        "src/Measurements.ts:10:25",
        "src/Measurements.ts:11:26",
        "src/Measurements.ts:13:24",
        "src/Measurements.ts:14:56",
        "src/Module.ts:2:21",
        "src/Module.ts:3:29",
        "src/New.ts:1:22",
        "src/Plain.js:1:22",
        "src/Temps.ts:7:11",
        "src/Temps.ts:7:27"
      ])
    })
  )
})
