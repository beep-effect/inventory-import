/**
 * Boundary response decoders for every QuickBooks Online wire envelope (Entity, QueryResponse, Report, Batch, CDC, Upload, Download and Entitlements XML).
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Str from "effect/String"

import { UnknownValue } from "@beep/schema/Wire"

import { QuickBooksDecodeError } from "../QuickBooksError.errors.ts"
import type { QuickBooksBatchItemOutcome, QuickBooksUploadItemOutcome } from "../QuickBooksModel.schema.ts"
import {
  BatchItemFailed,
  BatchItemSucceeded,
  QuickBooksAttachableUploadResponse,
  QuickBooksBatchResponse,
  QuickBooksCdcResponse,
  QuickBooksDownloadLink,
  QuickBooksEntitlementEntry,
  QuickBooksEntitlementThreshold,
  QuickBooksEntitlementsResponse,
  QuickBooksEntityEnvelope,
  QuickBooksJsonRecord,
  QuickBooksQueryPage,
  QuickBooksReportResponse,
  UploadItemFailed,
  UploadItemSucceeded
} from "../QuickBooksModel.schema.ts"
import { asRecord, extractJsonFault, trimText } from "./faults.ts"

const getString = (input: { readonly record: QuickBooksJsonRecord; readonly key: string }): O.Option<string> =>
  O.filter(R.get(input.record, input.key), P.isString)

const getInt = (input: { readonly record: QuickBooksJsonRecord; readonly key: string }): O.Option<number> =>
  O.filter(R.get(input.record, input.key), (value): value is number => P.isNumber(value) && Number.isInteger(value))

const decodeFailed = (input: {
  readonly operationId: string
  readonly message: string
  readonly intuitTid: O.Option<string>
}): QuickBooksDecodeError =>
  QuickBooksDecodeError.make({
    operationId: input.operationId,
    message: input.message,
    intuitTid: input.intuitTid
  })

const requireRootRecord = (input: {
  readonly operationId: string
  readonly payload: unknown
  readonly intuitTid: O.Option<string>
  readonly label: string
}): Effect.Effect<QuickBooksJsonRecord, QuickBooksDecodeError> => {
  const root = asRecord(input.payload)
  if (O.isNone(root)) {
    return Effect.fail(
      decodeFailed({
        operationId: input.operationId,
        message: `Expected JSON ${input.label} for ${input.operationId}`,
        intuitTid: input.intuitTid
      })
    )
  }
  return Effect.succeed(root.value)
}

/**
 * Parses raw JSON text safely into an unknown value without exposing payload contents in error messages.
 *
 * @category converting
 */
export const parseJsonBody = (input: {
  readonly operationId: string
  readonly text: string
  readonly intuitTid: O.Option<string>
}): Effect.Effect<unknown, QuickBooksDecodeError> =>
  UnknownValue.FromJson.decodeEffect(input.text).pipe(
    Effect.mapError(() =>
      decodeFailed({
        operationId: input.operationId,
        message: `Expected valid JSON response body for ${input.operationId}`,
        intuitTid: input.intuitTid
      })
    )
  )

/**
 * Decodes a standard QuickBooks Online entity envelope (`{ <EnvelopeKey>: {...}, time }`), supporting Budget time-only deletes and RecurringTransaction QueryResponse reads.
 *
 * @category converting
 */
