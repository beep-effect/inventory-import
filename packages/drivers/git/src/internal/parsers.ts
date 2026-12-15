/**
 * Git command output parsers, preserving each command's framing and path rules.
 *
 * **Details**
 *
 * Status and name-status rename tokens have opposite path ordering. Config values and log author fields may be empty;
 * pathname tokens cannot contain NUL. These parsers keep separate wire-format contracts on purpose.
 *
 * The entry parsers (`parseNameStatus`, `parseStatus`, `parseWorktreeList`, `parseLsTree`, `parseLsFiles`, the
 * `parseLog` family, `parseRevListCount`, `parseMergeTree`, `parseUpstream`, `parseNotesList`, `parseObjectId`,
 * `parseForEachRef`) FAIL CLOSED: they answer a `Result` whose failure names the offending record, and the service
 * maps that to a `GitCommandError` instead of inventing a plausible-looking entry. The plain path-list parsers
 * (`parseNulSeparated`, `parseConfigGetAll`) have no record structure to violate and stay total.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import { dual, pipe } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils/withStatics"
import { getSomesStruct } from "@beep/utils/Option"

import {
  BranchEntry,
  CommitInfo,
  CommitLogEntry,
  ConfigListEntry,
  LsFilesEntry,
  LsRemoteEntry,
  LsTreeEntry,
  MergeTreeResult,
  NameStatusCode,
  NameStatusEntry,
  NoteEntry,
  RefEntry,
  StashEntry,
  StatusEntry,
  SubmoduleState,
  SubmoduleStatusEntry,
  WorktreeEntry
} from "../GitModels.schema.ts"

/**
 * Splits `-z` (NUL-terminated) output into its entries, dropping the empty ones.
 *
 * **Example** (Read NUL-terminated paths)
 *
 * ```ts
 * import { parseNulSeparated } from "./parsers.ts"
 *
 * parseNulSeparated("src/a.ts\0src/b.ts\0")
 * // => ["src/a.ts", "src/b.ts"]
 * ```
 *
 * @category converting
 */
export const parseNulSeparated = (output: string): ReadonlyArray<string> =>
  pipe(output, Str.split("\0"), A.filter(Str.isNonEmpty))

/**
 * Splits `git config --get-all -z` output into its values, keeping empty ones.
 *
 * **Details**
 *
 * Config values may be empty; only the final NUL terminator is discarded. Empty output is no values.
 *
 * **Example** (Retain an empty config value)
 *
 * ```ts
 * import { parseConfigGetAll } from "./parsers.ts"
 *
 * parseConfigGetAll("\0enabled\0")
 * // => ["", "enabled"]
 * ```
 *
 * @category converting
 */
export const parseConfigGetAll = (output: string): ReadonlyArray<string> => {
  if (Str.isEmpty(output)) return []
  const tokens = Str.split(output, "\0")
  return Str.endsWith("\0")(output) ? A.dropRight(tokens, 1) : tokens
}

/** How many characters of a record a failure message quotes before it cuts the rest. */
const QUOTED_RECORD_LIMIT = 80

/** A record written as a JSON string, for a failure message that quotes it. */
const RecordQuote = S.fromJsonString(S.String).pipe(withStatics((schema) => ({ encodeOption: S.encodeOption(schema) })))

/** A record as a failure message quotes it: JSON-quoted, and cut after {@link QUOTED_RECORD_LIMIT} characters. */
const quoteRecord = (record: string): string => {
  const shown = record.length > QUOTED_RECORD_LIMIT ? `${Str.slice(0, QUOTED_RECORD_LIMIT)(record)}…` : record
  const encoded = A.getSomes([RecordQuote.encodeOption(shown)])
  return pipe(encoded, A.append(`"${shown}"`), A.headNonEmpty)
}

/** The text with its leading and trailing whitespace taken off. */
const stripOuterSpace = Str.replace(/^\s+|\s+$/g, "")

/** The `-z` records of an output, its final NUL dropped; output that does not end with one fails. */
const nulRecords: {
  (what: string): (output: string) => Result.Result<ReadonlyArray<string>, string>
  (output: string, what: string): Result.Result<ReadonlyArray<string>, string>
} = dual(2, (output: string, what: string): Result.Result<ReadonlyArray<string>, string> => {
  if (Str.isEmpty(output)) return Result.succeed([])
  if (!Str.endsWith("\0")(output)) {
    const tail = Str.slice(-QUOTED_RECORD_LIMIT)(output)
    return Result.fail(
      `${what} output did not end with a NUL terminator (truncated, or not -z output): ${quoteRecord(tail)}`
    )
  }
  const tokens = Str.split(output, "\0")
  const records = A.dropRight(tokens, 1)
  return Result.succeed(records)
})

/** Every record read by one reader, failing with the first record that does not read. */
const parseRecords: {
  <B>(
    parseRecord: (record: string) => Result.Result<B, string>
  ): (records: ReadonlyArray<string>) => Result.Result<ReadonlyArray<B>, string>
  <B>(
    records: ReadonlyArray<string>,
    parseRecord: (record: string) => Result.Result<B, string>
  ): Result.Result<ReadonlyArray<B>, string>
} = dual(
  2,
  <B>(
    records: ReadonlyArray<string>,
    parseRecord: (record: string) => Result.Result<B, string>
  ): Result.Result<ReadonlyArray<B>, string> => {
    const parsed = A.map(records, (record) => parseRecord(record))
    return Result.all(parsed)
  }
)

/** Where a walk over tokens stands: one token and its position. */
interface Cursor {
  readonly index: number
  readonly token: string
}

/** One record read at a cursor, and the position the next record starts at. */
interface Step<B> {
  readonly entry: B
  readonly next: number
}

/** A walk over tokens whose records take a varying number of them: where it starts, and how a record is read. */
interface Walk<B> {
  readonly tokens: ReadonlyArray<string>
  readonly start: number
  readonly readAt: (cursor: Cursor) => Result.Result<Step<B>, string>
}

/** Reads records one after another until the tokens run out, failing with the first record that does not read. */
const walkRecords = <B>(walk: Walk<B>): Result.Result<ReadonlyArray<B>, string> => {
  const reads = A.unfold(O.some(walk.start), (position: O.Option<number>) =>
    position.pipe(
      O.flatMap((index) => A.get(walk.tokens, index).pipe(O.map((token) => walk.readAt({ index, token })))),
      O.map(
        (read) =>
          [Result.map(read, (step) => step.entry), Result.getSuccess(read).pipe(O.map((step) => step.next))] as const
      )
    )
  )
  return Result.all(reads)
}

/** The non-empty tokens from a position up to the next empty one or the end. */
const tokensUntilEmpty: {
  (from: number): (tokens: ReadonlyArray<string>) => ReadonlyArray<string>
  (tokens: ReadonlyArray<string>, from: number): ReadonlyArray<string>
} = dual(2, (tokens: ReadonlyArray<string>, from: number): ReadonlyArray<string> =>
  A.unfold(from, (index: number) =>
    A.get(tokens, index).pipe(
      O.filter(Str.isNonEmpty),
      O.map((token) => [token, index + 1] as const)
    )
  )
)

/** The field at a position of a split record, or the empty string past its end. */
const fieldAt: {
  (index: number): (fields: ReadonlyArray<string>) => string
  (fields: ReadonlyArray<string>, index: number): string
} = dual(2, (fields: ReadonlyArray<string>, index: number): string =>
  pipe(fields, A.drop(index), A.take(1), A.join(""))
)

/** A tab-split record: its space-separated header and everything after the first tab. */
interface TabbedRecord {
  readonly header: ReadonlyArray<string>
  readonly path: string
}

