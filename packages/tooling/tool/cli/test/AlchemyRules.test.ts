/**
 * The pure parts of `beep vendor alchemy`, held to what the script it replaced (the vendored Alchemy folder's `repin.py`) printed and
 * wrote: an archive written as Python's `tarfile` writes one (its SHA-256 is the one Python 3.15 gave the same two
 * members) and read back; a deflate and its frame as `GzipFile` writes them (the SHA-256 Python 3.15 gave 2,000
 * lines); Python's `.1f`, `json.dumps` and `repr`; the one edit of a manifest; the overrides, a workspace, the
 * lockfile and the README written for a pin; and the problems the check finds, in its words.
 *
 * @packageDocumentation
 */

import { describe, expect, it, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import type * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"

import type { RepoError } from "../src/Cli.errors.ts"
import { Pin, PinnedPackage, TarMember } from "../src/commands/Alchemy/Alchemy.schema.ts"
import type { PinState } from "../src/commands/Alchemy/AlchemyPin.rules.ts"
import {
  PinTarget,
  lockWritten,
  manifestEdit,
  needs,
  noticeOf,
  overridesWritten,
  pinTarget,
  pinnedFile,
  problems,
  pythonJson,
  pythonRepr,
  readmeWritten,
  section,
  size,
  workspaceWritten
} from "../src/commands/Alchemy/AlchemyPin.rules.ts"
import {
  crc32,
  gzipFramed,
  tarArchive,
  tarFilesLeavingLinks,
  tarMembers
} from "../src/commands/Alchemy/AlchemyTar.rules.ts"
import { Deflate } from "../src/commands/Alchemy/Deflate.service.ts"

const encoder = new TextEncoder()

const member = (fields: {
  readonly name: string
  readonly body: string
  readonly mode: number
  readonly mtime: number
}) =>
  TarMember.make({
    name: fields.name,
    mode: fields.mode,
    uid: 0,
    gid: 0,
    size: encoder.encode(fields.body).length,
    mtime: fields.mtime,
    type: 0x30,
    linkname: "",
    uname: "",
    gname: "",
    devmajor: 0,
    devminor: 0,
    content: O.some(encoder.encode(fields.body))
  })

const short = member({ name: "package/package.json", body: '{"name":"a"}\n', mode: 0o644, mtime: 499162500 })
const long = member({
  name: `package/${Str.repeat(60)("d/")}long.js`,
  body: Str.repeat(600)("x"),
  mode: 0o755,
  mtime: 1700000000
})

/** 2,000 lines, as Python writes them: `"".join(f"line {i}: {(i*7919)%10007}\n" for i in range(2000))`. */
const lines = encoder.encode(
  A.join(
    A.makeBy(2000, (i) => `line ${i}: ${(i * 7919) % 10007}\n`),
    ""
  )
)

layer(Layer.merge(Digest.layerWebCrypto, Deflate.layer))("vendor alchemy, the archive", (it) => {
  it.effect(
    "writes the bytes Python's tarfile writes, a long name in a pax header",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Digest.Digest> {
      const archive = tarArchive([short, long])
      expect(archive.length).toBe(10240)
      const digest = yield* Digest.Digest
      const hash = yield* digest.digestHex(Digest.sha256, archive)
      expect(hash).toBe("d2bafc3d75ee34fe7ed7f7e6a3fce5f806fd578806b3c9b3d26b30be28a2beb9")
    })
  )

  it("writes the full UTF-8 byte count in a multibyte pax path record", () => {
    const name = "é😀"
    const archive = tarArchive([member({ name, body: "", mode: 0o644, mtime: 499162500 })])
    const record = encoder.encode("15 path=é😀\n")
    expect(archive.subarray(512, 512 + record.length)).toEqual(record)
    expect(archive[512 + record.length]).toBe(0)
  })

  it("reads back an archive of regular files, and refuses a member of another type by name", () => {
    expect(Result.getOrThrow(tarMembers(tarArchive([short])))).toEqual([short])
    expect(tarMembers(tarArchive([long]))).toEqual(
      Result.fail("././@PaxHeader: a member of type 'x', not a regular file")
    )
  })

  it("leaves a symbolic link out of an upstream build and names it, where the strict reader refuses it", () => {
    const link = TarMember.make({
      name: "package/src/fixtures/linked",
      mode: 0o777,
      uid: 0,
      gid: 0,
      size: 0,
      mtime: 499162500,
      type: 0x32,
      linkname: "real",
      uname: "",
      gname: "",
      devmajor: 0,
      devminor: 0,
      content: O.none()
    })
    expect(tarMembers(tarArchive([short, link]))).toEqual(
      Result.fail("package/src/fixtures/linked: a member of type '2', not a regular file")
    )
    expect(Result.getOrThrow(tarFilesLeavingLinks(tarArchive([link, short])))).toEqual({
      members: [short],
      links: ["package/src/fixtures/linked"]
    })
    expect(tarFilesLeavingLinks(tarArchive([long]))).toEqual(
      Result.fail("././@PaxHeader: a member of type 'x', not a regular file")
    )
  })

  it.effect(
    'gzips as GzipFile(mtime=0, filename="") does, byte for byte, and reads it back',
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Deflate | Digest.Digest> {
      const deflate = yield* Deflate
      const digest = yield* Digest.Digest
      const deflated = yield* deflate.deflateRaw(lines)
      const framed = gzipFramed({ raw: lines, deflated })
      expect(framed.length).toBe(10215)
      const hash = yield* digest.digestHex(Digest.sha256, framed)
      expect(hash).toBe("864bdbe6c9ff56fc945b07f4cc8abebea8b9c852e169cbe21c4d5e617d4e9aea")
      const back = yield* deflate.gunzip({ bytes: framed, what: "lines.gz" })
      expect(A.fromIterable(back)).toEqual(A.fromIterable(lines))
    })
  )

  it("frames a deflate stream as GzipFile does, with gzip's CRC-32 and the size", () => {
    const raw = encoder.encode("123456789")
    expect(crc32(raw)).toBe(0xcbf43926)
    const framed = gzipFramed({ raw, deflated: Uint8Array.of(1, 2) })
    expect(A.fromIterable(framed)).toEqual([
      0x1f, 0x8b, 8, 0, 0, 0, 0, 0, 0, 0xff, 1, 2, 0x26, 0x39, 0xf4, 0xcb, 9, 0, 0, 0
    ])
  })
})