export const decodeEntityEnvelope = Effect.fnUntraced(function* (input: {
  readonly operationId: string
  readonly envelopeKey: string
  readonly allowEmptyEnvelope: boolean
  readonly payload: unknown
  readonly intuitTid: O.Option<string>
}): Effect.fn.Return<QuickBooksEntityEnvelope, QuickBooksDecodeError> {
  const root = yield* requireRootRecord({
    operationId: input.operationId,
    payload: input.payload,
    intuitTid: input.intuitTid,
    label: "object envelope"
  })
  const time = getString({ record: root, key: "time" })
  const direct = O.flatMap(R.get(root, input.envelopeKey), asRecord)
  if (O.isSome(direct)) {
    return QuickBooksEntityEnvelope.make({
      envelopeKey: input.envelopeKey,
      entity: direct.value,
      time,
      intuitTid: input.intuitTid
    })
  }
  const fromQueryResponse = R.get(root, "QueryResponse").pipe(
    O.flatMap(asRecord),
    O.flatMap((qr) => R.get(qr, input.envelopeKey)),
    O.filter((value): value is ReadonlyArray<unknown> => A.isArray(value)),
    O.flatMap(A.head),
    O.flatMap(asRecord)
  )
  if (O.isSome(fromQueryResponse)) {
    return QuickBooksEntityEnvelope.make({
      envelopeKey: input.envelopeKey,
      entity: fromQueryResponse.value,
      time,
      intuitTid: input.intuitTid
    })
  }
  if (input.allowEmptyEnvelope) {
    return QuickBooksEntityEnvelope.make({
      envelopeKey: input.envelopeKey,
      entity: root,
      time,
      intuitTid: input.intuitTid
    })
  }
  return yield* decodeFailed({
    operationId: input.operationId,
    message: `Missing expected envelope key ${input.envelopeKey} in response for ${input.operationId}`,
    intuitTid: input.intuitTid
  })
})

/**
 * Decodes an unwrapped raw JSON object response (such as TaxService).
 *
 * @category converting
 */
export const decodeRawJsonEnvelope = Effect.fnUntraced(function* (input: {
  readonly operationId: string
  readonly envelopeKey: string
  readonly payload: unknown
  readonly intuitTid: O.Option<string>
}): Effect.fn.Return<QuickBooksEntityEnvelope, QuickBooksDecodeError> {
  const root = yield* requireRootRecord({
    operationId: input.operationId,
    payload: input.payload,
    intuitTid: input.intuitTid,
    label: "object response"
  })
  return QuickBooksEntityEnvelope.make({
    envelopeKey: input.envelopeKey,
    entity: root,
    time: getString({ record: root, key: "time" }),
    intuitTid: input.intuitTid
  })
})

const findQueryEntityArray = (input: {
  readonly queryResponse: QuickBooksJsonRecord
  readonly expectedKey: string
}): { readonly entityName: string; readonly items: ReadonlyArray<QuickBooksJsonRecord> } => {
  if (Str.isNonEmpty(input.expectedKey)) {
    const exact = R.get(input.queryResponse, input.expectedKey)
    if (O.isSome(exact) && A.isArray(exact.value)) {
      return {
        entityName: input.expectedKey,
        items: A.getSomes(A.map(exact.value, asRecord))
      }
    }
  }
  const metaKeys = ["startPosition", "maxResults", "totalCount"]
  const candidate = A.findFirst(R.toEntries(input.queryResponse), ([key, value]) => {
    const isMeta = A.some(metaKeys, (meta) => meta === key)
    return !isMeta && A.isArray(value)
  })
  return O.match(candidate, {
    onNone: () => ({ entityName: input.expectedKey, items: [] }),
    onSome: ([key, value]) => ({
      entityName: key,
      items: A.isArray(value) ? A.getSomes(A.map(value, asRecord)) : []
    })
  })
}

/**
 * Decodes a QuickBooks Online QueryResponse envelope into a typed page.
 *
 * @category converting
 */
export const decodeQueryPage = Effect.fnUntraced(function* (input: {
  readonly operationId: string
  readonly expectedEntityKey: string
  readonly payload: unknown
  readonly intuitTid: O.Option<string>
}): Effect.fn.Return<QuickBooksQueryPage, QuickBooksDecodeError> {
  const root = yield* requireRootRecord({
    operationId: input.operationId,
    payload: input.payload,
    intuitTid: input.intuitTid,
    label: "object QueryResponse envelope"
  })
  const queryResponse = O.flatMap(R.get(root, "QueryResponse"), asRecord)
  if (O.isNone(queryResponse)) {
    return yield* decodeFailed({
      operationId: input.operationId,
      message: `Missing QueryResponse envelope in response for ${input.operationId}`,
      intuitTid: input.intuitTid
    })
  }
  const extracted = findQueryEntityArray({
    queryResponse: queryResponse.value,
    expectedKey: input.expectedEntityKey
  })
  return QuickBooksQueryPage.make({
    entityName: extracted.entityName,
    items: extracted.items,
    startPosition: getInt({ record: queryResponse.value, key: "startPosition" }),
    maxResults: getInt({ record: queryResponse.value, key: "maxResults" }),
    totalCount: getInt({ record: queryResponse.value, key: "totalCount" }),
    time: getString({ record: root, key: "time" }),
    intuitTid: input.intuitTid
  })
})