/** A record split at its first tab; none when it has no tab, or does not carry three header fields and a path. */
const splitAtTab = (record: string): O.Option<TabbedRecord> =>
  Str.indexOf("\t")(record).pipe(
    O.map((tabIndex) => ({
      header: pipe(record, Str.slice(0, tabIndex), Str.split(" ")),
      path: Str.slice(tabIndex + 1)(record)
    })),
    O.filter((tabbed) => tabbed.header.length === 3 && Str.isNonEmpty(tabbed.path))
  )

/** Decodes an ls-tree record's fields, refusing an object type a tree cannot hold. */
const lsTreeInput = S.decodeUnknownOption(S.Struct(LsTreeEntry.fields))

/** One `<mode> <type> <oid>\t<path>` record of `git ls-tree -z`. */
const lsTreeEntryOf = (record: string): Result.Result<LsTreeEntry, string> =>
  splitAtTab(record).pipe(
    O.flatMap((tabbed) =>
      O.all({ mode: A.get(tabbed.header, 0), type: A.get(tabbed.header, 1), oid: A.get(tabbed.header, 2) }).pipe(
        O.flatMap((fields) => lsTreeInput({ ...fields, path: tabbed.path }))
      )
    ),
    O.map((fields) => LsTreeEntry.make(fields)),
    Result.fromOption(() => `an ls-tree record was not \`<mode> <type> <oid>\\t<path>\`: ${quoteRecord(record)}`)
  )

/**
 * Parses `git ls-tree -r -z` output into its entries, failing closed on a malformed record.
 *
 * **Details**
 *
 * Each NUL-terminated entry is `<mode> <type> <oid>\t<path>`. `path` is everything after the first tab, so a path
 * containing spaces or newlines is preserved intact. A record missing its tab, carrying other than three header
 * fields, or naming an object type git's tree format cannot emit fails the whole parse.
 *
 * **Example** (Read a tracked tree entry)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as O from "effect/Option"
 * import * as Result from "effect/Result"
 *
 * import { parseLsTree } from "./parsers.ts"
 *
 * parseLsTree("100644 blob abc\tsrc/a.ts\0").pipe(Result.map(A.map((entry) => entry.path)), Result.getSuccess)
 * // => O.some(["src/a.ts"])
 * ```
 *
 * **Example** (Refuse a record without its object id)
 *
 * ```ts
 * import * as Result from "effect/Result"
 *
 * import { parseLsTree } from "./parsers.ts"
 *
 * Result.isFailure(parseLsTree("100644\tfile\0"))
 * // => true
 * ```
 *
 * @category converting
 */
export const parseLsTree = (output: string): Result.Result<ReadonlyArray<LsTreeEntry>, string> =>
  nulRecords(output, "ls-tree").pipe(Result.flatMap(parseRecords(lsTreeEntryOf)))

/** git's one-letter name-status codes, each with the change kind it decodes to. */
const NAME_STATUS_CODES: R.ReadonlyRecord<string, NameStatusCode> = {
  A: NameStatusCode.Enum.Added,
  B: NameStatusCode.Enum.Broken,
  C: NameStatusCode.Enum.Copied,
  D: NameStatusCode.Enum.Deleted,
  M: NameStatusCode.Enum.Modified,
  R: NameStatusCode.Enum.Renamed,
  T: NameStatusCode.Enum.TypeChanged,
  U: NameStatusCode.Enum.Unmerged,
  X: NameStatusCode.Enum.Unknown
}

/** A name-status code token: one status letter, then the similarity digits a rename or copy carries. */
const NAME_STATUS_CODE_TOKEN = /^([ABCDMRTUX])(\d*)$/

/** A rename or copy's similarity digits, as a whole number. */
const SimilarityScore = S.FiniteFromString.check(S.isInt(), S.isGreaterThanOrEqualTo(0)).pipe(
  withStatics((schema) => ({ decodeUnknownOption: S.decodeUnknownOption(schema) }))
)

/** A name-status code decoded: the change kind, and the similarity score a rename or copy carries. */
interface DecodedCode {
  readonly status: NameStatusCode
  readonly score: O.Option<number>
}

/** Whether a change kind names a pair of paths: a rename or a copy. */
const carriesPair = (status: NameStatusCode): boolean =>
  NameStatusCode.is.Renamed(status) || NameStatusCode.is.Copied(status)

/** The decoded code, its digits read as the score only for a rename or copy that carries them. */
const withScore: {
  (digits: string): (status: NameStatusCode) => O.Option<DecodedCode>
  (status: NameStatusCode, digits: string): O.Option<DecodedCode>
} = dual(2, (status: NameStatusCode, digits: string): O.Option<DecodedCode> =>
  carriesPair(status) && Str.isNonEmpty(digits)
    ? SimilarityScore.decodeUnknownOption(digits).pipe(O.map((score) => ({ status, score: O.some(score) })))
    : O.some({ status, score: O.none() })
)

/** Decodes a name-status code token; none for a code git does not emit. */
const nameStatusOf = (code: string): O.Option<DecodedCode> => {
  const digits = Str.slice(1)(code)
  return Str.match(NAME_STATUS_CODE_TOKEN)(code).pipe(
    O.flatMap((matched) => A.get(matched, 1)),
    O.flatMap((letter) => R.get(NAME_STATUS_CODES, letter)),
    O.flatMap((status) => withScore(status, digits))
  )
}

/** A name-status record being read: the tokens, where its code stands, and the code decoded. */
interface NameStatusRead {
  readonly tokens: ReadonlyArray<string>
  readonly cursor: Cursor
  readonly decoded: DecodedCode
}

/** The record's entry, when the path tokens its code declares are present and non-empty. */
const nameStatusEntryOf = (read: NameStatusRead): O.Option<NameStatusEntry> => {
  const { score, status } = read.decoded
  const first = A.get(read.tokens, read.cursor.index + 1).pipe(O.filter(Str.isNonEmpty))
  const second = A.get(read.tokens, read.cursor.index + 2).pipe(O.filter(Str.isNonEmpty))
  return carriesPair(status)
    ? O.all([first, second]).pipe(
        O.map(([oldPath, path]) => NameStatusEntry.make({ status, oldPath, path, ...getSomesStruct({ score }) }))
      )
    : first.pipe(O.map((path) => NameStatusEntry.make({ status, path })))
}

/** Reads the name-status record whose code stands at the cursor. */
const nameStatusRecordOf = (read: NameStatusRead): Result.Result<Step<NameStatusEntry>, string> => {
  const width = carriesPair(read.decoded.status) ? 2 : 1
  return nameStatusEntryOf(read).pipe(
    O.map((entry) => ({ entry, next: read.cursor.index + 1 + width })),
    Result.fromOption(
      () =>
        `a name-status record carried fewer path tokens than its code ${quoteRecord(read.cursor.token)} declares (${width})`
    )
  )
}

/** The name-status record reader over one token list. */
const nameStatusRecordAt =
  (tokens: ReadonlyArray<string>) =>
  (cursor: Cursor): Result.Result<Step<NameStatusEntry>, string> =>
    nameStatusOf(cursor.token).pipe(
      O.match({
        onNone: () =>
          Result.fail(`a name-status record opened with a code git does not emit: ${quoteRecord(cursor.token)}`),
        onSome: (decoded) => nameStatusRecordOf({ tokens, cursor, decoded })
      })
    )

/** Reads name-status tokens: `<code>\0<path>\0`, or `<R|C><score>\0<old>\0<new>\0` for a rename or copy. */
const parseNameStatusTokens = (tokens: ReadonlyArray<string>): Result.Result<ReadonlyArray<NameStatusEntry>, string> =>
  walkRecords({ tokens, start: 0, readAt: nameStatusRecordAt(tokens) })