describe("vendor alchemy, Python's printing", () => {
  it("rounds an exact half to even, as .1f does, and an inexact one by its value", () => {
    expect(size(1_250_000)).toBe("1.2 MB")
    expect(size(1_750_000)).toBe("1.8 MB")
    expect(size(22_817)).toBe("22.8 kB")
    expect(size(40_412_345)).toBe("40.4 MB")
    expect(size(350)).toBe("0.3 kB")
  })

  it("writes JSON as json.dumps does, and a value as repr does", () => {
    expect(pythonJson({ value: "é—\u007f" })).toBe('"\\u00e9\\u2014\\u007f"')
    expect(pythonJson({ value: { a: [1] }, indent: 2 })).toBe('{\n  "a": [\n    1\n  ]\n}')
    expect(pythonRepr("file:x")).toBe("'file:x'")
    expect(pythonRepr("it's")).toBe('"it\'s"')
    expect(pythonRepr(undefined)).toBe("None")
  })
})

const address = (name: string) => `https://pkg.alchemy.run/${name}/-/${Str.repeat(64)("a")}.tgz`

describe("vendor alchemy, what a move is asked for", () => {
  it("reads main, a commit, and a pull request's head or named commit in the registry's spelling", () => {
    expect(pinTarget("main")).toEqual(Result.succeed(PinTarget.Main()))
    expect(pinTarget("62821d8")).toEqual(Result.succeed(PinTarget.Commit({ commit: "62821d8" })))
    expect(pinTarget("pr:3873")).toEqual(Result.succeed(PinTarget.PullRequest({ number: 3873, commit: O.none() })))
    expect(pinTarget("pr:3873:62821d867c5720dae16e48f3ee50a5cf16ae6c79")).toEqual(
      Result.succeed(
        PinTarget.PullRequest({ number: 3873, commit: O.some("62821d867c5720dae16e48f3ee50a5cf16ae6c79") })
      )
    )
  })

  it("refuses what is none of them, saying the three forms", () => {
    const refused = (asked: string) =>
      Result.fail(
        `${pythonRepr(asked)} is not a commit: give at least its first seven characters, "main", or a pull request as pr:<number> or pr:<number>:<commit>`
      )
    expect(pinTarget("62821d")).toEqual(refused("62821d"))
    expect(pinTarget("pr:0")).toEqual(refused("pr:0"))
    expect(pinTarget("pr:3873:62821")).toEqual(refused("pr:3873:62821"))
    expect(pinTarget("pr:3873:")).toEqual(refused("pr:3873:"))
    expect(pinTarget("PR:3873")).toEqual(refused("PR:3873"))
  })
})

