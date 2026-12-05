import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { render } from "../src/Report.schema.ts"
import { VendorFile, VendorPatch, VendorRecord, VendorSource } from "../src/commands/Vendor/Vendor.schema.ts"
import { VendorCheckFinding, vendorCheck } from "../src/commands/Vendor/VendorCheck.check.ts"
import { inTree, json, onMain, printed } from "./support/tree.ts"

const commit = "c5cebd5c9de7077493cb9ccaaa18e1d4f73da0b0"
const first = "// Vendored from beep-effect c5cebd5c9de7:packages/kit/src/A.ts as it is there.\n"
const body = "export const a = 1\n"
// sha256 of `body`.
const hash = "a3b135bcfeaabda5d6780642cf256059889ad4649c9ba4f7a4d5d6e83a68b402"
const exportsMap = { ".": "./src/A.ts" }

const record = ({ file, revision = commit }: { readonly file: Record<string, unknown>; readonly revision?: string }) =>
  json({
    source: { repository: "beep-effect", commit: revision, path: "packages/kit", license: "MIT" },
    exports: exportsMap,
    files: [{ path: "src/A.ts", sourceSha256: hash, sha256: hash, rewrites: [], ...file }],
    local: ["src/local.ts"]
  })

const tree = (files: Record<string, string>) => ({
  "packages/kit/package.json": json({ name: "@x/kit", exports: exportsMap }),
  "packages/kit/vendor.json": record({ file: {} }),
  "packages/kit/src/A.ts": first + body,
  "packages/kit/src/local.ts": "",
  ...files
})