/**
 * Parses `git diff --name-status -z` output into its entries, failing closed on a malformed record.
 *
 * **Details**
 *
 * A plain entry is two NUL tokens (`<code>`, `<path>`); a rename or copy entry is three (`<R|C><score>`, `<oldPath>`,
 * `<newPath>`). The code's first character carries the status, decoded to a `NameStatusCode` word (`R` is `Renamed`),
 * and a rename or copy's digits decode to `score`. A code git does not emit, a record short of its path tokens, or
 * output without its trailing NUL fails the whole parse rather than inventing an entry.
 *
 * **Example** (Read a renamed path)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as O from "effect/Option"
 * import * as Result from "effect/Result"
 *
 * import { parseNameStatus } from "./parsers.ts"
 *
 * parseNameStatus("R100\0old.ts\0new.ts\0").pipe(
 *   Result.map(A.map((entry) => [entry.status, entry.oldPath, entry.path, entry.score])),
 *   Result.getSuccess
 * )
 * // => O.some([["Renamed", "old.ts", "new.ts", 100]])
 * ```
 *
 * **Example** (Refuse a rename missing its new path)
 *
 * ```ts
 * import * as Result from "effect/Result"
 *
 * import { parseNameStatus } from "./parsers.ts"
 *
 * Result.isFailure(parseNameStatus("R100\0old.ts\0"))
 * // => true
 * ```
 *
 * @category converting
 */
export const parseNameStatus = (output: string): Result.Result<ReadonlyArray<NameStatusEntry>, string> =>
  nulRecords(output, "name-status").pipe(Result.flatMap(parseNameStatusTokens))

/** The token each log record opens with. */
const LOG_RECORD_SEPARATOR = "\0"

/** The fields a log record's header holds, its sha included, before the optional body field. */
const LOG_HEADER_FIELDS = 6

/** The paths a log record's body lists, and its name-status records when the listing asked for them. */
interface LogBody {
  readonly paths: ReadonlyArray<string>
  readonly changes: O.Option<ReadonlyArray<NameStatusEntry>>
}

/** How a log listing is read: its body tokens' reader, and whether a `%b` field follows the subject. */
interface LogFormat {
  readonly readBody: (body: ReadonlyArray<string>) => Result.Result<LogBody, string>
  readonly includeBody: boolean
}

/**
 * Which `GitCommand.log` listing a parser reads: `--name-status` records or bare paths, and with or without the `%b`
 * body field.
 */
interface LogShape {
  readonly nameStatus: boolean
  readonly includeBody: boolean
}

/** A `--name-only` body: the tokens are the paths. */
const nameOnlyBody = (body: ReadonlyArray<string>): Result.Result<LogBody, string> =>
  Result.succeed({ paths: body, changes: O.none() })

/** A `--name-status` body: the tokens are name-status records, and the paths are each change's new path. */
const nameStatusBody = (body: ReadonlyArray<string>): Result.Result<LogBody, string> =>
  parseNameStatusTokens(body).pipe(
    Result.map((changes) => ({ paths: A.map(changes, (change) => change.path), changes: O.some(changes) }))
  )

/** A log record's header fields, read by position so empty author fields and an empty subject survive. */
interface LogHeader {
  readonly authoredAtIso: string
  readonly committedAtIso: string
  readonly authorName: string
  readonly authorEmail: string
  readonly subject: string
  readonly message: O.Option<string>
}

/** A log listing being read: its format and its tokens. */
interface LogRead {
  readonly format: LogFormat
  readonly tokens: ReadonlyArray<string>
}

/** The header of the log record whose sha stands at a position; it fails when the format's fields are not all there. */
const logHeaderAt =
  (read: LogRead) =>
  (index: number): Result.Result<LogHeader, string> => {
    const field = (offset: number): O.Option<string> => A.get(read.tokens, index + 1 + offset)
    const message = read.format.includeBody ? field(5).pipe(O.map((body) => O.some(body))) : O.some(O.none<string>())
    return O.all({
      authoredAtIso: field(0),
      committedAtIso: field(1),
      authorName: field(2),
      authorEmail: field(3),
      subject: field(4),
      message
    }).pipe(Result.fromOption(() => "a log record carried fewer fields than the format declares"))
  }

/** A log record with its header read: the listing, where its sha stands, and the header. */
interface LogRecordRead {
  readonly read: LogRead
  readonly cursor: Cursor
  readonly header: LogHeader
}

/** The record's body tokens, the first without git's separating newline, and the position after them. */
const logBodyOf = (record: LogRecordRead): { readonly body: ReadonlyArray<string>; readonly next: number } => {
  const from = record.cursor.index + LOG_HEADER_FIELDS + (record.read.format.includeBody ? 1 : 0)
  const tokens = tokensUntilEmpty(record.read.tokens, from)
  const body = A.map(tokens, (token, position) => (position === 0 ? Str.replace(/^\n/, "")(token) : token))
  return { body, next: from + tokens.length + 1 }
}

/** Reads the rest of a log record from its header: both dates decoded, then its body. */
const logRecordOf = (record: LogRecordRead): Result.Result<Step<CommitLogEntry>, string> => {
  const { header } = record
  const dates = O.all({
    authoredAt: DateTime.make(header.authoredAtIso),
    committedAt: DateTime.make(header.committedAtIso)
  })
  if (O.isNone(dates)) {
    return Result.fail(
      `a log record carried an undecodable date ("${header.authoredAtIso}", "${header.committedAtIso}")`
    )
  }
  const { body, next } = logBodyOf(record)
  return record.read.format.readBody(body).pipe(
    Result.map((read) => ({
      entry: CommitLogEntry.make({
        sha: record.cursor.token,
        authoredAt: dates.value.authoredAt,
        committedAt: dates.value.committedAt,
        authorName: header.authorName,
        authorEmail: header.authorEmail,
        subject: header.subject,
        paths: read.paths,
        ...getSomesStruct({ changes: read.changes, body: header.message })
      }),
      next
    }))
  )
}

/** The log record reader over one listing. */
const logRecordAt =
  (read: LogRead) =>
  (cursor: Cursor): Result.Result<Step<CommitLogEntry>, string> =>
    logHeaderAt(read)(cursor.index).pipe(Result.flatMap((header) => logRecordOf({ read, cursor, header })))

/** The parser of a log listing in one format. */
const parseLogWith =
  (format: LogFormat) =>
  (output: string): Result.Result<ReadonlyArray<CommitLogEntry>, string> => {
    if (Str.isEmpty(output)) return Result.succeed([])
    if (!Str.startsWith(LOG_RECORD_SEPARATOR)(output)) {
      return Result.fail("log output did not open with a record separator")
    }
    const tokens = Str.split(output, "\0")
    return walkRecords({ tokens, start: 1, readAt: logRecordAt({ format, tokens }) })
  }

/**
 * Parses `GitCommand.log`'s `--name-only` output into its commits, failing closed on a malformed record.
 *
 * **Details**
 *
 * Each record opens with NUL, followed by six NUL-terminated header fields (sha, both dates, author name and email,
 * subject). Only when the commit touched something does git add `\n` and one NUL-terminated path each. The next empty
 * token opens the next record; pathnames cannot be empty or contain NUL. Header fields are read by position, so empty
 * author fields and an empty subject are preserved. Only the first path loses git's one separator newline; every
 * other pathname byte, including `\x1e`, survives. The subject `%s` is folded onto one line, and no commit-message
 * byte is a NUL, so the header fields stay unambiguous. Empty stdout is an empty log, as for a pathspec no commit
 * touched. Both dates have to decode, and a header that does not carry its six fields fails the whole parse.
 *
 * **Example** (Read an empty commit listing)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import * as Result from "effect/Result"
 *
 * import { parseLog } from "./parsers.ts"
 *
 * Result.getSuccess(parseLog(""))
 * // => O.some([])
 * ```
 *
 * @category converting
 */
export const parseLog: (output: string) => Result.Result<ReadonlyArray<CommitLogEntry>, string> = parseLogWith({
  readBody: nameOnlyBody,
  includeBody: false
})

