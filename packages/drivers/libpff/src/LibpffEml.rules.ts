/**
 * Deterministic EML assembly for items exported by pffexport.
 *
 * **Details**
 *
 * pffexport writes message parts (headers, body, attachments) as plain files; this module reassembles them into
 * RFC 5322 and RFC 2046 messages with no runtime dependency, so assembly stays pure and byte-stable for the same
 * export tree.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import { pipe } from "effect/Function"
import * as Match from "effect/Match"
import * as MutableHashSet from "effect/MutableHashSet"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"
import * as Base64 from "effect/encoding/Base64"

import { withStatics } from "@beep/schema/SchemaUtils/withStatics"
import * as Utf8 from "@beep/text/Utf8"

import { $I } from "./internal/identity.ts"

const CRLF = "\r\n"
const base64LineLength = 76
const headerValueUnsafePattern = /[\r\n]+/g
const surroundingWhitespacePattern = /^\s+|\s+$/g
const quotePattern = /"/g
const lineBreakPattern = /\r?\n/
const continuationPattern = /^[ \t]/

const structuralHeaderNames: ReadonlyArray<string> = [
  "content-disposition",
  "content-id",
  "content-transfer-encoding",
  "content-type",
  "mime-version"
]

const outlookSubjectKey = "Subject"
const outlookSenderNameKey = "Sender name"
const outlookSenderEmailKey = "Sender email address"
const outlookClientSubmitTimeKey = "Client submit time"

const rfc5322LineLimit = ByteSize.bytes(998)
const outlookTimestampPattern = /^([A-Za-z]{3}) (\d{1,2}), (\d{4}) (\d{2}):(\d{2}):(\d{2})(?:\.\d+)? UTC$/
const monthAbbreviations: ReadonlyArray<string> = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec"
]
const monthLengths: ReadonlyArray<number> = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]

const trimSurroundingWhitespace = Str.replace(surroundingWhitespacePattern, "")

const HeaderKey = S.String.pipe(
  S.decode(SchemaTransformation.toLowerCase()),
  $I.annotate("HeaderKey", { description: "A header name read in lower case, as headers are compared." }),
  withStatics((schema) => ({ decodeOption: S.decodeOption(schema) }))
)

const isLeapYear = (year: number): boolean => (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0

const daysInMonth = (date: { readonly month: string; readonly year: number }): O.Option<number> =>
  A.findFirstIndex(monthAbbreviations, (name) => name === date.month).pipe(
    O.flatMap((index) => (index === 1 && isLeapYear(date.year) ? O.some(29) : A.get(monthLengths, index)))
  )

/**
 * File name of the EML artifact assembled inside each exported item directory.
 *
 * **Example** (Read the file name)
 *
 * ```ts
 * import { PFFEXPORT_EML_FILE_NAME } from "@beep/libpff/LibpffEml"
 *
 * PFFEXPORT_EML_FILE_NAME // => "Message.eml"
 * ```
 *
 * @category constants
 */
export const PFFEXPORT_EML_FILE_NAME = "Message.eml"

const sanitizeHeaderValue = (value: string): string =>
  trimSurroundingWhitespace(Str.replace(headerValueUnsafePattern, " ")(value))

const sanitizeQuotedValue = (value: string): string =>
  Str.replaceAll("\\", "\\\\")(Str.replace(quotePattern, "'")(sanitizeHeaderValue(value)))

const foldBase64Lines = (encoded: string): string =>
  A.join(
    A.makeBy(Math.ceil(encoded.length / base64LineLength), (index) =>
      pipe(encoded, Str.slice(index * base64LineLength, (index + 1) * base64LineLength))
    ),
    CRLF
  )

const headerField = (line: string): O.Option<{ readonly name: string; readonly rest: string }> =>
  pipe(
    line,
    Str.indexOf(":"),
    O.filter((separator) => separator > 0),
    O.map((separator) => ({
      name: trimSurroundingWhitespace(pipe(line, Str.slice(0, separator))),
      rest: pipe(line, Str.slice(separator + 1))
    })),
    O.filter((field) => Str.isNonEmpty(field.name))
  )

const exceedsLineLimit = (line: string): boolean => ByteSize.isGreaterThan(Utf8.size(line), rfc5322LineLimit)

