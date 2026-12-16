/**
 * Pure rendering, manifest change detection, and LSP message framing helpers for catalog-domain Oxlint boundary overrides.
 *
 * @packageDocumentation
 */

import * as NodeUrl from "node:url"

import * as A from "effect/Array"
import * as Bytes from "effect/Bytes"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import type * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { UnknownValue } from "@beep/schema/Wire"

import type { Workspace } from "../../Repo.service.ts"
import { renderArray } from "../../Sync.rules.ts"
import { $I } from "../../internal/identity.ts"
import type { BoundaryConfigChange } from "./BoundaryOverrides.schema.ts"
import {
  BoundaryManifestEntry,
  BoundaryManifestSnapshot,
  catalogDomainRuleMessage
} from "./BoundaryOverrides.schema.ts"

const textEncoder = new TextEncoder()
const textDecoder = new TextDecoder()

const oxlintSchemaPath = "../../../node_modules/@effect/tsgo/oxlint-schema.json"
const rootOxlintConfigPath = "../../../.oxlintrc.json"
const overrideFileGlobs: ReadonlyArray<string> = ["src/**/*.{ts,tsx,mts,cts}", "test/**/*.{ts,tsx,mts,cts}"]
const ignoredPathSegments: ReadonlyArray<string> = [
  "node_modules",
  ".git",
  "dist",
  ".turbo",
  ".scratch",
  ".claude",
  ".wrangler",
  ".alchemy"
]
const workspaceRootSegments: ReadonlyArray<string> = ["apps", "packages"]
const nonWatchableDirSegments: ReadonlyArray<string> = [...ignoredPathSegments, "src", "test"]

const quoteString = (value: string): string =>
  O.getOrElse(UnknownValue.FromJson.encodeUnknownOption(value), () => `"${Str.replaceAll('"', '\\"')(value)}"`)

/**
 * Renders a deterministic, oxfmt-formatted override configuration for `catalogDomainConfigFile` from denied names.
 *
 * @category formatting
 */
