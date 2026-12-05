/**
 * Read Grok Build's session evidence only after its recorded working directory is checked against enrollment.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { SourceUnreadable } from "@beep/agent-record-model/AgentRecord"
import { AppendOnly, CaptureMethod, Cursor, Rewritten, Source, WholeFile } from "@beep/agent-record-model/Evidence"
import type { SourceReaderShape } from "@beep/agent-record-model/SourceReader"
import { Chunk, SourceFiles } from "@beep/agent-record-model/SourceReader"

import { readLines } from "./CaptureFile.task.ts"
import { GrokSessionId, GrokSummary } from "./GrokCapture.schema.ts"
import type { LocalEnrollment } from "./LocalEnrollment.schema.ts"

// The persisted update stream grows by appending lines. State and supporting logs may be replaced.
const appendFile = "updates.jsonl"
const evidenceName = /^[a-zA-Z0-9_-]+\.(?:jsonl?|txt|md)$/
const hashedName = /^[a-zA-Z0-9_-]+-[a-f0-9]{16}$/
const encodedCwd = (cwd: string) =>
  pipe(
    encodeURIComponent(cwd),
    Str.replace(/!/g, "%21"),
    Str.replace(/'/g, "%27"),
    Str.replace(/\(/g, "%28"),
    Str.replace(/\)/g, "%29"),
    Str.replace(/\*/g, "%2A")
  )

/**
 * Build a reader for an explicitly selected Grok session directory.
 *
 * @category programs
 */