describe("vendor alchemy, the manifest", () => {
  it("needs the dependencies and the peers that are not optional, named by the registry", () => {
    const manifest = {
      dependencies: { one: address("one"), plain: "^1" },
      peerDependencies: { two: address("two"), three: address("three") },
      peerDependenciesMeta: { three: { optional: true } }
    }
    expect(needs(manifest)).toEqual([
      ["one", address("one")],
      ["two", address("two")]
    ])
  })

  it("replaces each sibling's address and adds the notice; one with none is kept as it is", () => {
    const raw = `{\n  "version": "1.0.0",\n  "dependencies": {\n    "one": "${address("one")}"\n  }\n}\n`
    const edit = manifestEdit({ name: "a", raw, commit: "449ba5c", versionOf: () => "2.0.0" })
    expect(edit).toEqual(
      Result.succeed({
        raw: `{\n  "version": "1.0.0",\n  "dependencies": {\n    "one": "2.0.0-449ba5c"\n  },\n  "//": ${pythonJson({ value: noticeOf("449ba5c") })}\n}\n`,
        rewritten: 1
      })
    )
    const plain = '{"version":"1"}\n'
    expect(manifestEdit({ name: "b", raw: plain, commit: "449ba5c", versionOf: () => "" })).toEqual(
      Result.succeed({ raw: plain, rewritten: 0 })
    )
    expect(pinnedFile("@alchemy.run/domain", "449ba5c")).toBe("alchemy.run-domain-449ba5c.tgz")
  })
})

const source = PinnedPackage.make({
  package: "@alchemy.run/sql",
  version: "2.0.0",
  license: "Apache-2.0",
  file: "alchemy.run-sql-449ba5c.tgz",
  bytes: 1_250_000,
  sha256: Str.repeat(64)("b"),
  registryAddress: address("@alchemy.run/sql"),
  registryBytes: 1,
  addressesRewritten: 1
})
const pinFields = { commit: "449ba5c", pinnedOn: DateTime.makeUnsafe("2026-11-29"), packages: [source] }
const pin = Pin.make(pinFields)
const entry = `["@alchemy.run/sql@vendor/alchemy/alchemy.run-sql-449ba5c.tgz", {}, "sha512-old"]`
const readme = (part: string) =>
  `# Alchemy\n\n<!-- pin:start (written from sources.json) -->\n${part}<!-- pin:end -->\n`

describe("vendor alchemy, what asks for the files", () => {
  it("writes the overrides sorted, a workspace's version, the lockfile's hash and the README's part", () => {
    const root = `{\n  "overrides": {\n    "z": "1",\n    "@alchemy.run/sql": "file:vendor/alchemy/old.tgz"\n  }\n}\n`
    expect(overridesWritten({ raw: root, pin })).toEqual(
      Result.succeed(
        `{\n  "overrides": {\n    "@alchemy.run/sql": "file:vendor/alchemy/alchemy.run-sql-449ba5c.tgz",\n    "z": "1"\n  }\n}\n`
      )
    )
    // The root asks for what it uses itself as a workspace does; its override, a file, is left as it is.
    expect(
      workspaceWritten({
        raw: '{"devDependencies": {"@alchemy.run/sql": "2.0.0-1234567"}, "overrides": {"@alchemy.run/sql": "file:vendor/alchemy/x.tgz"}}',
        pin
      })
    ).toBe(
      '{"devDependencies": {"@alchemy.run/sql": "2.0.0-449ba5c"}, "overrides": {"@alchemy.run/sql": "file:vendor/alchemy/x.tgz"}}'
    )
    expect(workspaceWritten({ raw: '{"dependencies": {"@alchemy.run/sql": "1.0.0-1234567"}}', pin })).toBe(
      '{"dependencies": {"@alchemy.run/sql": "2.0.0-449ba5c"}}'
    )
    expect(lockWritten({ lock: entry, source, integrity: "sha512-new" })).toEqual({
      lock: `["@alchemy.run/sql@vendor/alchemy/alchemy.run-sql-449ba5c.tgz", {}, "sha512-new"]`,
      count: 1
    })
    expect(section(pin)).toContain("The commit is `449ba5c` of the library's `main`, pinned on 2026-11-29")
    expect(section(pin)).toContain("pinned on 2026-11-29: 1 packages, 1.2 MB as files.")
    expect(section(Pin.make({ ...pinFields, commit: "62821d8", pullRequest: O.some(3873) }))).toContain(
      "The commit is `62821d8` of the library's pull request [#3873](https://github.com/alchemy-run/alchemy/pull/3873), pinned on 2026-11-29"
    )
    expect(readmeWritten({ text: readme("stale\n"), pin })).toEqual(O.some(readme(section(pin))))
    expect(readmeWritten({ text: "# no marks\n", pin })).toEqual(O.none())
  })
})