/**
 * Fold one physical header line to RFC 5322's 998-octet line limit.
 *
 * **Details**
 *
 * Verbatim transport headers can carry lines over the limit (DKIM signatures, long `Received` chains), and
 * flattening a folded Outlook value into one line makes them. Folding breaks only at existing spaces and reuses the
 * original space as the continuation's indent, so unfolding restores the text byte for byte. A line that already
 * fits is returned untouched.
 *
 * **Gotchas**
 *
 * An unbroken run of 998 or more octets (a message-id, a DKIM `b=` tag) has no space to become an indent, so it is
 * emitted whole and over-long rather than split: an archival export keeps the original value byte for byte.
 *
 * **Example** (Leave a short header alone)
 *
 * ```ts
 * import { foldHeaderLine } from "@beep/libpff/LibpffEml"
 *
 * foldHeaderLine("Subject: short") // => ["Subject: short"]
 * ```
 *
 * @category formatting
 */
export const foldHeaderLine = (line: string): ReadonlyArray<string> =>
  !exceedsLineLimit(line)
    ? A.of(line)
    : A.reduce(Str.split(line, " "), A.empty<string>(), (folded, word) =>
        A.matchRight(folded, {
          onEmpty: () => A.of(word),
          onNonEmpty: (init, last) =>
            exceedsLineLimit(`${last} ${word}`) ? A.append(folded, ` ${word}`) : A.append(init, `${last} ${word}`)
        })
      )

const isValidTimestamp = (parts: {
  readonly day: string
  readonly hour: string
  readonly minute: string
  readonly month: string
  readonly second: string
  readonly year: string
}): boolean =>
  O.exists(
    O.all({
      day: Num.parse(parts.day),
      hour: Num.parse(parts.hour),
      minute: Num.parse(parts.minute),
      second: Num.parse(parts.second),
      year: Num.parse(parts.year)
    }),
    (numbers) =>
      numbers.hour <= 23 &&
      numbers.minute <= 59 &&
      numbers.second <= 59 &&
      numbers.day >= 1 &&
      O.exists(daysInMonth({ month: parts.month, year: numbers.year }), (days) => numbers.day <= days)
  )

/**
 * Convert a pffexport timestamp into an RFC 5322 date.
 *
 * **Details**
 *
 * pffexport renders MAPI times as `Nov 26, 2020 22:18:29.446000000 UTC`. The fraction of a second and the `UTC`
 * suffix give way to a `+0000` offset, and the optional day of the week is left out. Calendar and clock parts are
 * range-checked, February's length for the year included, so an impossible timestamp yields `None` and the `Date`
 * header is dropped rather than written malformed.
 *
 * **Example** (Convert a timestamp)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { rfc5322DateFromOutlookTimestamp } from "@beep/libpff/LibpffEml"
 *
 * const date = rfc5322DateFromOutlookTimestamp("Nov 26, 2020 22:18:29.446000000 UTC")
 * O.contains(date, "26 Nov 2020 22:18:29 +0000") // => true
 * O.isNone(rfc5322DateFromOutlookTimestamp("Nov 99, 2020 25:61:61 UTC")) // => true
 * ```
 *
 * @category converting
 */
export const rfc5322DateFromOutlookTimestamp = (value: string): O.Option<string> =>
  Str.match(outlookTimestampPattern)(trimSurroundingWhitespace(value)).pipe(
    O.flatMap((groups) =>
      O.all({
        day: A.get(groups, 2),
        hour: A.get(groups, 4),
        minute: A.get(groups, 5),
        month: A.get(groups, 1).pipe(O.filter((month) => A.contains(monthAbbreviations, month))),
        second: A.get(groups, 6),
        year: A.get(groups, 3)
      })
    ),
    O.filter(isValidTimestamp),
    O.map(({ day, hour, minute, month, second, year }) => `${day} ${month} ${year} ${hour}:${minute}:${second} +0000`)
  )

const isStructuralHeader = (line: string): boolean =>
  headerField(line).pipe(
    O.flatMap((field) => HeaderKey.decodeOption(field.name)),
    O.exists((key) => A.contains(structuralHeaderNames, key))
  )

/**
 * Normalize a verbatim transport-header block for reuse in an assembled EML.
 *
 * **Details**
 *
 * The block is cut at its first blank line (the end of the RFC 5322 header), MIME-structural headers and their
 * folded continuation lines are removed, line endings become CRLF, and any line over the 998-octet limit is folded.
 * The structural headers go because the assembled EML writes its own MIME structure: an original multipart
 * `Content-Type` names a boundary the reassembled body no longer has.
 *
 * **Example** (Strip a multipart content type)
 *
 * ```ts
 * import { stripMimeStructuralHeaders } from "@beep/libpff/LibpffEml"
 *
 * stripMimeStructuralHeaders("Subject: hi\nContent-Type: multipart/mixed;\n boundary=x\nFrom: a@b.c\n")
 * // => "Subject: hi\r\nFrom: a@b.c"
 * ```
 *
 * @category formatting
 */