/**
 * Parses `GitCommand.log`'s `--name-status` output into its commits, each with its changes.
 *
 * **Details**
 *
 * The same six-field header walk as {@link parseLog}, with each record's body read as the `<code>\0<path>\0` /
 * `R<score>\0<old>\0<new>\0` tokens {@link parseNameStatus} decodes. Every entry carries `changes`, and its `paths` is
 * the new path of each change. A code git does not emit or a record short of its path tokens fails the whole parse.
 *
 * **Example** (Read a commit that renamed a file)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as O from "effect/Option"
 * import * as Result from "effect/Result"
 *
 * import { parseLogNameStatus } from "./parsers.ts"
 *
 * // `\u0000` rather than `\0`: a NUL escape followed by a digit would read as an octal escape.
 * const header =
 *   "\u0000abc\u00002026-01-01T00:00:00Z\u00002026-01-01T00:00:00Z\u0000Ada\u0000ada@example.com\u0000move\u0000"
 * const output = `${header}\nR100\u0000old.ts\u0000new.ts\u0000`
 * parseLogNameStatus(output).pipe(Result.map(A.map((entry) => [entry.subject, entry.paths])), Result.getSuccess)
 * // => O.some([["move", ["new.ts"]]])
 * ```
 *
 * @category converting
 */
export const parseLogNameStatus: (output: string) => Result.Result<ReadonlyArray<CommitLogEntry>, string> =
  parseLogWith({ readBody: nameStatusBody, includeBody: false })

/**
 * The `GitCommand.log` parser for a listing's shape: {@link parseLog} or {@link parseLogNameStatus} for the body, and
 * with `includeBody` the seventh `%b` header field read into each entry's `body`.
 *
 * **Details**
 *
 * A listing read with `omitPaths` has no body tokens at all, which either body reader answers as `paths: []`. With
 * `includeBody` the body field is kept raw, its trailing newline included, and an empty `%b` is `""`. A body may carry
 * newlines but never a NUL.
 *
 * **Example** (Read a commit's body)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as O from "effect/Option"
 * import * as Result from "effect/Result"
 *
 * import { parseLogFor } from "./parsers.ts"
 *
 * // `\u0000` rather than `\0`: a NUL escape followed by a digit would read as an octal escape.
 * const header =
 *   "\u0000abc\u00002026-01-01T00:00:00Z\u00002026-01-01T00:00:00Z\u0000Ada\u0000ada@example.com\u0000feat: x"
 * const parse = parseLogFor({ nameStatus: false, includeBody: true })
 * parse(`${header}\u0000why it changed\n\u0000`).pipe(
 *   Result.map(A.map((entry) => [entry.subject, entry.body, entry.paths])),
 *   Result.getSuccess
 * )
 * // => O.some([["feat: x", "why it changed\n", []]])
 * ```
 *
 * @category converting
 */
export const parseLogFor = (
  shape: LogShape
): ((output: string) => Result.Result<ReadonlyArray<CommitLogEntry>, string>) =>
  parseLogWith({ readBody: shape.nameStatus ? nameStatusBody : nameOnlyBody, includeBody: shape.includeBody })

/** A count as `git rev-list --count` prints it: decimal digits only, read as a whole number. */
const DecimalCount = S.String.check(S.isPattern(/^\d+$/)).pipe(
  S.decodeTo(S.Int, SchemaTransformation.numberFromString),
  withStatics((schema) => ({ decodeUnknownOption: S.decodeUnknownOption(schema) }))
)

/**
 * Parses `GitCommand.revListCount`'s output: one decimal count, its surrounding whitespace removed.
 *
 * **Details**
 *
 * Anything else (an empty answer, a sign, a word) fails closed rather than reading as zero.
 *
 * **Example** (Read a commit count)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import * as Result from "effect/Result"
 *
 * import { parseRevListCount } from "./parsers.ts"
 *
 * [Result.getSuccess(parseRevListCount("12\n")), Result.isFailure(parseRevListCount(""))]
 * // => [O.some(12), true]
 * ```
 *
 * @category converting
 */
export const parseRevListCount = (output: string): Result.Result<number, string> => {
  const trimmed = stripOuterSpace(output)
  return DecimalCount.decodeUnknownOption(trimmed).pipe(
    Result.fromOption(() => `expected one decimal count, received ${quoteRecord(output)}`)
  )
}

/** One full lowercase object id: 40 hex digits (SHA-1) or 64 (SHA-256). */
const ObjectId = S.String.check(S.isPattern(/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/)).pipe(
  withStatics((schema) => ({ is: S.is(schema) }))
)

/**
 * Whether a string is one full lowercase object id: 40 hex digits (SHA-1) or 64 (SHA-256).
 *
 * **Example** (Recognize a full object id)
 *
 * ```ts
 * import { isObjectId } from "./parsers.ts"
 *
 * [isObjectId("a".repeat(40)), isObjectId("abc")]
 * // => [true, false]
 * ```
 *
 * @category predicates
 */
export const isObjectId = (value: unknown): value is string => ObjectId.is(value)

/** One `<note blob> <annotated object>` line of `git notes list`. */
const noteEntryOf = (line: string): Result.Result<NoteEntry, string> => {
  const fields = Str.split(" ")(line)
  return O.all({ note: A.get(fields, 0), object: A.get(fields, 1) }).pipe(
    O.filter((pair) => fields.length === 2 && isObjectId(pair.note) && isObjectId(pair.object)),
    O.map((pair) => NoteEntry.make(pair)),
    Result.fromOption(() => `expected "<note> <object>" object ids, received ${quoteRecord(line)}`)
  )
}

/**
 * Parses `GitCommand.notesList`'s output: one `<note blob> <annotated object>` line per note, both full object ids.
 *
 * **Details**
 *
 * Empty output (no notes, or no such ref) is an empty list; any other line shape fails closed.
 *
 * **Example** (Read a notes listing)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as O from "effect/Option"
 * import * as Result from "effect/Result"
 *
 * import { parseNotesList } from "./parsers.ts"
 *
 * const line = `${"a".repeat(40)} ${"b".repeat(40)}\n`
 * parseNotesList(line).pipe(Result.map(A.map((entry) => entry.object === "b".repeat(40))), Result.getSuccess)
 * // => O.some([true])
 * ```
 *
 * @category converting
 */
export const parseNotesList = (output: string): Result.Result<ReadonlyArray<NoteEntry>, string> => {
  const lines = pipe(output, Str.split("\n"), A.filter(Str.isNonEmpty))
  return parseRecords(lines, noteEntryOf)
}

/**
 * Parses a single full object id answer such as `GitCommand.hashObject`'s, its surrounding whitespace removed.
 *
 * **Details**
 *
 * Anything but one 40- or 64-digit lowercase hex id fails closed.
 *
 * **Example** (Read a blob id)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import * as Result from "effect/Result"
 *
 * import { parseObjectId } from "./parsers.ts"
 *
 * Result.getSuccess(parseObjectId(`${"c".repeat(40)}\n`))
 * // => O.some("c".repeat(40))
 * ```
 *
 * @category converting
 */
export const parseObjectId = (output: string): Result.Result<string, string> => {
  const trimmed = stripOuterSpace(output)
  return isObjectId(trimmed)
    ? Result.succeed(trimmed)
    : Result.fail(`expected one object id, received ${quoteRecord(output)}`)
}

/** A merge-tree message without git's trailing newline. */
const stripMessageNewline = Str.replace(/\n$/, "")

/** The merge-tree message group reader over one token list: `<count>\0<path>...\0<type>\0<message>\0`. */
const mergeMessageAt =
  (tokens: ReadonlyArray<string>) =>
  (cursor: Cursor): Result.Result<Step<string>, string> =>
    DecimalCount.decodeUnknownOption(cursor.token).pipe(
      O.match({
        onNone: () =>
          Result.fail(`a merge-tree message group opened without a path count: ${quoteRecord(cursor.token)}`),
        onSome: (count) =>
          A.get(tokens, cursor.index + count + 2).pipe(
            O.map((message) => ({ entry: stripMessageNewline(message), next: cursor.index + count + 3 })),
            Result.fromOption(() => "a merge-tree message group carried fewer fields than its path count declares")
          )
      })
    )

