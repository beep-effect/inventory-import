import * as NodeCrypto from "@effect/platform-node/NodeCrypto"
import * as NodeFileSystem from "@effect/platform-node/NodeFileSystem"
import * as NodePath from "@effect/platform-node/NodePath"
import { assert, describe, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import type * as Scope from "effect/Scope"
import type * as Digest from "effect/crypto/Digest"

import type {
  OutboxAttachment,
  OutboxAttachmentError,
  OutboxAttachmentErrorReason
} from "@beep/m365-mcp/OutboxAttachmentSource"
import { OutboxAttachmentPolicy, OutboxAttachmentSource } from "@beep/m365-mcp/OutboxAttachmentSource"

const PlatformLayer = Layer.mergeAll(NodeFileSystem.layer, NodePath.layer, NodeCrypto.layer)

const FIPS_180_2_ABC_SHA256 = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
const encoder = new TextEncoder()

// A temporary attachment root with files inside and outside it.
interface StagedRoot {
  readonly inRoot: (name: string) => string
  readonly outside: string
  readonly root: string
  readonly sibling: string
}

const stage = Effect.fnUntraced(function* (): Effect.fn.Return<
  StagedRoot,
  PlatformError.PlatformError,
  FileSystem.FileSystem | Path.Path | Scope.Scope
> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const madeTempDirectoryScoped = yield* fs.makeTempDirectoryScoped({ prefix: "outbox-attachments-" })
  const base = yield* fs.realPath(madeTempDirectoryScoped)
  const root = path.join(base, "root")
  const outside = path.join(base, "outside")
  const sibling = path.join(base, "root-evil")
  yield* Effect.forEach(
    [root, outside, sibling, path.join(root, "folder")],
    (directory) => fs.makeDirectory(directory, { recursive: true }),
    { concurrency: 1 }
  )
  yield* fs.writeFile(path.join(root, "abc.txt"), encoder.encode("abc"))
  yield* fs.writeFile(path.join(root, "big.bin"), new Uint8Array(64).fill(7))
  yield* fs.writeFile(path.join(root, "empty.txt"), new Uint8Array(0))
  yield* fs.writeFile(path.join(outside, "secret.txt"), encoder.encode("synthetic"))
  yield* fs.writeFile(path.join(sibling, "sibling.txt"), encoder.encode("synthetic"))
  yield* fs.symlink(path.join(outside, "secret.txt"), path.join(root, "escape"))
  yield* fs.symlink(path.join(root, "abc.txt"), path.join(root, "alias"))
  return { inRoot: (name: string) => path.join(root, name), outside, root, sibling }
})

const resolveWith = Effect.fnUntraced(function* (request: {
  readonly policy: OutboxAttachmentPolicy
  readonly paths: ReadonlyArray<string>
}): Effect.fn.Return<
  ReadonlyArray<OutboxAttachment>,
  OutboxAttachmentError,
  FileSystem.FileSystem | Path.Path | Digest.Digest | Scope.Scope
> {
  const context = yield* Layer.build(OutboxAttachmentSource.layer(request.policy))
  return yield* Context.get(context, OutboxAttachmentSource).resolve(request.paths)
})

const reasonWith = (request: {
  readonly policy: OutboxAttachmentPolicy
  readonly paths: ReadonlyArray<string>
}): Effect.Effect<
  OutboxAttachmentErrorReason,
  never,
  FileSystem.FileSystem | Path.Path | Digest.Digest | Scope.Scope
> =>
  resolveWith(request).pipe(
    Effect.flip,
    Effect.orDie,
    Effect.map((error) => error.reason)
  )

const buildRefusal = (
  policy: OutboxAttachmentPolicy
): Effect.Effect<OutboxAttachmentError, never, FileSystem.FileSystem | Path.Path | Digest.Digest | Scope.Scope> =>
  Layer.build(OutboxAttachmentSource.layer(policy)).pipe(Effect.flip, Effect.orDie)

