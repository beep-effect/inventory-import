/**
 * `map clip` names a GIF by its video and stretch, gives ffmpeg arguments that never write over a file, refuses a
 * video outside the target's raw folder and a stretch that ends before it starts, and returns the GIF's path and hash.
 * ffmpeg is a fixture here; the run on the own app's preview is in trial 5's record.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { describe, expect, it, layer } from "@effect/vitest"
import { assertDefined, assertFalse, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Struct from "effect/Struct"
import * as TestSchema from "effect/testing/TestSchema"

import { sha256 } from "@noble/hashes/sha2.js"
import { bytesToHex } from "@noble/hashes/utils.js"

import { clipName, gifArguments } from "../src/Clip.rules.ts"
import { ClipError, ClipRequest } from "../src/Clip.schema.ts"
import { cutClip } from "../src/Clip.task.ts"
import type { FfmpegShape } from "../src/Ffmpeg.service.ts"
import { Ffmpeg } from "../src/Ffmpeg.service.ts"
import { CaptureManifest, Target } from "../src/Target.schema.ts"

const request = (video: string) => ClipRequest.make({ video, from: 1.5, to: 4, fps: 10, width: 800 })

describe("clip rules", () => {
  it("names the GIF by the video's stem and the stretch", () => {
    expect(clipName(request("/raw/run-x/walk.webm"))).toBe("walk-1_5s-4s.gif")
  })

  it("never lets ffmpeg write over a file and reads only the stretch asked for", () => {
    const args = gifArguments({ request: request("/raw/walk.webm"), output: "/raw/walk-1_5s-4s.gif" })
    expect(A.contains(args, "-n")).toBe(true)
    expect(A.contains(args, "-y")).toBe(false)
    expect(A.take(A.drop(args, 5), 4)).toEqual(["-ss", "1.5", "-to", "4"])
    expect(A.last(args)).toEqual(O.some("/raw/walk-1_5s-4s.gif"))
  })

  it("refuses a stretch that ends before it starts", () => {
    assertFalse(S.is(ClipRequest)({ video: "/raw/walk.webm", from: 4, to: 1.5, fps: 10, width: 800 }))
    assertTrue(S.is(ClipRequest)({ video: "/raw/walk.webm", from: 1.5, to: 4, fps: 10, width: 800 }))
  })

  it("ClipError generates only valid values", () => {
    new TestSchema.Asserts(ClipError).arbitrary().verifyGeneration()
  })
})

/** An ffmpeg that writes a few bytes to the output it is given, its last argument. */
const ffmpeg = (input: { readonly calls: Ref.Ref<number>; readonly fs: FileSystem.FileSystem }): FfmpegShape => {
  const run: FfmpegShape["run"] = (args) =>
    Ref.update(input.calls, Num.increment).pipe(
      Effect.andThen(Effect.fromOption(A.last(args))),
      Effect.flatMap((output) => input.fs.writeFile(output, new Uint8Array([71, 73, 70, 56, 57, 97]))),
      Effect.mapError(() => ClipError.make({ message: "the fixture could not write" }))
    )
  return { run }
}

layer(NodeServices.layer)("cutClip", (it) => {
  it.effect(
    "writes the GIF beside its video in the raw folder and returns its path and hash",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      CaptureManifest | ClipError | PlatformError.PlatformError,
      FileSystem.FileSystem | Path.Path | Scope.Scope
    > {
      const fs = yield* FileSystem.FileSystem
      const paths = yield* Path.Path
      const home = yield* fs.makeTempDirectoryScoped()
      const raw = paths.join(home, "raw")
      const run = paths.join(raw, "run-a")
      yield* fs.makeDirectory(run, { recursive: true })
      const video = paths.join(run, "walk.webm")
      yield* fs.writeFileString(video, "video")
      const outside = paths.join(home, "elsewhere.webm")
      yield* fs.writeFileString(outside, "video")
      const target = Target.make({
        id: "fixture",
        hosts: ["localhost:4173"],
        apiHost: "localhost:4173",
        graphqlPaths: [],
        denyPaths: [],
        rules: [],
        pace: { requestsPerMinute: 60, actionIntervalMs: 1 },
        capture: { denyRoutes: [], denyDialogs: [], maskFields: [] },
        components: [],
        secrets: [],
        folders: { raw, lock: paths.join(home, "lock"), map: paths.join(home, "map") }
      })
      const calls = yield* Ref.make(0)
      const service = Ffmpeg.of(ffmpeg({ calls, fs }))
      const manifest = yield* cutClip({ target, targetDirectory: home, request: request(video) }).pipe(
        Effect.provideService(Ffmpeg, service)
      )
      const [file] = manifest.files
      assertDefined(file)
      const folder = yield* fs.realPath(run)
      expect(file.path).toBe(paths.join(folder, "walk-1_5s-4s.gif"))
      const bytes = yield* fs.readFile(file.path)
      expect(file.sha256).toBe(bytesToHex(sha256(bytes)))
      const ran = yield* Ref.get(calls)
      expect(ran).toBe(1)

      const refused = yield* Effect.flip(
        cutClip({ target, targetDirectory: home, request: request(outside) }).pipe(
          Effect.provideService(Ffmpeg, service)
        )
      )
      expect(refused.message).toBe("The video must be inside the target's raw folder")
      const ranAfter = yield* Ref.get(calls)
      expect(ranAfter).toBe(1)

      // A raw folder whose path is a link into a repository: the link's own path is outside every repository.
      const repository = paths.join(home, "repository")
      yield* fs.makeDirectory(paths.join(repository, ".git"), { recursive: true })
      yield* fs.makeDirectory(paths.join(repository, "raw", "run-b"), { recursive: true })
      const inside = paths.join(repository, "raw", "run-b", "walk.webm")
      yield* fs.writeFileString(inside, "video")
      const linked = paths.join(home, "linked-raw")
      yield* fs.symlink(paths.join(repository, "raw"), linked)
      const linkedTarget = Target.make(
        Struct.assign(target, { folders: Struct.assign(target.folders, { raw: linked }) })
      )
      const inRepository = yield* Effect.flip(
        cutClip({
          target: linkedTarget,
          targetDirectory: home,
          request: request(paths.join(linked, "run-b", "walk.webm"))
        }).pipe(Effect.provideService(Ffmpeg, service))
      )
      expect(inRepository.message).toBe("The video must be outside every Git repository")
      const ranLast = yield* Ref.get(calls)
      expect(ranLast).toBe(1)
    }, Effect.scoped)
  )
})