describe("vendor check", () => {
  it.effect.each([
    { upstream: body, failed: false },
    { upstream: "export const a = 9\n", failed: true }
  ])("checks the recorded hash against committed upstream bytes ($failed)", ({ upstream, failed }) =>
    inTree(
      { "packages/kit/src/A.ts": upstream },
      Effect.gen(function* () {
        const upstreamRepo = yield* Repo
        yield* onMain()
        const head = yield* upstreamRepo.run("git", ["rev-parse", "HEAD"])
        expect(head.code).toBe(0)
        const revision = Str.trim(head.stdout)
        const provenance = `// Vendored from beep-effect ${Str.slice(0, 12)(revision)}:packages/kit/src/A.ts as it is there.\n`
        const findings = yield* inTree(
          tree({
            "packages/kit/vendor.json": record({ file: {}, revision }),
            "packages/kit/src/A.ts": provenance + body
          }),
          vendorCheck(O.some(upstreamRepo.root))
        )
        const report = render(VendorCheckFinding.vendorCheckSentence)(findings)
        expect(report.failed).toBe(failed)
        if (failed) {
          expect(A.some(findings, VendorCheckFinding.guards.SourceHashWrong)).toBe(true)
          expect(A.last(printed(report))).toEqual(O.some("err: vendor:check failed: 1 problem"))
        }
      })
    )
  )

  it.effect(
    "names a changed file by its new hash, a stray file, and exports that moved",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        tree({
          "packages/kit/src/A.ts": `${first}export const a = 2\n`,
          "packages/kit/test/doc-examples/A.1.ts": "export const example = 1\n",
          "packages/kit/test/doc-examples-extra/manual.ts": body,
          "packages/kit/src/stray.ts": "",
          "packages/kit/test/doc-examples/empty.txt": "No doc examples to generate.\n",
          "packages/kit/test/Encoded.types.test.ts": "export {}\n",
          "packages/kit/package.json": json({ name: "@x/kit", exports: { ".": "./src/B.ts" } })
        }),
        Effect.map(vendorCheck(O.none()), render(VendorCheckFinding.vendorCheckSentence))
      )
      expect(report.failed).toBe(true)
      const lines = printed(report)
      expect(lines[0]).toMatch(
        /^err: packages\/kit\/src\/A\.ts: changed since it was vendored \(sha256 [0-9a-f]{64}\)$/
      )
      expect(A.drop(lines, 1)).toEqual([
        "err: packages/kit/src/stray.ts: not vendored and not a local file",
        "err: packages/kit/test/doc-examples-extra/manual.ts: not vendored and not a local file",
        "err: packages/kit/package.json: exports differ from those recorded in vendor.json",
        "err: vendor:check failed: 4 problems"
      ])
    })
  )

  it.effect(
    "says the exports differ when the package.json has no exports key, never a crash",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        tree({ "packages/kit/package.json": json({ name: "@x/kit" }) }),
        Effect.map(vendorCheck(O.none()), render(VendorCheckFinding.vendorCheckSentence))
      )
      expect(report.failed).toBe(true)
      expect(printed(report)).toEqual([
        "err: packages/kit/package.json: exports differ from those recorded in vendor.json",
        "err: vendor:check failed: 1 problem"
      ])
    })
  )

  it.effect(
    "names a missing file, and one whose first line is not its provenance line",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const lost = yield* inTree(
        tree({ "packages/kit/vendor.json": record({ file: { path: "src/Gone.ts" } }) }),
        Effect.map(vendorCheck(O.none()), render(VendorCheckFinding.vendorCheckSentence))
      )
      expect(printed(lost)[0]).toBe("err: packages/kit/src/Gone.ts: listed in vendor.json but missing")
      const bare = yield* inTree(
        tree({ "packages/kit/src/A.ts": body }),
        Effect.map(vendorCheck(O.none()), render(VendorCheckFinding.vendorCheckSentence))
      )
      expect(printed(bare)[0]).toBe(
        "err: packages/kit/src/A.ts: the first line is not its provenance line (// Vendored from beep-effect c5cebd5c9de7:packages/kit/src/A.ts …)"
      )
    })
  )

  it.effect("accepts and names a deliberate patch whose local bytes and provenance agree", () => {
    const local = "export const a = 2\n"
    // SHA-256 of the patched body, excluding the provenance line.
    const localHash = "1df3032e75cb45e568d2741f3dbf4ba4b11d547f91e906e0563bc9990d9cf07e"
    const manifest = VendorRecord.FromJson.encodeResult(
      VendorRecord.make({
        source: VendorSource.make({ repository: "beep-effect", commit, path: "packages/kit", license: "MIT" }),
        exports: exportsMap,
        files: [
          VendorFile.make({
            path: "src/A.ts",
            sourceSha256: hash,
            sha256: localHash,
            rewrites: [],
            patches: [VendorPatch.make({ reason: O.some("The local package uses the new default.") })]
          })
        ],
        local: ["src/local.ts"]
      })
    ).pipe(Result.getOrThrow)
    return inTree(
      tree({
        "packages/kit/vendor.json": manifest,
        "packages/kit/src/A.ts": `// Vendored from beep-effect c5cebd5c9de7:packages/kit/src/A.ts Patched on purpose.\n${local}`
      }),
      Effect.map(vendorCheck(O.none()), (findings) => {
        const report = render(VendorCheckFinding.vendorCheckSentence)(findings)
        expect(report.failed).toBe(false)
        expect(printed(report)).toContain(
          "out: vendor:check: patched on purpose: packages/kit/src/A.ts (1 patch, against beep-effect c5cebd5c9de7)"
        )
      })
    )
  })

  it.effect(
    "holds a listed patch to a reason, a difference and a first line that says so",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        tree({ "packages/kit/vendor.json": record({ file: { patches: [{ reason: "" }] } }) }),
        Effect.map(vendorCheck(O.none()), render(VendorCheckFinding.vendorCheckSentence))
      )
      expect(printed(report)).toEqual([
        "err: packages/kit/src/A.ts: lists a patch, yet equals upstream",
        "err: packages/kit/src/A.ts: a patch has no reason",
        "err: packages/kit/src/A.ts: patched, but its first line does not say so",
        "err: vendor:check failed: 3 problems"
      ])
    })
  )
})