/**
 * Decodes a QuickBooks Online Report response (`{ Header, Columns, Rows }`).
 *
 * @category converting
 */
export const decodeReportResponse = Effect.fnUntraced(function* (input: {
  readonly operationId: string
  readonly payload: unknown
  readonly intuitTid: O.Option<string>
}): Effect.fn.Return<QuickBooksReportResponse, QuickBooksDecodeError> {
  const root = yield* requireRootRecord({
    operationId: input.operationId,
    payload: input.payload,
    intuitTid: input.intuitTid,
    label: "report object"
  })
  const header = O.flatMap(R.get(root, "Header"), asRecord)
  if (O.isNone(header)) {
    return yield* decodeFailed({
      operationId: input.operationId,
      message: `Missing Header object in report response for ${input.operationId}`,
      intuitTid: input.intuitTid
    })
  }
  const columnsOpt = O.flatMap(R.get(root, "Columns"), asRecord)
  const rowsOpt = O.flatMap(R.get(root, "Rows"), asRecord)
  return QuickBooksReportResponse.make({
    reportName: getString({ record: header.value, key: "ReportName" }),
    header: header.value,
    columns: O.isSome(columnsOpt) ? columnsOpt.value : {},
    rows: O.isSome(rowsOpt) ? rowsOpt.value : {},
    intuitTid: input.intuitTid
  })
})

const decodeBatchEntry = (input: {
  readonly raw: unknown
  readonly status: number
  readonly intuitTid: O.Option<string>
}): O.Option<QuickBooksBatchItemOutcome> =>
  O.map(asRecord(input.raw), (entry) => {
    const bIdOpt = getString({ record: entry, key: "bId" })
    const bId = O.isSome(bIdOpt) ? bIdOpt.value : ""
    const fault = extractJsonFault({ payload: entry, status: input.status, intuitTid: input.intuitTid })
    if (O.isSome(fault)) {
      return BatchItemFailed.make({ bId, fault: fault.value })
    }
    return BatchItemSucceeded.make({ bId, payload: entry })
  })

/**
 * Decodes a QuickBooks Online Batch response preserving both successful items and partial per-item Faults.
 *
 * @category converting
 */
export const decodeBatchResponse = Effect.fnUntraced(function* (input: {
  readonly operationId: string
  readonly payload: unknown
  readonly status: number
  readonly intuitTid: O.Option<string>
}): Effect.fn.Return<QuickBooksBatchResponse, QuickBooksDecodeError> {
  const root = yield* requireRootRecord({
    operationId: input.operationId,
    payload: input.payload,
    intuitTid: input.intuitTid,
    label: "BatchItemResponse object"
  })
  const rawItems = R.get(root, "BatchItemResponse")
  if (O.isNone(rawItems) || !A.isArray(rawItems.value)) {
    return yield* decodeFailed({
      operationId: input.operationId,
      message: `Missing BatchItemResponse array for ${input.operationId}`,
      intuitTid: input.intuitTid
    })
  }
  const items = A.getSomes(
    A.map(rawItems.value, (entry) => decodeBatchEntry({ raw: entry, status: input.status, intuitTid: input.intuitTid }))
  )
  return QuickBooksBatchResponse.make({
    items,
    time: getString({ record: root, key: "time" }),
    intuitTid: input.intuitTid
  })
})

/**
 * Decodes a QuickBooks Online Change Data Capture response (`{ CDCResponse: [{ QueryResponse: [...] }], time }`).
 *
 * @category converting
 */