/** Reads merge-tree message groups, each as its message text. */
const parseMergeTreeMessages = (tokens: ReadonlyArray<string>): Result.Result<ReadonlyArray<string>, string> =>
  walkRecords({ tokens, start: 0, readAt: mergeMessageAt(tokens) })

/** A merge-tree answer past its tree id: the tree, and the tokens after it. */
interface MergeTreeRead {
  readonly tree: string
  readonly rest: ReadonlyArray<string>
}

/** A clean answer: exactly its tree id. */
const cleanTreeOf = (read: MergeTreeRead): Result.Result<MergeTreeResult, string> =>
  A.isReadonlyArrayEmpty(read.rest)
    ? Result.succeed(MergeTreeResult.cases.Clean.make({ tree: read.tree }))
    : Result.fail("a clean merge-tree answer carried more than its tree object id")

/** A conflicted answer: the conflicted paths, an empty token, then the message groups. */
const conflictedTreeOf = (read: MergeTreeRead): Result.Result<MergeTreeResult, string> =>
  A.findFirstIndex(read.rest, Str.isEmpty).pipe(
    O.match({
      onNone: () => Result.fail("a conflicted merge-tree answer carried no end to its conflicted paths"),
      onSome: (separator) => {
        const groups = A.drop(read.rest, separator + 1)
        const paths = A.take(read.rest, separator)
        return parseMergeTreeMessages(groups).pipe(
          Result.map((messages) => MergeTreeResult.cases.Conflicted.make({ tree: read.tree, paths, messages }))
        )
      }
    })
  )

/** A merge-tree answer's tokens, and whether git exited 1. */
interface MergeTreeAnswer {
  readonly tokens: ReadonlyArray<string>
  readonly conflicted: boolean
}

/** Reads a merge-tree answer, which opens with the tree id in either case. */
const mergeTreeOf = (answer: MergeTreeAnswer): Result.Result<MergeTreeResult, string> => {
  const opened = pipe(answer.tokens, A.take(1), A.join(""))
  if (!isObjectId(opened)) {
    return Result.fail(`merge-tree output did not open with a tree object id: ${quoteRecord(opened)}`)
  }
  const read = { tree: opened, rest: A.drop(answer.tokens, 1) }
  return answer.conflicted ? conflictedTreeOf(read) : cleanTreeOf(read)
}

/**
 * Parses `GitCommand.mergeTree`'s `-z --name-only` output into a {@link MergeTreeResult}.
 *
 * **Details**
 *
 * `conflicted` is whether git exited 1. A clean answer is exactly one tree oid, and a conflicted one is the tree oid,
 * the conflicted paths, an empty token, then the message groups, each `<count>\0<path>...\0<type>\0<message>\0` and
 * read as its message text. Anything else fails closed.
 *
 * @category converting
 */
export const parseMergeTree: {
  /**
   * Data-last: whether git exited 1 first, for a pipe.
   *
   * **Example** (Read a clean merge in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as Result from "effect/Result"
   *
   * import { parseMergeTree } from "./parsers.ts"
   *
   * pipe(`${"a".repeat(40)}\u0000`, parseMergeTree(false), Result.isSuccess)
   * // => true
   * ```
   */
  (conflicted: boolean): (output: string) => Result.Result<MergeTreeResult, string>
  /**
   * Data-first: the output, then whether git exited 1.
   *
   * **Example** (Read a conflicted merge's paths)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import * as Result from "effect/Result"
   *
   * import { MergeTreeResult } from "@beep/git/GitModels"
   *
   * import { parseMergeTree } from "./parsers.ts"
   *
   * const output = `${"a".repeat(40)}\u0000a.ts\u0000\u00001\u0000a.ts\u0000Auto-merging\u0000Auto-merging a.ts\n\u0000`
   * parseMergeTree(output, true).pipe(
   *   Result.map((result) =>
   *     MergeTreeResult.match(result, { Clean: () => [], Conflicted: (conflicted) => conflicted.messages })
   *   ),
   *   Result.getSuccess
   * )
   * // => O.some(["Auto-merging a.ts"])
   * ```
   */
  (output: string, conflicted: boolean): Result.Result<MergeTreeResult, string>
} = dual(2, (output: string, conflicted: boolean): Result.Result<MergeTreeResult, string> =>
  nulRecords(output, "merge-tree").pipe(Result.flatMap((tokens) => mergeTreeOf({ tokens, conflicted })))
)

/** One `<refname>\0<upstream>` line of `git for-each-ref`; it fails without its NUL separator. */
const upstreamRowOf = (line: string): Result.Result<readonly [string, string], string> =>
  Str.indexOf("\0")(line).pipe(
    O.map((at) => [Str.slice(0, at)(line), Str.slice(at + 1)(line)] as const),
    Result.fromOption(() => `a for-each-ref upstream line carried no NUL separator: ${quoteRecord(line)}`)
  )

/**
 * Parses `GitCommand.upstream`'s `<refname>\0<upstream>` lines and answers the upstream of exactly `refname`.
 *
 * **Details**
 *
 * The answer is `Option.none` when that ref is not listed or has no upstream. A prefix match for another branch is
 * skipped, and a line without its NUL separator fails closed.
 *
 * @category converting
 */
export const parseUpstream: {
  /**
   * Data-last: the refname first, for a pipe.
   *
   * **Example** (Find no upstream for an unlisted branch)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   * import * as Result from "effect/Result"
   *
   * import { parseUpstream } from "./parsers.ts"
   *
   * const output = "refs/heads/main\u0000refs/remotes/origin/main\n"
   * pipe(output, parseUpstream("refs/heads/topic"), Result.getSuccess)
   * // => O.some(O.none())
   * ```
   */
  (refname: string): (output: string) => Result.Result<O.Option<string>, string>
  /**
   * Data-first: the output, then the refname.
   *
   * **Example** (Read a branch's upstream)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import * as Result from "effect/Result"
   *
   * import { parseUpstream } from "./parsers.ts"
   *
   * const output = "refs/heads/main\u0000refs/remotes/origin/main\n"
   * Result.getSuccess(parseUpstream(output, "refs/heads/main"))
   * // => O.some(O.some("refs/remotes/origin/main"))
   * ```
   */
  (output: string, refname: string): Result.Result<O.Option<string>, string>
} = dual(2, (output: string, refname: string): Result.Result<O.Option<string>, string> => {
  const lines = pipe(output, Str.split("\n"), A.filter(Str.isNonEmpty))
  return parseRecords(lines, upstreamRowOf).pipe(
    Result.map((rows) =>
      A.findFirst(rows, ([name]) => name === refname).pipe(
        O.map(([, value]) => value),
        O.filter(Str.isNonEmpty)
      )
    )
  )
})

/** Decodes a commit's fields, refusing a signature verdict git does not print. */
const commitInfoInput = S.decodeUnknownOption(S.Struct(CommitInfo.fields))

/**
 * Parses `git log -1 --format=%H%x00%G?%x00%B` output into the commit's metadata.
 *
 * **Details**
 *
 * Exactly two NUL separators; everything after the second is the raw message, untrimmed. A successful invocation can
 * select no commits; missing separators or an invalid signature verdict return none instead of escaping as a defect.
 *
 * **Example** (Read unsigned commit metadata)
 *
 * ```ts
 * import * as O from "effect/Option"
 *
 * import { parseCommitInfo } from "./parsers.ts"
 *
 * parseCommitInfo("abc\0N\0message\n").pipe(O.map((info) => [info.sha, info.signatureStatus, info.message]))
 * // => O.some(["abc", "N", "message\n"])
 * ```
 *
 * @category converting
 */