export const stripMimeStructuralHeaders = (headerBlock: string): string =>
  A.join(
    A.reduce(
      A.takeWhile(Str.split(headerBlock, lineBreakPattern), (line) => Str.isNonEmpty(trimSurroundingWhitespace(line))),
      { dropping: false, kept: A.empty<string>() },
      (state, line) => {
        const dropping = continuationPattern.test(line) ? state.dropping : isStructuralHeader(line)
        return { dropping, kept: dropping ? state.kept : A.appendAll(state.kept, foldHeaderLine(line)) }
      }
    ).kept,
    CRLF
  )

/**
 * Parse a pffexport `OutlookHeaders.txt` document into a key and value record.
 *
 * **Details**
 *
 * Lines split on their first colon; keys and values are trimmed, values are flattened to one line, and the first
 * occurrence of a repeated key wins, so the result is deterministic.
 *
 * **Example** (Parse Outlook headers)
 *
 * ```ts
 * import { parseOutlookHeaders } from "@beep/libpff/LibpffEml"
 *
 * parseOutlookHeaders("Subject: hi\nSubject: again\nSender name: Ada") // => { Subject: "hi", "Sender name": "Ada" }
 * ```
 *
 * @category converting
 */
export const parseOutlookHeaders = (text: string): Record<string, string> => {
  function* firstHeaders() {
    const seen = MutableHashSet.empty<string>()
    for (const line of Str.split(text, lineBreakPattern)) {
      const field = headerField(line)
      if (O.isNone(field) || MutableHashSet.has(seen, field.value.name)) continue
      const { name, rest } = field.value
      MutableHashSet.add(seen, name)
      yield [name, sanitizeHeaderValue(rest)] as const
    }
  }

  return R.fromEntries(firstHeaders())
}

const synthesizedFromLine = (headers: R.ReadonlyRecord<string, string>): O.Option<string> => {
  const senderName = R.get(headers, outlookSenderNameKey).pipe(O.map(sanitizeQuotedValue), O.filter(Str.isNonEmpty))
  return R.get(headers, outlookSenderEmailKey).pipe(
    O.map(sanitizeHeaderValue),
    O.filter(Str.isNonEmpty),
    O.map((email) =>
      O.match(senderName, {
        onNone: () => `From: ${email}`,
        onSome: (name) => `From: "${name}" <${email}>`
      })
    )
  )
}

/**
 * Synthesize a minimal EML header block from parsed Outlook headers.
 *
 * **Details**
 *
 * Emits `From:` (only when a sender email address is present), `Subject:`, and `Date:` read from the Outlook client
 * submit time. A submit time that does not parse is left out rather than written malformed; its verbatim value stays
 * in the JSONL record's headers, as do `To:` and `Cc:`. Every line is folded to the 998-octet limit.
 *
 * **Example** (Synthesize a header block)
 *
 * ```ts
 * import { synthesizeEmlHeaderBlock } from "@beep/libpff/LibpffEml"
 *
 * synthesizeEmlHeaderBlock({ "Sender email address": "ada@example.com", Subject: "Hi" })
 * // => "From: ada@example.com\r\nSubject: Hi"
 * ```
 *
 * @category formatting
 */
export const synthesizeEmlHeaderBlock = (headers: R.ReadonlyRecord<string, string>): string =>
  A.join(
    A.flatMap(
      A.getSomes([
        synthesizedFromLine(headers),
        R.get(headers, outlookSubjectKey).pipe(O.map((subject) => `Subject: ${sanitizeHeaderValue(subject)}`)),
        R.get(headers, outlookClientSubmitTimeKey).pipe(
          O.map(sanitizeHeaderValue),
          O.filter(Str.isNonEmpty),
          O.flatMap(rfc5322DateFromOutlookTimestamp),
          O.map((date) => `Date: ${date}`)
        )
      ]),
      foldHeaderLine
    ),
    CRLF
  )

/**
 * The body part of an assembled EML: its text and its content type.
 *
 * **Example** (Make a plain-text body)
 *
 * ```ts
 * import { EmlBodyPart } from "@beep/libpff/LibpffEml"
 *
 * EmlBodyPart.make({ content: "hello", contentType: "text/plain; charset=utf-8" }).content // => "hello"
 * ```
 *
 * @see {@link EmlBodyPart.Encoded} for the `content` and `contentType` fields
 * @category models
 */