export const decodeCdcResponse = Effect.fnUntraced(function* (input: {
  readonly operationId: string
  readonly payload: unknown
  readonly intuitTid: O.Option<string>
}): Effect.fn.Return<QuickBooksCdcResponse, QuickBooksDecodeError> {
  const root = yield* requireRootRecord({
    operationId: input.operationId,
    payload: input.payload,
    intuitTid: input.intuitTid,
    label: "CDCResponse object"
  })
  const cdcArray = R.get(root, "CDCResponse")
  if (O.isNone(cdcArray) || !A.isArray(cdcArray.value)) {
    return yield* decodeFailed({
      operationId: input.operationId,
      message: `Missing CDCResponse array for ${input.operationId}`,
      intuitTid: input.intuitTid
    })
  }
  const queryResponses = A.flatMap(cdcArray.value, (bucket) =>
    O.match(asRecord(bucket), {
      onNone: () => [],
      onSome: (record) =>
        O.match(R.get(record, "QueryResponse"), {
          onNone: () => [],
          onSome: (qr) => (A.isArray(qr) ? A.getSomes(A.map(qr, asRecord)) : [])
        })
    })
  )
  return QuickBooksCdcResponse.make({
    queryResponses,
    time: getString({ record: root, key: "time" }),
    intuitTid: input.intuitTid
  })
})

const decodeUploadEntry = (input: {
  readonly raw: unknown
  readonly status: number
  readonly intuitTid: O.Option<string>
}): O.Option<QuickBooksUploadItemOutcome> =>
  O.flatMap(asRecord(input.raw), (entry): O.Option<QuickBooksUploadItemOutcome> => {
    const fault = extractJsonFault({ payload: entry, status: input.status, intuitTid: input.intuitTid })
    if (O.isSome(fault)) {
      return O.some<QuickBooksUploadItemOutcome>(UploadItemFailed.make({ fault: fault.value }))
    }
    return R.get(entry, "Attachable").pipe(
      O.flatMap(asRecord),
      O.map((attachable): QuickBooksUploadItemOutcome => UploadItemSucceeded.make({ attachable }))
    )
  })

/**
 * Decodes an Attachable multipart upload response (`{ AttachableResponse: [...] }`).
 *
 * @category converting
 */
export const decodeUploadResponse = Effect.fnUntraced(function* (input: {
  readonly operationId: string
  readonly payload: unknown
  readonly status: number
  readonly intuitTid: O.Option<string>
}): Effect.fn.Return<QuickBooksAttachableUploadResponse, QuickBooksDecodeError> {
  const root = yield* requireRootRecord({
    operationId: input.operationId,
    payload: input.payload,
    intuitTid: input.intuitTid,
    label: "AttachableResponse object"
  })
  const rawItems = R.get(root, "AttachableResponse")
  if (O.isNone(rawItems) || !A.isArray(rawItems.value)) {
    return yield* decodeFailed({
      operationId: input.operationId,
      message: `Missing AttachableResponse array for ${input.operationId}`,
      intuitTid: input.intuitTid
    })
  }
  const items = A.getSomes(
    A.map(rawItems.value, (entry) =>
      decodeUploadEntry({ raw: entry, status: input.status, intuitTid: input.intuitTid })
    )
  )
  return QuickBooksAttachableUploadResponse.make({
    items,
    time: getString({ record: root, key: "time" }),
    intuitTid: input.intuitTid
  })
})

/**
 * Decodes a plain-text temporary download link returned by Attachable download.
 *
 * @category converting
 */
export const decodeDownloadLink = (input: {
  readonly operationId: string
  readonly text: string
  readonly intuitTid: O.Option<string>
}): Effect.Effect<QuickBooksDownloadLink, QuickBooksDecodeError> => {
  const cleaned = trimText(input.text)
  const unquoted = Str.startsWith('"')(cleaned) && Str.endsWith('"')(cleaned) ? Str.slice(1, -1)(cleaned) : cleaned
  if (Str.isEmpty(unquoted)) {
    return Effect.fail(
      decodeFailed({
        operationId: input.operationId,
        message: `Empty download link returned by ${input.operationId}`,
        intuitTid: input.intuitTid
      })
    )
  }
  return Effect.succeed(
    QuickBooksDownloadLink.make({
      url: unquoted,
      intuitTid: input.intuitTid
    })
  )
}