export const makeGrokReader = Effect.fn("makeGrokReader")(function* (input: {
  readonly sessions: string
  readonly enrollment: LocalEnrollment
}): Effect.fn.Return<SourceReaderShape, never, FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const failed = (file: string) => (reason: string) => SourceUnreadable.make({ file, reason })
  const mayRead = Effect.fn("GrokReader.mayRead")(function* (file: string): Effect.fn.Return<void, SourceUnreadable> {
    const real = yield* fs
      .realPath(file)
      .pipe(Effect.mapError(() => failed(file)("could not resolve the session path")))
    if (real !== file) return yield* failed(file)("session path contains a symbolic link")
  })
  const scoped = (cwd: string) =>
    A.filter(input.enrollment.repositories, ({ clones }) =>
      A.some(clones, (clone) => cwd === clone || Str.startsWith(`${clone}/`)(cwd))
    )
  const folders = (root: string) =>
    fs.readDirectory(root).pipe(
      Effect.mapBoth({
        onSuccess: A.sort(Str.Order),
        onFailure: () => failed(root)("could not list the Grok session directory")
      })
    )
  const summary = Effect.fn("GrokReader.summary")(function* (input: {
    readonly source: Pick<Source, "repository" | "root">
    readonly id: string
  }): Effect.fn.Return<GrokSummary, SourceUnreadable> {
    const { source, id } = input
    const file = path.join(source.root, id, "summary.json")
    yield* mayRead(file)
    const metadata = yield* fs.readFileString(file).pipe(
      Effect.flatMap(S.decodeEffect(GrokSummary)),
      Effect.mapError(() => failed(file)("could not read Grok session metadata"))
    )
    const owners = scoped(metadata.info.cwd)
    if (metadata.info.id !== id || owners.length !== 1 || owners[0]?.repository !== source.repository)
      return yield* failed(file)("Grok session metadata did not establish ownership by the enrolled clone")
    return metadata
  })
  const rootOf = Effect.fn("GrokReader.rootOf")(function* (folder: string): Effect.fn.Return<O.Option<string>> {
    if (!hashedName.test(folder)) {
      return O.getSuccess(Result.try(() => decodeURIComponent(folder)))
    }
    const file = path.join(input.sessions, folder, ".cwd")
    return yield* mayRead(file).pipe(Effect.andThen(fs.readFileString(file)), Effect.map(Str.trim), Effect.option)
  })

  const sources: SourceReaderShape["sources"] = Effect.fn("GrokReader.sources")(
    function* (enrollment): Effect.fn.Return<ReadonlyArray<Source>, SourceUnreadable> {
      const names = (yield* fs
        .exists(input.sessions)
        .pipe(Effect.mapError(() => failed(input.sessions)("could not check the Grok store"))))
        ? yield* folders(input.sessions)
        : []
      const hashed = yield* Effect.forEach(names, rootOf, { concurrency: 1 })
      return A.flatMap(enrollment.repositories, (repository) => {
        const own = A.findFirst(input.enrollment.repositories, (record) => record.repository === repository)
        const clones = O.match(own, { onSome: (record) => record.clones, onNone: () => [] })
        const roots = A.flatMap(A.dedupe(clones), (cwd) => {
          if (scoped(cwd).length !== 1) return []
          const matching = A.filter(names, (_, index) =>
            O.exists(hashed[index] ?? O.none(), (value) => {
              const owners = scoped(value)
              return (
                owners.length === 1 &&
                owners[0]?.repository === repository &&
                (value === cwd || Str.startsWith(`${cwd}/`)(value))
              )
            })
          )
          return A.isReadonlyArrayNonEmpty(matching) ? matching : [encodedCwd(cwd)]
        })
        return A.flatMap(A.dedupe(roots), (folder) =>
          A.map([AppendOnly.make({}), Rewritten.make({})], (capture) =>
            Source.make({ harness: "Grok", repository, root: path.join(input.sessions, folder), capture })
          )
        )
      })
    }
  )

  const files: SourceReaderShape["files"] = Effect.fn("GrokReader.files")(function* (source): Effect.fn.Return<
    SourceFiles,
    SourceUnreadable
  > {
    yield* mayRead(source.root)
    const names = yield* folders(source.root)
    const ids = A.filter(names, S.is(GrokSessionId))
    const filesOf = Effect.fnUntraced(function* (
      id: string
    ): Effect.fn.Return<ReadonlyArray<string>, SourceUnreadable> {
      const folder = path.join(source.root, id)
      yield* mayRead(folder)
      const stat = yield* fs
        .stat(folder)
        .pipe(Effect.mapError(() => failed(folder)("could not inspect the session directory")))
      if (stat.type !== "Directory") return []
      yield* summary({ source, id })
      const entries = yield* folders(folder)
      const append = CaptureMethod.guards.AppendOnly(source.capture)
      return A.map(
        A.filter(entries, (name) => evidenceName.test(name) && (name === appendFile) === append),
        (name) => `${id}/${name}`
      )
    })
    const results = yield* Effect.forEach(ids, (id) => Effect.result(filesOf(id)), { concurrency: 1 })
    return SourceFiles.make({
      files: A.flatten(A.getSuccesses(results)),
      unjudged: CaptureMethod.guards.Rewritten(source.capture) ? A.getFailures(results).length : 0
    })
  })

  const read: SourceReaderShape["read"] = Effect.fn("GrokReader.read")(function* (request): Effect.fn.Return<
    O.Option<Chunk>,
    SourceUnreadable
  > {
    const { source, file, after } = request
    const [id, name, extra] = Str.split(file, "/")
    const append = CaptureMethod.guards.AppendOnly(source.capture)
    if (
      !S.is(GrokSessionId)(id) ||
      name === undefined ||
      extra !== undefined ||
      !evidenceName.test(name) ||
      (name === appendFile) !== append
    )
      return yield* failed(file)("unsupported Grok evidence path")
    yield* summary({ source, id })
    const full = path.join(source.root, file)
    yield* mayRead(full)
    if (append) {
      const from = after.pipe(
        O.filter(Cursor.guards.Bytes),
        O.map((cursor) => cursor.to),
        O.getOrElse(() => 0)
      )
      return yield* readLines({ file: full, from }).pipe(Effect.provideService(FileSystem.FileSystem, fs))
    }
    const bytes = yield* fs
      .readFile(full)
      .pipe(Effect.mapError(() => failed(full)("could not read the Grok evidence file")))
    return O.some(Chunk.make({ cursor: WholeFile.make({}), bytes }))
  })

  return { sources, files, read }
})