export class EmlBodyPart extends S.Opaque<EmlBodyPart, { readonly brand: unique symbol }>()(
  S.Struct({
    content: S.String.pipe(S.annotateKey({ description: "Decoded body text." })),
    contentType: S.String.pipe(S.annotateKey({ description: "MIME content type written for the body part." }))
  }).pipe(
    $I.annotate("EmlBodyPart", {
      description: "The body part of an assembled EML: its text and its content type."
    })
  )
) {}

export declare namespace EmlBodyPart {
  /**
   * Encoded representation of {@link EmlBodyPart}.
   *
   * @see {@link EmlBodyPart} for the schema that checks the `content` and `contentType` fields
   * @category models
   */
  export interface Encoded {
    readonly content: string
    readonly contentType: string
  }
}

/**
 * One attachment of an assembled EML: its bytes and its file name.
 *
 * **Example** (Make an attachment)
 *
 * ```ts
 * import { EmlAttachmentPart } from "@beep/libpff/LibpffEml"
 *
 * EmlAttachmentPart.make({ bytes: new Uint8Array([1, 2]), fileName: "a.bin" }).fileName // => "a.bin"
 * ```
 *
 * @see {@link EmlAttachmentPart.Encoded} for the `bytes` and `fileName` fields
 * @category models
 */
export class EmlAttachmentPart extends S.Opaque<EmlAttachmentPart, { readonly brand: unique symbol }>()(
  S.Struct({
    bytes: S.Uint8Array.pipe(S.annotateKey({ description: "Raw attachment bytes." })),
    fileName: S.String.pipe(S.annotateKey({ description: "File name written into the attachment part." }))
  }).pipe(
    $I.annotate("EmlAttachmentPart", {
      description: "One attachment of an assembled EML: its bytes and its file name."
    })
  )
) {}

export declare namespace EmlAttachmentPart {
  /**
   * Encoded representation of {@link EmlAttachmentPart}.
   *
   * @see {@link EmlAttachmentPart} for the schema that checks the `bytes` and `fileName` fields
   * @category models
   */
  export interface Encoded {
    readonly bytes: Uint8Array
    readonly fileName: string
  }
}

/**
 * The parts an EML is assembled from: header block, body, attachments and the multipart boundary.
 *
 * **Example** (Make a body-only input)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { EmlAssemblyInput } from "@beep/libpff/LibpffEml"
 *
 * EmlAssemblyInput.make({ attachments: [], body: O.none(), boundary: "b", headerBlock: "" }).boundary // => "b"
 * ```
 *
 * @see {@link EmlAssemblyInput.Encoded} for fields such as `attachments` and `body`
 * @category models
 */
export class EmlAssemblyInput extends S.Opaque<EmlAssemblyInput, { readonly brand: unique symbol }>()(
  S.Struct({
    attachments: S.Array(EmlAttachmentPart).pipe(S.annotateKey({ description: "Attachments in write order." })),
    body: S.Option(EmlBodyPart).pipe(S.annotateKey({ description: "Body part, when the item had one." })),
    boundary: S.String.pipe(S.annotateKey({ description: "Multipart boundary used when there are attachments." })),
    headerBlock: S.String.pipe(S.annotateKey({ description: "CRLF-joined header block written first." }))
  }).pipe(
    $I.annotate("EmlAssemblyInput", {
      description: "The parts an EML is assembled from: header block, body, attachments and the multipart boundary."
    })
  )
) {}

export declare namespace EmlAssemblyInput {
  /**
   * Encoded representation of {@link EmlAssemblyInput}.
   *
   * @see {@link EmlAssemblyInput} for the schema that checks fields such as `attachments` and `body`
   * @category models
   */
  export interface Encoded {
    readonly attachments: ReadonlyArray<EmlAttachmentPart.Encoded>
    readonly body: O.Option<EmlBodyPart.Encoded>
    readonly boundary: string
    readonly headerBlock: string
  }
}

const presentBodyLines = (body: EmlBodyPart): ReadonlyArray<string> =>
  A.some(Str.split(body.content, lineBreakPattern), exceedsLineLimit)
    ? [
        `Content-Type: ${body.contentType}`,
        "Content-Transfer-Encoding: base64",
        "",
        foldBase64Lines(Base64.encode(body.content))
      ]
    : [`Content-Type: ${body.contentType}`, "Content-Transfer-Encoding: 8bit", "", body.content]