const xmlTagText = (input: { readonly xml: string; readonly tag: string }): O.Option<string> => {
  const pattern = new RegExp(`<${input.tag}>([\\s\\S]*?)<\\/${input.tag}>`)
  const found = Str.match(pattern)(input.xml)
  return O.flatMap(found, (groups) => A.get(groups, 1)).pipe(O.map(trimText))
}

const xmlInt = (input: { readonly xml: string; readonly tag: string }): O.Option<number> =>
  O.flatMap(xmlTagText(input), (text) => {
    const parsed = Number.parseInt(text, 10)
    return Number.isNaN(parsed) ? O.none() : O.some(parsed)
  })

const textOrEmpty = (value: O.Option<string>): string => (O.isSome(value) ? value.value : "")
const intOrZero = (value: O.Option<number>): number => (O.isSome(value) ? value.value : 0)

const parseEntitlementEntries = (xml: string): ReadonlyArray<QuickBooksEntitlementEntry> => {
  const matches = A.fromIterable(Str.matchAll(/<Entitlement\s+id="([^"]*)">([\s\S]*?)<\/Entitlement>/g)(xml))
  return A.map(matches, (match) => {
    const id = textOrEmpty(A.get(match, 1))
    const body = textOrEmpty(A.get(match, 2))
    return QuickBooksEntitlementEntry.make({
      id,
      name: textOrEmpty(xmlTagText({ xml: body, tag: "name" })),
      term: textOrEmpty(xmlTagText({ xml: body, tag: "term" }))
    })
  })
}

const parseThresholdEntries = (xml: string): ReadonlyArray<QuickBooksEntitlementThreshold> => {
  const matches = A.fromIterable(Str.matchAll(/<threshold>([\s\S]*?)<\/threshold>/g)(xml))
  return A.map(matches, (match) => {
    const body = textOrEmpty(A.get(match, 1))
    return QuickBooksEntitlementThreshold.make({
      name: textOrEmpty(xmlTagText({ xml: body, tag: "name" })),
      limit: intOrZero(xmlInt({ xml: body, tag: "limit" })),
      enforced: O.exists(xmlTagText({ xml: body, tag: "enforced" }), (v) => v === "true"),
      currentCount: intOrZero(xmlInt({ xml: body, tag: "currentCount" })),
      aboveThreshold: O.exists(xmlTagText({ xml: body, tag: "aboveThreshold" }), (v) => v === "true")
    })
  })
}

/**
 * Decodes an Intuit EntitlementsResponse XML (or JSON) payload.
 *
 * @category converting
 */
export const decodeEntitlementsResponse = (input: {
  readonly operationId: string
  readonly text: string
  readonly intuitTid: O.Option<string>
}): Effect.Effect<QuickBooksEntitlementsResponse, QuickBooksDecodeError> => {
  const cleaned = trimText(input.text)
  if (!Str.includes("<EntitlementsResponse")(cleaned)) {
    return Effect.fail(
      decodeFailed({
        operationId: input.operationId,
        message: `Expected EntitlementsResponse XML body for ${input.operationId}`,
        intuitTid: input.intuitTid
      })
    )
  }
  const qboFlag = xmlTagText({ xml: cleaned, tag: "QboCompany" }).pipe(O.map((v) => v === "true"))
  return Effect.succeed(
    QuickBooksEntitlementsResponse.make({
      qboCompany: O.isSome(qboFlag) ? qboFlag.value : true,
      planName: xmlTagText({ xml: cleaned, tag: "PlanName" }),
      maxUsers: xmlInt({ xml: cleaned, tag: "MaxUsers" }),
      currentUsers: xmlInt({ xml: cleaned, tag: "CurrentUsers" }),
      daysRemainingTrial: xmlInt({ xml: cleaned, tag: "DaysRemainingTrial" }),
      entitlements: parseEntitlementEntries(cleaned),
      thresholds: parseThresholdEntries(cleaned),
      intuitTid: input.intuitTid
    })
  )
}