export const parseCommitInfo = (output: string): O.Option<CommitInfo> =>
  Str.indexOf("\0")(output).pipe(
    O.flatMap((first) => {
      const second = Str.indexOf("\0", first + 1)(output)
      return second.pipe(
        O.map((at) => ({
          sha: Str.slice(0, first)(output),
          signatureStatus: Str.slice(first + 1, at)(output),
          message: Str.slice(at + 1)(output)
        }))
      )
    }),
    O.flatMap((fields) => commitInfoInput(fields)),
    O.map((fields) => CommitInfo.make(fields))
  )

/** Decodes a status record's fields, refusing a code porcelain does not print. */
const statusInput = S.decodeUnknownOption(S.Struct(StatusEntry.fields))

/** The porcelain codes of a rename or a copy. */
const RENAME_CODES: ReadonlyArray<string> = ["R", "C"]

/** Whether a porcelain code is a rename's or a copy's. */
const isRenameCode = (code: string): boolean => A.contains(RENAME_CODES, code)

/** Whether a status record is `XY <path>`: two codes, a space, and a path of at least one character. */
const isStatusShaped = (record: string): boolean => record.length >= 4 && Str.startsWith(" ", 2)(record)

/** The status record reader over one record list; a rename or copy also takes the original path after it. */
const statusRecordAt =
  (records: ReadonlyArray<string>) =>
  (cursor: Cursor): Result.Result<Step<StatusEntry>, string> => {
    const record = cursor.token
    if (!isStatusShaped(record)) return Result.fail(`a status record was not \`XY <path>\`: ${quoteRecord(record)}`)
    const x = Str.slice(0, 1)(record)
    const y = Str.slice(1, 2)(record)
    const renamed = A.some([x, y], isRenameCode)
    const origPath = renamed ? A.get(records, cursor.index + 1) : O.none<string>()
    if (renamed && !O.exists(origPath, Str.isNonEmpty)) {
      return Result.fail(`a status rename record carried no original path: ${quoteRecord(record)}`)
    }
    return statusInput({ x, y, path: Str.slice(3)(record), ...getSomesStruct({ origPath }) }).pipe(
      O.map((fields) => ({ entry: StatusEntry.make(fields), next: cursor.index + (O.isSome(origPath) ? 2 : 1) })),
      Result.fromOption(() => `a status record carried a code porcelain does not emit: ${quoteRecord(record)}`)
    )
  }

/**
 * Parses `git status --porcelain -z` output into its entries, failing closed on a malformed record.
 *
 * **Details**
 *
 * Each entry is `XY <path>`, and a rename or copy entry appends the ORIGINAL path as one extra NUL token AFTER the new
 * path: the opposite order from `diff --name-status`. A malformed record, a rename without its original path, or
 * output without its trailing NUL fails the whole parse.
 *
 * **Example** (Read a changed working-tree path)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as O from "effect/Option"
 * import * as Result from "effect/Result"
 *
 * import { parseStatus } from "./parsers.ts"
 *
 * parseStatus(" M src/a.ts\0").pipe(Result.map(A.map((entry) => entry.path)), Result.getSuccess)
 * // => O.some(["src/a.ts"])
 * ```
 *
 * **Example** (Refuse a rename without its original path)
 *
 * ```ts
 * import * as Result from "effect/Result"
 *
 * import { parseStatus } from "./parsers.ts"
 *
 * Result.isFailure(parseStatus("R  new.ts\0"))
 * // => true
 * ```
 *
 * @category converting
 */
export const parseStatus = (output: string): Result.Result<ReadonlyArray<StatusEntry>, string> =>
  nulRecords(output, "status").pipe(
    Result.flatMap((records) => walkRecords({ tokens: records, start: 0, readAt: statusRecordAt(records) }))
  )

/** The one-character prefixes of a `git submodule status` line, each with the state it decodes to. */
const SUBMODULE_STATE_PREFIXES: R.ReadonlyRecord<string, SubmoduleState> = {
  " ": SubmoduleState.Enum.Current,
  "-": SubmoduleState.Enum.Uninitialized,
  "+": SubmoduleState.Enum.OutOfSync,
  U: SubmoduleState.Enum.Conflict
}

/** A submodule line's state and the text after its prefix; a first character outside the prefixes is the sha's. */
const submoduleStateOf = (line: string): readonly [SubmoduleState, string] => {
  const prefix = Str.slice(0, 1)(line)
  return R.get(SUBMODULE_STATE_PREFIXES, prefix).pipe(
    O.match({
      onNone: (): readonly [SubmoduleState, string] => [SubmoduleState.Enum.Current, line],
      onSome: (state): readonly [SubmoduleState, string] => [state, Str.slice(1)(line)]
    })
  )
}

/** The sha before the first space, and everything after it (empty when there is no space). */
const splitAtSpace = (text: string): readonly [string, string] =>
  Str.indexOf(" ")(text).pipe(
    O.match({
      onNone: (): readonly [string, string] => [text, ""],
      onSome: (at): readonly [string, string] => [Str.slice(0, at)(text), Str.slice(at + 1)(text)]
    })
  )

/** Where a trailing ` (<describe>)` suffix starts; none when the text does not end in one. */
const describeStartOf = (remainder: string): O.Option<number> =>
  Str.endsWith(")")(remainder) ? Str.lastIndexOf(" (")(remainder) : O.none()

/** One `<state><sha> <path>[ (<describe>)]` line of `git submodule status`. */
const submoduleEntryOf = (line: string): SubmoduleStatusEntry => {
  const [state, rest] = submoduleStateOf(line)
  const [sha, remainder] = splitAtSpace(rest)
  return describeStartOf(remainder).pipe(
    O.match({
      onNone: () => SubmoduleStatusEntry.make({ state, sha, path: remainder }),
      onSome: (start) =>
        SubmoduleStatusEntry.make({
          state,
          sha,
          path: Str.slice(0, start)(remainder),
          describe: Str.slice(start + 2, -1)(remainder)
        })
    })
  )
}

/**
 * Parses `git submodule status` output into one entry per line.
 *
 * **Details**
 *
 * Line-based: the one parser in this package without a `-z` mode to lean on, because git does not offer one for
 * `submodule status`. A submodule path containing a newline (or a literal ` (` suffix mimicking the describe
 * parenthesis) would corrupt the parse; that is a limit git imposes. Each line is `<state><sha> <path>[ (<describe>)]`,
 * where a first character outside the state prefixes is part of the sha. A trailing carriage return is dropped and
 * blank lines are skipped.
 *
 * **Example** (Read an uninitialized submodule)
 *
 * ```ts
 * import * as A from "effect/Array"
 *
 * import { parseSubmoduleStatus } from "./parsers.ts"
 *
 * A.map(parseSubmoduleStatus("-abc vendor/lib\n"), (entry) => [entry.state, entry.sha, entry.path])
 * // => [["Uninitialized", "abc", "vendor/lib"]]
 * ```
 *
 * @category converting
 */
export const parseSubmoduleStatus = (output: string): ReadonlyArray<SubmoduleStatusEntry> =>
  pipe(
    output,
    Str.split("\n"),
    A.map((line) => Str.replace(line, /\r$/, "")),
    A.filter(Str.isNonEmpty),
    A.map((line) => submoduleEntryOf(line))
  )

/** One `<sha>\t<refname>` line of `git ls-remote`; a line without a tab keeps upstream's reading of it. */
const lsRemoteEntryOf = (line: string): LsRemoteEntry =>
  Str.indexOf("\t")(line).pipe(
    O.match({
      onNone: () => LsRemoteEntry.make({ sha: Str.slice(0, -1)(line), ref: line }),
      onSome: (tab) => LsRemoteEntry.make({ sha: Str.slice(0, tab)(line), ref: Str.slice(tab + 1)(line) })
    })
  )