const state: PinState = {
  pin,
  onDisk: [source.file],
  kept: [{ file: source.file, sha256: source.sha256, integrity: "sha512-old" }],
  root: { overrides: { "@alchemy.run/sql": `file:vendor/alchemy/${source.file}` } },
  workspaces: [
    { path: "packages/a/package.json", manifest: { dependencies: { "@alchemy.run/sql": "2.0.0-449ba5c" } } }
  ],
  lock: entry,
  readme: readme(section(pin))
}

describe("vendor alchemy, the check", () => {
  it("finds nothing in a consistent pin", () => {
    expect(problems(state)).toEqual([])
  })

  it("finds each problem in the script's order and words", () => {
    expect(
      problems({
        ...state,
        onDisk: [source.file, "stray.tgz"],
        kept: [{ file: source.file, sha256: Str.repeat(64)("c"), integrity: "sha512-other" }],
        root: {
          overrides: { "@alchemy.run/sql": "it's", other: "file:vendor/alchemy/other.tgz" },
          patchedDependencies: { "@alchemy.run/sql@vendor/alchemy/alchemy.run-sql-1234567.tgz": "a.patch" },
          devDependencies: { "@alchemy.run/sql": "2.0.0-1234567" }
        },
        workspaces: [{ path: "packages/a/package.json", manifest: { dependencies: { "@alchemy.run/sql": "1.0.0" } } }],
        lock: `${entry}\nhttps://pkg.alchemy.run\n"vendor/alchemy/gone.tgz"`,
        readme: "no marks"
      })
    ).toEqual([
      "vendor/alchemy/stray.tgz: a file sources.json does not list",
      "alchemy.run-sql-449ba5c.tgz: its bytes are not the ones sources.json names",
      `package.json: overrides[@alchemy.run/sql] is "it's", not 'file:vendor/alchemy/alchemy.run-sql-449ba5c.tgz'`,
      "package.json: overrides[other] names a file of a package that is not pinned",
      "package.json: patchedDependencies names @alchemy.run/sql@vendor/alchemy/alchemy.run-sql-1234567.tgz, which is not the pinned build: bun installs @alchemy.run/sql unpatched. `bun run beep patches check` says what to do with its patches",
      "package.json: asks for @alchemy.run/sql 2.0.0-1234567, not 2.0.0-449ba5c",
      "packages/a/package.json: asks for @alchemy.run/sql 1.0.0, not 2.0.0-449ba5c",
      "bun.lock: names pkg.alchemy.run, so an install would fetch from the registry",
      "bun.lock: names vendor/alchemy/gone.tgz, which is not the pinned build",
      "bun.lock: the hash of @alchemy.run/sql is not its file's",
      "vendor/alchemy/README.md: the part between pin:start and pin:end is missing"
    ])
  })
})

layer(Layer.empty)("vendor alchemy, sources.json", (it) => {
  it.effect(
    "writes a pull request only when the pin has one, and reads each back",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const onMain = yield* Pin.FromJson.encodeEffect(pin)
      expect(Str.includes('"pullRequest"')(onMain)).toBe(false)
      expect((yield* Pin.FromJson.decodeEffect(onMain)).pullRequest).toEqual(O.none())
      const fromPull = yield* Pin.FromJson.encodeEffect(Pin.make({ ...pinFields, pullRequest: O.some(3873) }))
      expect(Str.includes('"pullRequest":3873')(fromPull)).toBe(true)
      expect((yield* Pin.FromJson.decodeEffect(fromPull)).pullRequest).toEqual(O.some(3873))
    })
  )
})