export const renderCatalogDomainOxlintConfig = (deniedNames: ReadonlyArray<string>): string => {
  const sorted = A.sort(A.dedupe(deniedNames), Order.String)
  const pathsJson = renderArray({ indent: "            ", before: 21, after: 1 })(A.map(sorted, quoteString))
  const patternsLines = A.isReadonlyArrayEmpty(sorted)
    ? ['            "patterns": []']
    : [
        '            "patterns": [',
        "              {",
        `                "group": ${renderArray({ indent: "                ", before: 25, after: 1 })(
          A.map(sorted, (name) => quoteString(`${name}/**`))
        )},`,
        `                "message": ${quoteString(catalogDomainRuleMessage)}`,
        "              }",
        "            ]"
      ]
  return `${A.join(
    [
      "{",
      `  "$schema": ${quoteString(oxlintSchemaPath)},`,
      `  "extends": [${quoteString(rootOxlintConfigPath)}],`,
      '  "overrides": [',
      "    {",
      `      "files": [${A.join(A.map(overrideFileGlobs, quoteString), ", ")}],`,
      '      "rules": {',
      '        "eslint/no-restricted-imports": [',
      '          "error",',
      "          {",
      `            "paths": ${pathsJson},`,
      ...patternsLines,
      "          }",
      "        ]",
      "      }",
      "    }",
      "  ]",
      "}"
    ],
    "\n"
  )}\n`
}

const normalizeRelativePath = (relativePath: string): string => {
  const slashed = Str.replaceAll("\\", "/")(relativePath)
  return Str.startsWith("./")(slashed) ? Str.slice(2)(slashed) : slashed
}

const hasIgnoredSegment = (segments: ReadonlyArray<string>): boolean =>
  A.some(segments, (segment) => A.contains(ignoredPathSegments, segment))

/**
 * Whether a repository-relative path is the root manifest or a workspace `package.json` under `apps/` or `packages/`.
 *
 * @category predicates
 */
export const isBoundaryManifestPath = (relativePath: string): boolean => {
  const normalized = normalizeRelativePath(relativePath)
  if (normalized === "package.json") return true
  const segments = Str.split("/")(normalized)
  if (!Num.between({ minimum: 3, maximum: 7 })(A.length(segments))) return false
  if (O.getOrElse(A.last(segments), () => "") !== "package.json") return false
  const top = O.getOrElse(A.head(segments), () => "")
  return (top === "apps" || top === "packages") && !hasIgnoredSegment(segments)
}

const isWatchableWorkspaceDir = (normalized: string): boolean => {
  const segments = Str.split("/")(normalized)
  if (!Num.between({ minimum: 2, maximum: 4 })(A.length(segments))) return false
  const top = O.getOrElse(A.head(segments), () => "")
  if (!A.contains(workspaceRootSegments, top)) return false
  if (A.some(nonWatchableDirSegments, (segment) => A.contains(segments, segment))) return false
  const leaf = O.getOrElse(A.last(segments), () => "")
  return Str.isNonEmpty(leaf) && !Str.includes(".")(leaf)
}

/**
 * Whether a filesystem watch event (including workspace directory creation or removal) may change boundary inputs.
 *
 * @category predicates
 */
export const isBoundaryWatchEventPath = (input: {
  readonly relativePath: string
  readonly eventTag: "Create" | "Update" | "Remove"
}): boolean => {
  if (isBoundaryManifestPath(input.relativePath)) return true
  if (input.eventTag === "Update") return false
  return isWatchableWorkspaceDir(normalizeRelativePath(input.relativePath))
}

const byEntryDir: Order.Order<BoundaryManifestEntry> = Order.mapInput(
  Order.String,
  (entry: BoundaryManifestEntry) => entry.dir
)

/**
 * Builds a canonical `BoundaryManifestSnapshot` from the root workspace patterns and discovered workspaces.
 *
 * @category constructors
 */
export const snapshotFromWorkspaces = (input: {
  readonly rootWorkspaces: ReadonlyArray<string>
  readonly workspaces: ReadonlyArray<Workspace>
  readonly relativeToRoot: (absolutePath: string) => string
}): BoundaryManifestSnapshot =>
  BoundaryManifestSnapshot.make({
    rootWorkspaces: A.sort(A.dedupe(input.rootWorkspaces), Order.String),
    packages: A.sort(
      A.map(input.workspaces, (workspace) =>
        BoundaryManifestEntry.make({
          dir: normalizeRelativePath(input.relativeToRoot(workspace.dir)),
          name: workspace.manifest.name,
          family: O.flatMap(workspace.manifest.beep, (beep) => beep.family),
          context: O.flatMap(workspace.manifest.beep, (beep) => beep.context),
          layer: O.flatMap(workspace.manifest.beep, (beep) => beep.layer)
        })
      ),
      byEntryDir
    )
  })

/**
 * Whether two manifest snapshots differ in workspace membership, package names, or boundary classifications.
 *
 * @category predicates
 */
export const snapshotChanged = (input: {
  readonly before: BoundaryManifestSnapshot
  readonly after: BoundaryManifestSnapshot
}): boolean => !BoundaryManifestSnapshot.equals(input.before, input.after)

/**
 * Encodes one JSON-RPC payload as an LSP `Content-Length`-framed UTF-8 byte buffer.
 *
 * @category converting
 */
export const encodeLspMessage = (payload: unknown): Uint8Array => {
  const jsonText = O.getOrElse(UnknownValue.FromJson.encodeUnknownOption(payload), () => "{}")
  const body = textEncoder.encode(jsonText)
  const header = textEncoder.encode(`Content-Length: ${body.byteLength}\r\n\r\n`)
  return Bytes.concat([header, body])
}

const isCrlfBoundaryAt = (input: { readonly buffer: Uint8Array; readonly index: number }): boolean =>
  input.index + 3 < input.buffer.byteLength &&
  input.buffer[input.index] === 13 &&
  input.buffer[input.index + 1] === 10 &&
  input.buffer[input.index + 2] === 13 &&
  input.buffer[input.index + 3] === 10

const isLfBoundaryAt = (input: { readonly buffer: Uint8Array; readonly index: number }): boolean =>
  input.index + 1 < input.buffer.byteLength && input.buffer[input.index] === 10 && input.buffer[input.index + 1] === 10

/** Locates the end of an LSP header block (`\r\n\r\n` or `\n\n`) and returns `[headerEnd, bodyStart]`. */
const findHeaderBoundary = (
  buffer: Uint8Array
): O.Option<{ readonly headerEnd: number; readonly bodyStart: number }> => {
  for (let index = 0; index < buffer.byteLength; index += 1) {
    if (isCrlfBoundaryAt({ buffer, index })) return O.some({ headerEnd: index, bodyStart: index + 4 })
    if (isLfBoundaryAt({ buffer, index })) return O.some({ headerEnd: index, bodyStart: index + 2 })
  }
  return O.none()
}

const parseContentLength = (headerText: string): O.Option<number> =>
  Str.match(/content-length\s*:\s*(\d+)/i)(headerText).pipe(
    O.flatMap((matched) => A.get(matched, 1)),
    O.map((digits) => Number.parseInt(digits, 10)),
    O.filter((value) => Number.isSafeInteger(value) && value >= 0)
  )

const nextLspFrame = (
  buffer: Uint8Array
): O.Option<{ readonly frame: O.Option<Uint8Array>; readonly rest: Uint8Array }> => {
  const boundary = findHeaderBoundary(buffer)
  if (O.isNone(boundary)) return O.none()
  const { headerEnd, bodyStart } = boundary.value
  const headerText = textDecoder.decode(buffer.subarray(0, headerEnd))
  const contentLength = parseContentLength(headerText)
  if (O.isNone(contentLength)) {
    return O.some({ frame: O.none(), rest: buffer.subarray(bodyStart) })
  }
  const frameEnd = bodyStart + contentLength.value
  if (buffer.byteLength < frameEnd) return O.none()
  return O.some({
    frame: O.some(buffer.subarray(0, frameEnd)),
    rest: buffer.subarray(frameEnd)
  })
}

/**
 * Splits a buffered LSP byte stream into complete framed messages and trailing incomplete bytes.
 *
 * @category converting
 */
export const extractLspFrames = (
  buffer: Uint8Array
): { readonly frames: ReadonlyArray<Uint8Array>; readonly rest: Uint8Array } => {
  let cursor = buffer
  const frames: Array<Uint8Array> = []
  while (true) {
    const next = nextLspFrame(cursor)
    if (O.isNone(next)) return { frames, rest: cursor }
    if (O.isSome(next.value.frame)) {
      frames.push(next.value.frame.value)
    }
    cursor = next.value.rest
  }
}

/**
 * Extracts the decoded JSON payload of an LSP frame, returning `None` for malformed headers or JSON.
 *
 * @category converting
 */
export const decodeLspFrameJson = (frame: Uint8Array): O.Option<unknown> => {
  const boundary = findHeaderBoundary(frame)
  if (O.isNone(boundary)) return O.none()
  const body = textDecoder.decode(frame.subarray(boundary.value.bodyStart))
  return UnknownValue.FromJson.decodeUnknownOption(body)
}

class LspUriRef extends S.Opaque<LspUriRef, { readonly brand: unique symbol }>()(
  S.Struct({
    uri: S.String
  }).pipe(
    $I.annotate("LspUriRef", {
      description: "LSP parameter object carrying a document or watched-file URI."
    })
  )
) {}

class LspTriggerPayload extends S.Opaque<LspTriggerPayload, { readonly brand: unique symbol }>()(
  S.Struct({
    method: S.String,
    params: S.Record(S.String, S.Unknown).pipe(S.OptionFromOptionalKey)
  }).pipe(
    $I.annotate("LspTriggerPayload", {
      description: "JSON-RPC notification payload inspected for manifest save or file-watch triggers."
    })
  )
) {}

class LspSavedParams extends S.Opaque<LspSavedParams, { readonly brand: unique symbol }>()(
  S.Struct({
    textDocument: LspUriRef
  }).pipe(
    $I.annotate("LspSavedParams", {
      description: "Parameters of a textDocument/didSave LSP notification."
    })
  )
) {}

class LspWatchedParams extends S.Opaque<LspWatchedParams, { readonly brand: unique symbol }>()(
  S.Struct({
    changes: S.Array(LspUriRef)
  }).pipe(
    $I.annotate("LspWatchedParams", {
      description: "Parameters of a workspace/didChangeWatchedFiles LSP notification."
    })
  )
) {}

const decodeTriggerPayload = S.decodeUnknownOption(LspTriggerPayload)
const decodeSavedParams = S.decodeUnknownOption(LspSavedParams)
const decodeWatchedParams = S.decodeUnknownOption(LspWatchedParams)

const readSavedUris = (params: R.ReadonlyRecord<string, unknown>): ReadonlyArray<string> =>
  decodeSavedParams(params).pipe(
    O.map((saved) => A.of(saved.textDocument.uri)),
    O.getOrElse(A.empty<string>)
  )

const readWatchedUris = (params: R.ReadonlyRecord<string, unknown>): ReadonlyArray<string> =>
  decodeWatchedParams(params).pipe(
    O.map((watched) => A.map(watched.changes, (change) => change.uri)),
    O.getOrElse(A.empty<string>)
  )

/**
 * Reads file URIs from `textDocument/didSave` or `workspace/didChangeWatchedFiles` inside a framed LSP message.
 *
 * @category getters
 */
export const extractTriggerUrisFromLspFrame = (frame: Uint8Array): ReadonlyArray<string> => {
  const payload = decodeLspFrameJson(frame).pipe(O.flatMap(decodeTriggerPayload))
  if (O.isNone(payload) || O.isNone(payload.value.params)) return A.empty<string>()
  const { method, params } = payload.value
  if (method === "textDocument/didSave") return readSavedUris(params.value)
  if (method === "workspace/didChangeWatchedFiles") return readWatchedUris(params.value)
  return A.empty<string>()
}

class LspPublishDiagnosticsParams extends S.Opaque<LspPublishDiagnosticsParams, { readonly brand: unique symbol }>()(
  S.Struct({
    uri: S.String,
    diagnostics: S.Array(S.Unknown)
  }).pipe(
    $I.annotate("LspPublishDiagnosticsParams", {
      description: "Parameters of a textDocument/publishDiagnostics LSP notification."
    })
  )
) {}

class LspPublishDiagnosticsFrame extends S.Opaque<LspPublishDiagnosticsFrame, { readonly brand: unique symbol }>()(
  S.Struct({
    method: S.String,
    params: LspPublishDiagnosticsParams
  }).pipe(
    $I.annotate("LspPublishDiagnosticsFrame", {
      description: "LSP notification carrying published diagnostics for one document."
    })
  )
) {}

class LspServerResult extends S.Opaque<LspServerResult, { readonly brand: unique symbol }>()(
  S.Struct({
    serverInfo: S.Record(S.String, S.Unknown)
  }).pipe(
    $I.annotate("LspServerResult", {
      description: "LSP initialize response result containing serverInfo metadata."
    })
  )
) {}

class LspServerInfoFrame extends S.Opaque<LspServerInfoFrame, { readonly brand: unique symbol }>()(
  S.Struct({
    result: LspServerResult
  }).pipe(
    $I.annotate("LspServerInfoFrame", {
      description: "LSP initialize response carrying server metadata."
    })
  )
) {}

const decodePublishDiagnostics = S.decodeUnknownOption(LspPublishDiagnosticsFrame)
const decodeServerInfo = S.decodeUnknownOption(LspServerInfoFrame)

/**
 * Reads the LSP method name and diagnostic count summary when tracing an outgoing server message.
 *
 * @category getters
 */
export const summarizeServerLspFrame = (
  frame: Uint8Array
): O.Option<{
  readonly kind: "ServerInfo" | "PublishDiagnostics"
  readonly detail: R.ReadonlyRecord<string, unknown>
}> => {
  const parsed = decodeLspFrameJson(frame)
  if (O.isNone(parsed)) return O.none()
  const diagnostics = decodePublishDiagnostics(parsed.value).pipe(
    O.filter((message) => message.method === "textDocument/publishDiagnostics")
  )
  if (O.isSome(diagnostics)) {
    return O.some({
      kind: "PublishDiagnostics" as const,
      detail: {
        uri: diagnostics.value.params.uri,
        count: A.length(diagnostics.value.params.diagnostics)
      }
    })
  }
  return O.map(decodeServerInfo(parsed.value), (info) => ({
    kind: "ServerInfo" as const,
    detail: info.result.serverInfo
  }))
}

/**
 * Builds the `workspace/didChangeWatchedFiles` notification payload for an updated boundary override file.
 *
 * @category constructors
 */
export const didChangeWatchedFilesPayload = (change: BoundaryConfigChange): unknown => ({
  jsonrpc: "2.0",
  method: "workspace/didChangeWatchedFiles",
  params: {
    changes: [
      {
        uri: change.uri,
        // LSP FileChangeType: 1 = Created, 2 = Changed
        type: change.created ? 1 : 2
      }
    ]
  }
})

/**
 * Converts an absolute filesystem path into a canonical `file://` URI.
 *
 * @category converting
 */
export const fileUriOf = (absolutePath: string): string => NodeUrl.pathToFileURL(absolutePath).href

const toFilePath = O.liftThrowable(NodeUrl.fileURLToPath)

/**
 * Extracts a filesystem path from a `file://` URI, returning `None` for non-file or malformed URIs.
 *
 * @category converting
 */
export const pathFromFileUri = (uri: string): O.Option<string> =>
  Str.startsWith("file://")(uri) ? toFilePath(uri) : O.none()

/**
 * Normalizes a filesystem path or `file://` URI to a repository-relative path when inside the repo root.
 *
 * @category converting
 */
const resolveRawEventPath = (eventPath: string): O.Option<string> =>
  Str.startsWith("file://")(eventPath) ? pathFromFileUri(eventPath) : O.some(eventPath)

const isInsideRepoPath = (normalized: string): boolean =>
  Str.isNonEmpty(normalized) && normalized !== "." && normalized !== ".." && !Str.startsWith("../")(normalized)

/**
 * Normalizes a filesystem path or `file://` URI to a repository-relative path when inside the repo root.
 *
 * @category converting
 */
export const normalizeEventPath = (input: {
  readonly eventPath: string
  readonly relativeToRoot: (absolutePath: string) => string
}): O.Option<string> =>
  resolveRawEventPath(input.eventPath).pipe(
    O.map((raw) => (Str.startsWith("/")(raw) ? input.relativeToRoot(raw) : raw)),
    O.map(normalizeRelativePath),
    O.filter(isInsideRepoPath)
  )