const bodySectionLines = (body: O.Option<EmlBodyPart>): ReadonlyArray<string> =>
  O.match(body, {
    onNone: () => ["Content-Type: text/plain; charset=utf-8", "Content-Transfer-Encoding: 8bit", "", ""],
    onSome: presentBodyLines
  })

const attachmentSectionLines = (section: {
  readonly attachment: EmlAttachmentPart
  readonly boundary: string
}): ReadonlyArray<string> => {
  const fileName = sanitizeQuotedValue(section.attachment.fileName)
  return [
    `--${section.boundary}`,
    `Content-Type: application/octet-stream; name="${fileName}"`,
    `Content-Disposition: attachment; filename="${fileName}"`,
    "Content-Transfer-Encoding: base64",
    "",
    foldBase64Lines(Base64.encode(section.attachment.bytes))
  ]
}

/**
 * Assemble a deterministic EML document from message parts already read.
 *
 * **Details**
 *
 * Without attachments the message is single-part with the body's content type; with attachments it becomes
 * `multipart/mixed`, the body first and one base64 part per attachment. A missing body yields an empty `text/plain`
 * part. The output is byte-stable for the same input.
 *
 * **Gotchas**
 *
 * A body part whose lines all fit the 998-octet limit is written verbatim as 8bit; one with a longer line is written
 * as base64, so a one-octet difference flips the whole part between encodings. A lone CR is not a line break here and
 * counts toward its line's length.
 *
 * **Example** (Assemble a single-part message)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { assembleEml, EmlAssemblyInput, EmlBodyPart } from "@beep/libpff/LibpffEml"
 *
 * assembleEml(
 *   EmlAssemblyInput.make({
 *     attachments: [],
 *     body: O.some(EmlBodyPart.make({ content: "hi", contentType: "text/plain" })),
 *     boundary: "b",
 *     headerBlock: "Subject: hi"
 *   })
 * )
 * // => "Subject: hi\r\nMIME-Version: 1.0\r\nContent-Type: text/plain\r\nContent-Transfer-Encoding: 8bit\r\n\r\nhi"
 * ```
 *
 * @category formatting
 */
export const assembleEml = (input: EmlAssemblyInput): string => {
  const headerLines: ReadonlyArray<string> = Str.isNonEmpty(input.headerBlock) ? [input.headerBlock] : []
  return A.isReadonlyArrayEmpty(input.attachments)
    ? A.join([...headerLines, "MIME-Version: 1.0", ...bodySectionLines(input.body)], CRLF)
    : A.join(
        [
          ...headerLines,
          "MIME-Version: 1.0",
          `Content-Type: multipart/mixed; boundary="${input.boundary}"`,
          "",
          `--${input.boundary}`,
          ...bodySectionLines(input.body),
          ...A.flatMap(input.attachments, (attachment) =>
            attachmentSectionLines({ attachment, boundary: input.boundary })
          ),
          `--${input.boundary}--`
        ],
        CRLF
      )
}

/**
 * Unfolded RFC 5322 headers keyed by lowercase field name; repeated fields keep input order.
 *
 * @see {@link InternetHeaderMap.Encoded} for header values grouped by name
 * @category models
 */
export const InternetHeaderMap = S.Record(S.String, S.Array(S.String)).pipe(
  $I.annotate("InternetHeaderMap", {
    description: "Unfolded RFC 5322 headers keyed by lowercase field name; repeated fields keep input order."
  })
)

export type InternetHeaderMap = typeof InternetHeaderMap.Type

export declare namespace InternetHeaderMap {
  /**
   * Encoded representation of {@link InternetHeaderMap}.
   *
   * @see {@link InternetHeaderMap} for the schema that checks header values grouped by name
   * @category models
   */
  export type Encoded = { readonly [key: string]: ReadonlyArray<string> }
}

interface AddressScan {
  readonly angleDepth: number
  readonly commentDepth: number
  readonly current: string
  readonly escaped: boolean
  readonly parts: ReadonlyArray<string>
  readonly quoted: boolean
}

interface AddressStep {
  readonly character: string
  readonly scan: AddressScan
}

const nestingDepthAfter = (step: {
  readonly character: string
  readonly close: string
  readonly depth: number
  readonly open: string
}): number =>
  step.character === step.open
    ? step.depth + 1
    : step.character === step.close
      ? Math.max(0, step.depth - 1)
      : step.depth