/**
 * Parses `git ls-remote` output: one `<sha>\t<refname>` line per advertised ref.
 *
 * **Details**
 *
 * Line-based on purpose: refnames cannot contain a newline (or a tab), so the split is safe without a `-z` mode, which
 * `ls-remote` does not offer.
 *
 * **Example** (Read a remote branch)
 *
 * ```ts
 * import * as A from "effect/Array"
 *
 * import { parseLsRemote } from "./parsers.ts"
 *
 * A.map(parseLsRemote("abc\trefs/heads/main\n"), (entry) => [entry.sha, entry.ref])
 * // => [["abc", "refs/heads/main"]]
 * ```
 *
 * @category converting
 */
export const parseLsRemote = (output: string): ReadonlyArray<LsRemoteEntry> =>
  pipe(
    output,
    Str.split("\n"),
    A.filter(Str.isNonEmpty),
    A.map((line) => lsRemoteEntryOf(line))
  )

/** The unit separator `git stash list` fields are joined with. */
const UNIT_SEPARATOR = "\u001f"

/** One `<selector>\x1f<sha>\x1f<subject>` record of `git stash list`. */
const stashEntryOf = (record: string): StashEntry => {
  const fields = Str.split(UNIT_SEPARATOR)(record)
  return StashEntry.make({
    ref: A.headNonEmpty(fields),
    sha: fieldAt(fields, 1),
    message: pipe(fields, A.drop(2), A.join(UNIT_SEPARATOR))
  })
}

/**
 * Parses `git stash list -z --format=%gd%x1f%H%x1f%gs` output: NUL-terminated records of unit-separated (`\x1f`)
 * fields.
 *
 * **Details**
 *
 * Reflog subjects are single-line and cannot contain either separator byte. A missing field reads as empty.
 *
 * **Example** (Read a named stash)
 *
 * ```ts
 * import * as A from "effect/Array"
 *
 * import { parseStashList } from "./parsers.ts"
 *
 * A.map(parseStashList("stash@{0}\x1fabc\x1fWIP\0"), (entry) => [entry.ref, entry.sha, entry.message])
 * // => [["stash@{0}", "abc", "WIP"]]
 * ```
 *
 * @category converting
 */
export const parseStashList = (output: string): ReadonlyArray<StashEntry> =>
  A.map(parseNulSeparated(output), (record) => stashEntryOf(record))

/** One `<HEAD marker>\0<name>\0<sha>` line of `git branch --list`. */
const branchEntryOf = (line: string): BranchEntry => {
  const fields = Str.split("\0")(line)
  return BranchEntry.make({
    name: fieldAt(fields, 1),
    sha: fieldAt(fields, 2),
    current: A.headNonEmpty(fields) === "*"
  })
}

/**
 * Parses `git branch --list --format=%(HEAD)%00%(refname:short)%00%(objectname)` output: newline-separated records
 * (refnames cannot contain newlines) of NUL-separated fields.
 *
 * **Details**
 *
 * The `%(HEAD)` marker is `*` for the checked-out branch; anything else (` `, or `+` for a branch checked out in a
 * linked worktree) is not current. A missing field reads as empty.
 *
 * **Example** (Read the current branch)
 *
 * ```ts
 * import * as A from "effect/Array"
 *
 * import { parseBranchList } from "./parsers.ts"
 *
 * A.map(parseBranchList("*\0main\0abc\n"), (entry) => [entry.name, entry.current])
 * // => [["main", true]]
 * ```
 *
 * @category converting
 */
export const parseBranchList = (output: string): ReadonlyArray<BranchEntry> =>
  pipe(
    output,
    Str.split("\n"),
    A.filter(Str.isNonEmpty),
    A.map((line) => branchEntryOf(line))
  )

/** Decodes a ref's fields, refusing an object type git does not have. */
const refEntryInput = S.decodeUnknownOption(S.Struct(RefEntry.fields))

/** One `<refname>\0<sha>\0<object type>` line of `git for-each-ref`; a missing object type reads as `commit`. */
const refEntryOf = (line: string): Result.Result<RefEntry, string> => {
  const fields = Str.split("\0")(line)
  const objectType = pipe(fields, A.drop(2), A.take(1), A.append("commit"), A.headNonEmpty)
  return refEntryInput({ ref: A.headNonEmpty(fields), sha: fieldAt(fields, 1), objectType }).pipe(
    O.map((parsed) => RefEntry.make(parsed)),
    Result.fromOption(() => `a for-each-ref record named an object type git does not have: ${quoteRecord(line)}`)
  )
}

/**
 * Parses `git for-each-ref --format=%(refname)%00%(objectname)%00%(objecttype)` output: newline-separated records
 * (refnames cannot contain newlines) of NUL-separated fields.
 *
 * **Details**
 *
 * The fixed `%(objecttype)` field only names git's four object types, so a record naming another fails the whole
 * parse, as the other entry parsers do. A missing object type field reads as `commit`.
 *
 * **Example** (Read a commit reference)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as O from "effect/Option"
 * import * as Result from "effect/Result"
 *
 * import { parseForEachRef } from "./parsers.ts"
 *
 * parseForEachRef("refs/heads/main\0abc\0commit\n").pipe(
 *   Result.map(A.map((entry) => entry.objectType)),
 *   Result.getSuccess
 * )
 * // => O.some(["commit"])
 * ```
 *
 * @category converting
 */
export const parseForEachRef = (output: string): Result.Result<ReadonlyArray<RefEntry>, string> => {
  const lines = pipe(output, Str.split("\n"), A.filter(Str.isNonEmpty))
  return parseRecords(lines, refEntryOf)
}

/** One `<key>\n<value>` record of `git config --list -z`; a record with no newline is a valueless key. */
const configListEntryOf = (record: string): ConfigListEntry =>
  Str.indexOf("\n")(record).pipe(
    O.match({
      onNone: () => ConfigListEntry.make({ key: record, value: "" }),
      onSome: (newline) =>
        ConfigListEntry.make({ key: Str.slice(0, newline)(record), value: Str.slice(newline + 1)(record) })
    })
  )

/**
 * Parses `git config --list -z` output: NUL-terminated records, the key separated from the value by the FIRST newline.
 *
 * **Details**
 *
 * A config value may itself contain newlines, the reason `-z` is load-bearing. A record with no newline is a valueless
 * boolean-shorthand key, read with the empty string as its value.
 *
 * **Example** (Read a multiline config value)
 *
 * ```ts
 * import * as A from "effect/Array"
 *
 * import { parseConfigList } from "./parsers.ts"
 *
 * A.map(parseConfigList("user.note\nfirst\nsecond\0"), (entry) => [entry.key, entry.value])
 * // => [["user.note", "first\nsecond"]]
 * ```
 *
 * @category converting
 */
export const parseConfigList = (output: string): ReadonlyArray<ConfigListEntry> =>
  A.map(parseNulSeparated(output), (record) => configListEntryOf(record))

/** A worktree block's attributes read so far. */
interface WorktreeDraft {
  readonly path: O.Option<string>
  readonly head: O.Option<string>
  readonly branch: O.Option<string>
  readonly locked: O.Option<string>
  readonly detached: boolean
  readonly bare: boolean
  readonly prunable: boolean
}

/** A worktree block before any attribute is read. */
const EMPTY_WORKTREE_DRAFT: WorktreeDraft = {
  path: O.none(),
  head: O.none(),
  branch: O.none(),
  locked: O.none(),
  detached: false,
  bare: false,
  prunable: false
}

/** Whether an attribute is the annotation `name`, bare or followed by a reason. */
const isWorktreeAnnotation =
  (name: string) =>
  (attribute: string): boolean =>
    attribute === name || Str.startsWith(`${name} `)(attribute)