describe("@beep/m365-mcp outbox attachment source", () => {
  it.layer(PlatformLayer, { timeout: "10 seconds" })("with a staged attachment root", (it) => {
    it.effect(
      "reads a file under the root and hashes its bytes",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        PlatformError.PlatformError | OutboxAttachmentError,
        FileSystem.FileSystem | Path.Path | Digest.Digest | Scope.Scope
      > {
        const staged = yield* stage()
        const policy = OutboxAttachmentPolicy.make({ roots: [staged.root] })

        const attachments = yield* resolveWith({
          paths: [staged.inRoot("abc.txt"), staged.inRoot("alias"), staged.inRoot("big.bin")],
          policy
        })

        assert.deepStrictEqual(
          A.map(attachments, (attachment) => [attachment.name, attachment.size, attachment.contentType]),
          [
            ["abc.txt", 3, "text/plain"],
            ["abc.txt", 3, "text/plain"],
            ["big.bin", 64, "application/octet-stream"]
          ]
        )
        assert.deepStrictEqual(
          A.map(A.take(attachments, 2), (attachment) => attachment.sha256),
          [FIPS_180_2_ABC_SHA256, FIPS_180_2_ABC_SHA256]
        )
        assert.deepStrictEqual(
          A.map(attachments, (attachment) => attachment.digest.sha256),
          A.map(attachments, (attachment) => attachment.sha256)
        )
      })
    )

    it.effect(
      "refuses relative paths, paths outside the roots, escaping symlinks and non-files",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        PlatformError.PlatformError,
        FileSystem.FileSystem | Path.Path | Digest.Digest | Scope.Scope
      > {
        const staged = yield* stage()
        const policy = OutboxAttachmentPolicy.make({ roots: [staged.root] })
        const reason = (
          candidate: string
        ): Effect.Effect<
          OutboxAttachmentErrorReason,
          never,
          FileSystem.FileSystem | Path.Path | Digest.Digest | Scope.Scope
        > => reasonWith({ paths: [candidate], policy })

        const reasons = yield* Effect.forEach(
          [
            "abc.txt",
            `${staged.outside}/secret.txt`,
            `${staged.root}/../outside/secret.txt`,
            staged.inRoot("escape"),
            staged.inRoot("folder"),
            staged.root,
            staged.inRoot("empty.txt"),
            staged.inRoot("missing.pdf")
          ],
          reason,
          { concurrency: 1 }
        )
        const sibling = yield* reason(`${staged.sibling}/sibling.txt`)

        assert.deepStrictEqual(reasons, [
          "NotAbsolute",
          "OutsideRoots",
          "OutsideRoots",
          "OutsideRoots",
          "NotAFile",
          "OutsideRoots",
          "Empty",
          "Unreadable"
        ])
        assert.strictEqual(sibling, "OutsideRoots", "a sibling sharing the root's name prefix is not under it")
      })
    )

    it.effect(
      "enforces the per-file, count and total limits before reading",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        PlatformError.PlatformError | OutboxAttachmentError,
        FileSystem.FileSystem | Path.Path | Digest.Digest | Scope.Scope
      > {
        const staged = yield* stage()
        const roots = [staged.root] as const
        const abc = staged.inRoot("abc.txt")

        const tooLarge = yield* reasonWith({
          paths: [staged.inRoot("big.bin")],
          policy: OutboxAttachmentPolicy.make({ maxAttachmentBytes: 63, roots })
        })
        const tooMany = yield* reasonWith({
          paths: [abc, abc, abc],
          policy: OutboxAttachmentPolicy.make({ maxAttachments: 2, roots })
        })
        const totalTooLarge = yield* reasonWith({
          paths: [abc, staged.inRoot("big.bin")],
          policy: OutboxAttachmentPolicy.make({ maxMessageAttachmentBytes: 66, roots })
        })
        assert.strictEqual(tooLarge, "TooLarge")
        assert.strictEqual(tooMany, "TooMany")
        assert.strictEqual(totalTooLarge, "TotalTooLarge")
        const resolved = yield* resolveWith({
          paths: [abc, staged.inRoot("big.bin")],
          policy: OutboxAttachmentPolicy.make({ maxMessageAttachmentBytes: 67, roots })
        })
        assert.lengthOf(resolved, 2)
        const oneBad = yield* reasonWith({
          paths: [abc, staged.inRoot("escape")],
          policy: OutboxAttachmentPolicy.make({ roots })
        })
        assert.strictEqual(oneBad, "OutsideRoots", "one bad path refuses the whole list")
      })
    )

    it.effect(
      "does not start with a root it cannot enforce, and creates only the default root",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        PlatformError.PlatformError | OutboxAttachmentError,
        FileSystem.FileSystem | Path.Path | Digest.Digest | Scope.Scope
      > {
        const staged = yield* stage()
        const fs = yield* FileSystem.FileSystem
        const missing = `${staged.root}/not-there`

        const missingRoot = yield* buildRefusal(OutboxAttachmentPolicy.make({ roots: [missing] }))
        const relativeRoot = yield* buildRefusal(OutboxAttachmentPolicy.make({ roots: ["staging"] }))
        const fileRoot = yield* buildRefusal(OutboxAttachmentPolicy.make({ roots: [staged.inRoot("abc.txt")] }))
        const existedBefore = yield* fs.exists(missing)
        assert.isFalse(existedBefore)
        yield* Layer.build(
          OutboxAttachmentSource.layer(OutboxAttachmentPolicy.make({ createMissingRoots: true, roots: [missing] }))
        )
        const created = yield* fs.stat(missing)

        assert.deepStrictEqual(
          [missingRoot.reason, relativeRoot.reason, fileRoot.reason],
          ["Unreadable", "NotAbsolute", "NotAFile"]
        )
        assert.strictEqual(created.type, "Directory")
        assert.strictEqual(created.mode & 0o777, 0o700)
      })
    )
  })
})
