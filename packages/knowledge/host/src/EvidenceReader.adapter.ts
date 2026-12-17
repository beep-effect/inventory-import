/**
 * `EvidenceReader` on GitHub: the excerpt a cited pointer names, read from the knowledge model's repository, with the
 * SHA-256 digest of its bytes. A pointer the repository does not hold is none; a repository that could not be reached
 * is a `StorageUnavailable`, never none.
 *
 * **Details**
 *
 * decision: 2026-12-17-the-model-worker-reads-github-for-evidence-and-plans
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import type * as HttpClient from "effect/http/HttpClient"

import type { StorageUnavailable } from "@inventory/kernel/Storage"
import { Pointer } from "@inventory/knowledge-contract/values/Pointer.value"
import { Span } from "@inventory/knowledge-contract/values/Span.value"
import type { EvidenceReaderShape, Excerpt } from "@inventory/knowledge-domain/WorkItem/EvidenceReader.port"
import { EvidenceReader } from "@inventory/knowledge-domain/WorkItem/EvidenceReader.port"

import { GitHubReads, GitHubReadsLive, contentDigest, unreadable } from "./internal/gitHubReads.ts"
import { PlanTable } from "./internal/goalFiles.ts"

/** The cited range of a file's text, none when the span runs past its end. */
const citedRange: {
  (text: string, span: Span): O.Option<string>
  (span: Span): (text: string) => O.Option<string>
} = dual(2, (text: string, span: Span): O.Option<string> => {
  const pieces = span.unit === "Line" ? A.fromIterable(Str.linesWithSeparators(text)) : A.fromIterable(text)
  return span.end > A.length(pieces)
    ? O.none()
    : O.some(A.join(A.take(A.drop(pieces, span.start), span.end - span.start), ""))
})

/** An excerpt and the digest of its UTF-8 bytes, its author unknown: GitHub does not say which session wrote it. */
const excerptOf = (text: string): Excerpt => ({
  excerpt: text,
  digest: contentDigest(new TextEncoder().encode(text)),
  author: O.none()
})

/**
 * `EvidenceReader` over the knowledge model's GitHub repository (`KnowledgeGitHub`'s settings and an `HttpClient`).
 *
 * **Details**
 *
 * - `GitRange`: the span of the file at the cited commit, in lines or code points; none when the file or the span is
 *   not there.
 * - `PullRequest`: the pull request's title and description.
 * - `CheckRun`: the run's name, status, conclusion and output; none when the run checked another commit.
 * - `PlanRow`: the step's row of the goal's plan at the cited commit; none when the plan has no such step.
 * - `SessionSegment`: none. The Worker does not read the agent record, so the pointer cannot be opened here.
 *
 * Every excerpt's digest is the SHA-256 of its UTF-8 bytes. Only the organization the repository belongs to reads
 * from it: any other organization's pointer is none.
 *
 * **Gotchas**
 *
 * A token missing from the settings fails the layer with a `ConfigError` at start.
 *
 * @category layers
 */
export const EvidenceReaderGitHub: Layer.Layer<EvidenceReader, Config.ConfigError, HttpClient.HttpClient> =
  Layer.effect(
    EvidenceReader,
    Effect.gen(function* () {
      const github = yield* GitHubReads
      const open: EvidenceReaderShape["open"] = Effect.fn("EvidenceReader.open")(function* (request): Effect.fn.Return<
        O.Option<Excerpt>,
        StorageUnavailable
      > {
        if (request.organizationId !== github.organizationId) return O.none()
        return yield* Pointer.match(request.pointer, {
          GitRange: (range) =>
            github.file({ path: range.path, ref: range.commit }).pipe(
              Effect.map((bytes) =>
                bytes.pipe(
                  O.flatMap((found) => citedRange(new TextDecoder().decode(found), Span.make(range.span))),
                  O.map(excerptOf)
                )
              )
            ),
          PullRequest: (cited) =>
            github
              .pullRequest(cited.number)
              .pipe(Effect.map(O.map((pull) => excerptOf(A.join([pull.title, ...O.toArray(pull.body)], "\n\n"))))),
          CheckRun: (cited) =>
            github.checkRun(cited.runId).pipe(
              Effect.map((run) =>
                run.pipe(
                  O.filter((found) => found.head_sha === cited.commit),
                  O.map((found) =>
                    excerptOf(
                      A.join(
                        [
                          found.name,
                          found.status,
                          ...O.toArray(found.conclusion),
                          ...O.toArray(found.output.title),
                          ...O.toArray(found.output.summary)
                        ],
                        "\n"
                      )
                    )
                  )
                )
              )
            ),
          PlanRow: (cited) =>
            github.file({ path: `goals/${cited.goal}/PLAN.md`, ref: cited.commit }).pipe(
              Effect.flatMap((bytes) =>
                bytes.pipe(
                  O.map((found) => S.decodeEffect(PlanTable)(new TextDecoder().decode(found))),
                  Effect.transposeOption,
                  unreadable
                )
              ),
              Effect.map((table) =>
                table.pipe(
                  O.flatMap((rows) => A.findFirst(rows, (row) => row.step === cited.step)),
                  O.map((row) => excerptOf(row.line))
                )
              )
            ),
          SessionSegment: () => Effect.succeedNone
        })
      })
      return EvidenceReader.of({ open })
    })
  ).pipe(Layer.provide(GitHubReadsLive))