/** The value after a prefix, when the attribute opens with it. */
const valueAfter =
  (prefix: string) =>
  (attribute: string): O.Option<string> =>
    Str.startsWith(prefix)(attribute) ? O.some(Str.slice(prefix.length)(attribute)) : O.none()

/** The draft with one valued attribute (`worktree`, `HEAD`, `branch`) read; any other attribute leaves it as it was. */
const withValuedAttribute: {
  (attribute: string): (draft: WorktreeDraft) => WorktreeDraft
  (draft: WorktreeDraft, attribute: string): WorktreeDraft
} = dual(2, (draft: WorktreeDraft, attribute: string): WorktreeDraft => ({
  ...draft,
  path: valueAfter("worktree ")(attribute).pipe(O.orElse(() => draft.path)),
  head: valueAfter("HEAD ")(attribute).pipe(O.orElse(() => draft.head)),
  branch: valueAfter("branch ")(attribute).pipe(O.orElse(() => draft.branch))
}))

/** The draft with one attribute read: a flag, an annotation, or a valued attribute. */
const withWorktreeAttribute: {
  (attribute: string): (draft: WorktreeDraft) => WorktreeDraft
  (draft: WorktreeDraft, attribute: string): WorktreeDraft
} = dual(2, (draft: WorktreeDraft, attribute: string): WorktreeDraft => {
  if (attribute === "detached") return { ...draft, detached: true }
  if (attribute === "bare") return { ...draft, bare: true }
  if (isWorktreeAnnotation("prunable")(attribute)) return { ...draft, prunable: true }
  if (isWorktreeAnnotation("locked")(attribute)) return { ...draft, locked: O.some(Str.slice(7)(attribute)) }
  return withValuedAttribute(draft, attribute)
})

/** A worktree block's entry; it fails when the block had no `worktree <path>` line. */
const worktreeEntryOf: {
  (opened: string): (draft: WorktreeDraft) => Result.Result<WorktreeEntry, string>
  (draft: WorktreeDraft, opened: string): Result.Result<WorktreeEntry, string>
} = dual(2, (draft: WorktreeDraft, opened: string): Result.Result<WorktreeEntry, string> =>
  O.match(draft.path, {
    onNone: () => Result.fail(`a worktree block carried no \`worktree <path>\` line: ${quoteRecord(opened)}`),
    onSome: (path) =>
      Result.succeed(
        WorktreeEntry.make({
          path,
          detached: draft.detached,
          bare: draft.bare,
          prunable: draft.prunable,
          ...getSomesStruct({ head: draft.head, branch: draft.branch, locked: draft.locked })
        })
      )
  })
)

/** The worktree block reader over one attribute list: the attributes up to the blank one that ends the block. */
const worktreeBlockAt =
  (attributes: ReadonlyArray<string>) =>
  (cursor: Cursor): Result.Result<Step<WorktreeEntry>, string> => {
    const block = tokensUntilEmpty(attributes, cursor.index)
    const end = cursor.index + block.length
    const opened = pipe(block, A.take(1), A.join(""))
    if (A.get(attributes, end).pipe(O.isNone)) {
      return Result.fail(`a worktree block was not terminated by a blank attribute: ${quoteRecord(opened)}`)
    }
    const draft = A.reduce(block, EMPTY_WORKTREE_DRAFT, (read, attribute) => withWorktreeAttribute(read, attribute))
    return worktreeEntryOf(draft, opened).pipe(Result.map((entry) => ({ entry, next: end + 1 })))
  }

/**
 * Parses `git worktree list --porcelain -z` output into its worktrees, failing closed on a malformed block.
 *
 * **Details**
 *
 * The output is NUL-terminated attribute lines, one blank attribute ending each entry. The attribute vocabulary is
 * `worktree <path>`, `HEAD <sha>`, `branch <ref>`, and the flag and annotation attributes `detached`, `bare`,
 * `locked [<reason>]`, `prunable [<reason>]` (`prunable` decodes to a boolean; its reason text is dropped). A block
 * without its `worktree` line, a block without its blank terminator, or output without its trailing NUL fails the
 * whole parse. Any other attribute is ignored: git adds porcelain vocabulary between versions.
 *
 * **Example** (Read a bare worktree)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as O from "effect/Option"
 * import * as Result from "effect/Result"
 *
 * import { parseWorktreeList } from "./parsers.ts"
 *
 * parseWorktreeList("worktree /repo\0bare\0\0").pipe(
 *   Result.map(A.map((entry) => [entry.path, entry.bare])),
 *   Result.getSuccess
 * )
 * // => O.some([["/repo", true]])
 * ```
 *
 * **Example** (Refuse an unterminated block)
 *
 * ```ts
 * import * as Result from "effect/Result"
 *
 * import { parseWorktreeList } from "./parsers.ts"
 *
 * Result.isFailure(parseWorktreeList("worktree /repo\0bare\0"))
 * // => true
 * ```
 *
 * @category converting
 */
export const parseWorktreeList = (output: string): Result.Result<ReadonlyArray<WorktreeEntry>, string> =>
  nulRecords(output, "worktree list").pipe(
    Result.flatMap((attributes) => walkRecords({ tokens: attributes, start: 0, readAt: worktreeBlockAt(attributes) }))
  )

/** An index stage: a whole number from 0 to 3. */
const LsFilesStage = S.FiniteFromString.check(S.isInt(), S.isBetween({ minimum: 0, maximum: 3 })).pipe(
  withStatics((schema) => ({ decodeUnknownOption: S.decodeUnknownOption(schema) }))
)

/** One `<mode> <oid> <stage>\t<path>` record of `git ls-files --stage -z`. */
const lsFilesEntryOf = (record: string): Result.Result<LsFilesEntry, string> =>
  splitAtTab(record).pipe(
    O.flatMap((tabbed) =>
      O.all({
        mode: A.get(tabbed.header, 0),
        oid: A.get(tabbed.header, 1),
        stage: A.get(tabbed.header, 2).pipe(O.flatMap((stage) => LsFilesStage.decodeUnknownOption(stage)))
      }).pipe(O.map((fields) => LsFilesEntry.make({ ...fields, path: tabbed.path })))
    ),
    Result.fromOption(() => `an ls-files record was not \`<mode> <oid> <stage>\\t<path>\`: ${quoteRecord(record)}`)
  )

/**
 * Parses `git ls-files --stage -z` output into its index entries, failing closed on a malformed record.
 *
 * **Details**
 *
 * Each NUL-terminated entry is `<mode> <oid> <stage>\t<path>`. `path` is everything after the first tab, so a path
 * containing spaces or newlines is preserved intact: the same split rule as {@link parseLsTree}. A record missing its
 * tab, carrying other than three header fields, or with a stage outside `0..3` fails the whole parse.
 *
 * **Example** (Read an indexed path)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as O from "effect/Option"
 * import * as Result from "effect/Result"
 *
 * import { parseLsFiles } from "./parsers.ts"
 *
 * parseLsFiles("100644 abc 0\tsrc/a.ts\0").pipe(
 *   Result.map(A.map((entry) => [entry.stage, entry.path])),
 *   Result.getSuccess
 * )
 * // => O.some([[0, "src/a.ts"]])
 * ```
 *
 * **Example** (Refuse a record without its stage)
 *
 * ```ts
 * import * as Result from "effect/Result"
 *
 * import { parseLsFiles } from "./parsers.ts"
 *
 * Result.isFailure(parseLsFiles("100644 abc\tsrc/a.ts\0"))
 * // => true
 * ```
 *
 * @category converting
 */
export const parseLsFiles = (output: string): Result.Result<ReadonlyArray<LsFilesEntry>, string> =>
  nulRecords(output, "ls-files").pipe(Result.flatMap(parseRecords(lsFilesEntryOf)))