const scanUnquotedCharacter = ({ character, scan }: AddressStep): AddressScan => {
  const commentDepth = nestingDepthAfter({ character, close: ")", depth: scan.commentDepth, open: "(" })
  const angleDepth =
    commentDepth === 0
      ? nestingDepthAfter({ character, close: ">", depth: scan.angleDepth, open: "<" })
      : scan.angleDepth
  return commentDepth === 0 && angleDepth === 0 && character === ","
    ? { ...scan, angleDepth, commentDepth, current: "", parts: A.append(scan.parts, scan.current) }
    : { ...scan, angleDepth, commentDepth, current: `${scan.current}${character}` }
}

const scanAddressCharacter = ({ character, scan }: AddressStep): AddressScan => {
  if (scan.escaped || character === "\\") {
    return { ...scan, current: `${scan.current}${character}`, escaped: !scan.escaped }
  }
  const quoted = character === '"' && scan.commentDepth === 0 ? !scan.quoted : scan.quoted
  return quoted
    ? { ...scan, current: `${scan.current}${character}`, quoted }
    : scanUnquotedCharacter({ character, scan: { ...scan, quoted } })
}

const emptyAddressScan: AddressScan = {
  angleDepth: 0,
  commentDepth: 0,
  current: "",
  escaped: false,
  parts: A.empty<string>(),
  quoted: false
}

const splitAddresses = (value: string): ReadonlyArray<string> => {
  const scan = A.reduce(Str.split(value, ""), emptyAddressScan, (state, character) =>
    scanAddressCharacter({ character, scan: state })
  )
  return A.filter(A.map(A.append(scan.parts, scan.current), trimSurroundingWhitespace), Str.isNonEmpty)
}

const unfoldInternetHeaders = (text: string): ReadonlyArray<string> =>
  A.reduce(A.takeWhile(Str.split(text, lineBreakPattern), Str.isNonEmpty), A.empty<string>(), (lines, line) =>
    continuationPattern.test(line)
      ? A.matchRight(lines, {
          onEmpty: () => lines,
          onNonEmpty: (init, last) => A.append(init, `${last} ${trimSurroundingWhitespace(line)}`)
        })
      : A.append(lines, line)
  )

const internetHeaderValues = Match.type<{ readonly key: string; readonly value: string }>().pipe(
  Match.when({ key: Match.is("to", "cc") }, ({ value }) => splitAddresses(value)),
  Match.when({ key: "references" }, ({ value }) => A.filter(Str.split(value, /\s+/), Str.isNonEmpty)),
  Match.orElse(({ value }): ReadonlyArray<string> => [value])
)

interface InternetHeaderField {
  readonly key: string
  readonly values: ReadonlyArray<string>
}

const internetHeaderField = (line: string): O.Option<InternetHeaderField> =>
  headerField(line).pipe(
    O.flatMap((field) =>
      HeaderKey.decodeOption(field.name).pipe(
        O.map((key) => ({ key, values: internetHeaderValues({ key, value: trimSurroundingWhitespace(field.rest) }) }))
      )
    )
  )

/**
 * Unfold RFC 5322 headers and keep repeated fields in input order.
 *
 * **Details**
 *
 * Reading stops at the first blank line. `To` and `Cc` split into addresses (a comma inside quotes, a comment or
 * angle brackets does not split), and `References` splits on whitespace.
 *
 * **Gotchas**
 *
 * Header names become own data properties of the returned record, so a `__proto__` or `constructor` header is an
 * ordinary key; it never reads or replaces `Object.prototype`.
 *
 * **Example** (Read folded addresses)
 *
 * ```ts
 * import { parseInternetHeaders } from "@beep/libpff/LibpffEml"
 *
 * parseInternetHeaders("To: a@example.com,\n b@example.com").to // => ["a@example.com", "b@example.com"]
 * ```
 *
 * @category converting
 */
export const parseInternetHeaders = (text: string): InternetHeaderMap =>
  R.fromIterableWith(
    A.reduce(
      A.getSomes(A.map(unfoldInternetHeaders(text), internetHeaderField)),
      A.empty<InternetHeaderField>(),
      (fields, field) =>
        A.some(fields, (known) => known.key === field.key)
          ? A.map(fields, (known) =>
              known.key === field.key ? { key: known.key, values: A.appendAll(known.values, field.values) } : known
            )
          : A.append(fields, field)
    ),
    (field) => [field.key, field.values]
  )
