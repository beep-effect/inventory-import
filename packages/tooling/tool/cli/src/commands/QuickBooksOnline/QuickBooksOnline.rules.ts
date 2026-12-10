/**
 * Pure offline compiler turning pinned Intuit Accounting API JSON and curations into the operation inventory, generated driver files and coverage/drift checks.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { pipe } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { CurationsFile } from "./QuickBooksOnline.schema.ts"
import {
  CuratedExtraOperation,
  InventoryHttpMethod,
  InventoryOperation,
  InventoryOperationGroup,
  InventoryRequestEncoding,
  InventoryResponseEncoding,
  OperationInventory,
  OperationPrerequisites,
  QuickBooksCheckFinding
} from "./QuickBooksOnline.schema.ts"

const toLower = (text: string): string => Str.toLowerCase(text)

const quote = (text: string): string => `"${Str.replace(/([\\"])/g, "\\$1")(text)}"`

const operationEquals = S.toEquivalence(InventoryOperation)

/**
 * Raw upstream Intuit operation entry parsed from EntityJsonObject_v1.json.
 *
 * @category models
 */
export interface RawUpstreamOperation {
  /** Documentation title of the operation. */
  readonly name: string
  /** Raw Operation string from Intuit's definition object. */
  readonly operation: string
  /** Raw Content type string from Intuit's definition object. */
  readonly contentType: string
}

/**
 * Parsed raw upstream bundle passed into compileInventory.
 *
 * @category models
 */
export interface UpstreamBundle {
  /** Default minor version parsed from QboMinorVersions.json. */
  readonly minorVersion: number
  /** Report resource names (PascalCase) from TocJsonObject_v1.json. */
  readonly reportResources: ReadonlyArray<string>
  /** Map from PascalCase resource name to lowercase URL slug from TocJsonObject_v1.json. */
  readonly resourceSlugs: Readonly<Record<string, string>>
  /** Map from PascalCase resource name -> raw operation group (CREATE/READ/...) -> entries. */
  readonly entities: Readonly<Record<string, Readonly<Record<string, ReadonlyArray<RawUpstreamOperation>>>>>
}

const toPascalResource = (resource: string): string => (resource === "Exchangerate" ? "ExchangeRate" : resource)

const stripOperationAnnotations = (rawLine: string): string => {
  const withoutPrefix = Str.replace(/^(FR locale|non-FR locales)\s*-\s*/i, "")(rawLine)
  return Str.replace(/^POST\s*\([^)]*\)\s*/i, "POST ")(withoutPrefix)
}

const parseMethodAndUrl = (rawOp: string): { readonly method: InventoryHttpMethod; readonly url: string } => {
  const lines = A.filter(Str.split("\n")(rawOp), (line) => Str.includes("/")(line))
  const firstLine = O.getOrElse(A.head(lines), () => rawOp)
  const cleaned = stripOperationAnnotations(firstLine)
  const methodMatch = Str.match(/\b(GET|POST)\b/)(cleaned)
  const methodWord = methodMatch.pipe(
    O.flatMap((m) => A.get(m, 1)),
    O.getOrElse(() => "GET")
  )
  const method = methodWord === "POST" ? InventoryHttpMethod.Enum.POST : InventoryHttpMethod.Enum.GET
  const pathMatch = Str.match(/(\/[^\s]+)/)(cleaned)
  const url = pathMatch.pipe(
    O.flatMap((m) => A.get(m, 1)),
    O.getOrElse(() => "")
  )
  return { method, url }
}

const splitPathAndStaticQuery = (
  rawUrl: string
): {
  readonly path: string
  readonly staticQuery: Readonly<Record<string, string>>
} => {
  const parts = Str.split("?")(rawUrl)
  const rawPath = O.getOrElse(A.head(parts), () => rawUrl)
  const queryPart = O.getOrElse(A.get(parts, 1), () => "")
  const normalizedPath = pipe(
    rawPath,
    Str.replace(/<realmID>/gi, "{realmId}"),
    Str.replace(/<parentid>/gi, "{parentId}"),
    Str.replace(/<[A-Za-z0-9_]+>/g, "{entityId}")
  )

  if (Str.isEmpty(queryPart) || Str.includes("<")(queryPart)) {
    return { path: normalizedPath, staticQuery: {} }
  }
  const pairs = A.getSomes(
    A.map(Str.split("&")(queryPart), (segment) => {
      const kv = Str.split("=")(segment)
      const key = A.head(kv)
      const val = A.get(kv, 1)
      if (O.isNone(key) || O.isNone(val) || Str.isEmpty(key.value)) return O.none()
      return O.some([key.value, val.value] as const)
    })
  )
  return { path: normalizedPath, staticQuery: R.fromEntries(pairs) }
}

const sourceUrlFor = (input: {
  readonly resource: string
  readonly isReport: boolean
  readonly slugs: Readonly<Record<string, string>>
  readonly curations: CurationsFile
}): string => {
  const slug = O.getOrElse(R.get(input.slugs, input.resource), () => toLower(input.resource))
  const base = input.isReport ? input.curations.reportDocUrl : input.curations.baseDocUrl
  return `${base}/${slug}`
}

const prerequisitesFor = (input: {
  readonly resource: string
  readonly curations: CurationsFile
}): OperationPrerequisites =>
  O.getOrElse(R.get(input.curations.prerequisitesByResource, input.resource), () => OperationPrerequisites.none)

const envelopeKeyFor = (input: { readonly resource: string; readonly curations: CurationsFile }): string =>
  O.getOrElse(R.get(input.curations.envelopeKeyOverrides, input.resource), () => input.resource)

const queryEntityFor = (input: { readonly resource: string; readonly curations: CurationsFile }): string =>
  O.getOrElse(R.get(input.curations.queryEntityOverrides, input.resource), () => envelopeKeyFor(input))

const isVoidOperation = (raw: RawUpstreamOperation): boolean =>
  Str.includes("Void")(raw.name) || Str.includes("void")(raw.operation)

const isSparseOperation = (raw: RawUpstreamOperation): boolean => Str.includes("Sparse")(raw.name)

interface ActionClassification {
  readonly action: string
  readonly operationId: string
  readonly group: InventoryOperationGroup
  readonly requestEncoding: InventoryRequestEncoding
  readonly responseEncoding: InventoryResponseEncoding
  readonly supportsRequestId: boolean
  readonly requestIdMaxLength: number
  readonly supportsPagination: boolean
  readonly queryEntityName: string
  readonly streamExport: O.Option<string>
}

const makeClassification = (input: {
  readonly action: string
  readonly operationId: string
  readonly group?: InventoryOperationGroup
  readonly requestEncoding?: InventoryRequestEncoding
  readonly responseEncoding?: InventoryResponseEncoding
  readonly supportsRequestId?: boolean
  readonly requestIdMaxLength?: number
  readonly supportsPagination?: boolean
  readonly queryEntityName?: string
  readonly streamExport?: O.Option<string>
}): ActionClassification => ({
  action: input.action,
  operationId: input.operationId,
  group: O.getOrElse(O.fromUndefinedOr(input.group), () => InventoryOperationGroup.Enum.Entity),
  requestEncoding: O.getOrElse(O.fromUndefinedOr(input.requestEncoding), () => InventoryRequestEncoding.Enum.None),
  responseEncoding: O.getOrElse(
    O.fromUndefinedOr(input.responseEncoding),
    () => InventoryResponseEncoding.Enum.JsonEntity
  ),
  supportsRequestId: O.getOrElse(O.fromUndefinedOr(input.supportsRequestId), () => false),
  requestIdMaxLength: O.getOrElse(O.fromUndefinedOr(input.requestIdMaxLength), () => 0),
  supportsPagination: O.getOrElse(O.fromUndefinedOr(input.supportsPagination), () => false),
  queryEntityName: O.getOrElse(O.fromUndefinedOr(input.queryEntityName), () => ""),
  streamExport: O.getOrElse(O.fromUndefinedOr(input.streamExport), () => O.none<string>())
})

const classifyItemVariant = (input: {
  readonly groupKey: string
  readonly name: string
  readonly queryEntity: string
}): O.Option<ActionClassification> => {
  const lower = toLower(input.name)
  const variant = Str.includes("category")(lower)
    ? O.some("Category")
    : Str.includes("bundle")(lower)
      ? O.some("Bundle")
      : O.none()
  return O.map(variant, (kind) => {
    const byGroup: Readonly<Record<string, ActionClassification>> = {
      CREATE: makeClassification({
        action: `Create${kind}`,
        operationId: `createItem${kind}`,
        requestEncoding: InventoryRequestEncoding.Enum.Json,
        supportsRequestId: true,
        requestIdMaxLength: 50
      }),
      READ: makeClassification({
        action: `Read${kind}`,
        operationId: `readItem${kind}`
      }),
      UPDATE: makeClassification({
        action: `Update${kind}`,
        operationId: `updateItem${kind}`,
        requestEncoding: InventoryRequestEncoding.Enum.Json,
        supportsRequestId: true,
        requestIdMaxLength: 50
      })
    }
    return O.getOrElse(R.get(byGroup, input.groupKey), () =>
      makeClassification({
        action: `Query${kind}`,
        operationId: `queryItem${kind}`,
        responseEncoding: InventoryResponseEncoding.Enum.JsonQuery,
        supportsPagination: true,
        queryEntityName: input.queryEntity,
        streamExport: O.some(`queryItem${kind}Stream`)
      })
    )
  })
}

const classifyTaxClassification = (raw: RawUpstreamOperation): ActionClassification => {
  const lower = toLower(raw.name)
  if (Str.includes("parent")(lower)) {
    return makeClassification({
      action: "ReadChildren",
      operationId: "readTaxClassificationChildren",
      responseEncoding: InventoryResponseEncoding.Enum.JsonQuery
    })
  }
  if (Str.includes("level")(lower)) {
    return makeClassification({
      action: "ReadByLevel",
      operationId: "readTaxClassificationsByLevel",
      responseEncoding: InventoryResponseEncoding.Enum.JsonQuery
    })
  }
  if (Str.includes("by id")(lower)) {
    return makeClassification({
      action: "Read",
      operationId: "readTaxClassification"
    })
  }
  return makeClassification({
    action: "ReadAll",
    operationId: "readAllTaxClassifications",
    responseEncoding: InventoryResponseEncoding.Enum.JsonQuery
  })
}

const staticSpecialResources: Readonly<Record<string, ActionClassification>> = {
  Batch: makeClassification({
    action: "Batch",
    operationId: "executeBatch",
    group: InventoryOperationGroup.Enum.Batch,
    requestEncoding: InventoryRequestEncoding.Enum.Json,
    responseEncoding: InventoryResponseEncoding.Enum.JsonBatch,
    supportsRequestId: true,
    requestIdMaxLength: 36
  }),
  ChangeDataCapture: makeClassification({
    action: "Cdc",
    operationId: "getChangeDataCapture",
    group: InventoryOperationGroup.Enum.ChangeDataCapture,
    responseEncoding: InventoryResponseEncoding.Enum.JsonCdc
  }),
  Entitlements: makeClassification({
    action: "Read",
    operationId: "readEntitlements",
    group: InventoryOperationGroup.Enum.System,
    responseEncoding: InventoryResponseEncoding.Enum.XmlEntitlements
  }),
  TaxService: makeClassification({
    action: "Create",
    operationId: "createTaxService",
    requestEncoding: InventoryRequestEncoding.Enum.Json,
    responseEncoding: InventoryResponseEncoding.Enum.JsonRaw
  })
}

const classifySpecialResource = (input: {
  readonly resource: string
  readonly groupKey: string
  readonly raw: RawUpstreamOperation
  readonly queryEntity: string
}): O.Option<ActionClassification> => {
  const direct = R.get(staticSpecialResources, input.resource)
  if (O.isSome(direct)) return direct
  if (input.resource === "TaxClassification") return O.some(classifyTaxClassification(input.raw))
  if (
    input.resource === "Exchangerate" &&
    input.groupKey === "QUERY" &&
    Str.includes("sourcecurrencycode")(input.raw.operation)
  ) {
    return O.some(makeClassification({ action: "ReadByCurrency", operationId: "readExchangeRate" }))
  }
  if (input.resource === "Item") {
    return classifyItemVariant({
      groupKey: input.groupKey,
      name: input.raw.name,
      queryEntity: input.queryEntity
    })
  }
  return O.none()
}

const classifyStandardAction = (input: {
  readonly resource: string
  readonly groupKey: string
  readonly raw: RawUpstreamOperation
  readonly queryEntity: string
}): ActionClassification => {
  const pascal = toPascalResource(input.resource)
  const sparse = isSparseOperation(input.raw)
  const isVoid = isVoidOperation(input.raw)
  const table: Readonly<Record<string, ActionClassification>> = {
    UPLOAD: makeClassification({
      action: "Upload",
      operationId: "uploadAttachable",
      group: InventoryOperationGroup.Enum.Attachment,
      requestEncoding: InventoryRequestEncoding.Enum.Multipart,
      responseEncoding: InventoryResponseEncoding.Enum.JsonUpload,
      supportsRequestId: true,
      requestIdMaxLength: 50
    }),
    DOWNLOAD: makeClassification({
      action: "Download",
      operationId: "downloadAttachable",
      group: InventoryOperationGroup.Enum.Attachment,
      responseEncoding: InventoryResponseEncoding.Enum.PlainText
    }),
    PDF: makeClassification({
      action: "Pdf",
      operationId: `get${pascal}Pdf`,
      responseEncoding: InventoryResponseEncoding.Enum.PdfStream
    }),
    SEND: makeClassification({
      action: "Send",
      operationId: `send${pascal}`,
      requestEncoding: InventoryRequestEncoding.Enum.OctetStream
    }),
    CREATE: makeClassification({
      action: "Create",
      operationId: `create${pascal}`,
      requestEncoding: InventoryRequestEncoding.Enum.Json,
      supportsRequestId: true,
      requestIdMaxLength: 50
    }),
    READ: makeClassification({
      action: "Read",
      operationId: `read${pascal}`
    }),
    UPDATE: makeClassification({
      action: sparse ? "SparseUpdate" : "Update",
      operationId: sparse ? `sparseUpdate${pascal}` : `update${pascal}`,
      requestEncoding: InventoryRequestEncoding.Enum.Json,
      supportsRequestId: true,
      requestIdMaxLength: 50
    }),
    DELETE: makeClassification({
      action: isVoid ? "Void" : "Delete",
      operationId: isVoid ? `void${pascal}` : `delete${pascal}`,
      requestEncoding: InventoryRequestEncoding.Enum.Json,
      supportsRequestId: true,
      requestIdMaxLength: 50
    })
  }
  return O.getOrElse(R.get(table, input.groupKey), () =>
    makeClassification({
      action: "Query",
      operationId: `query${pascal}`,
      responseEncoding: InventoryResponseEncoding.Enum.JsonQuery,
      supportsPagination: true,
      queryEntityName: input.queryEntity,
      streamExport: O.some(`query${pascal}Stream`)
    })
  )
}

const normalizeSendPath = (input: { readonly resource: string; readonly path: string }): string =>
  Str.isEmpty(input.path)
    ? `/v3/company/{realmId}/${toLower(input.resource)}/{entityId}/send`
    : Str.replace(/\?.*$/, "")(input.path)

const makeReportOperation = (input: {
  readonly operationId: string
  readonly resource: string
  readonly title: string
  readonly method: InventoryHttpMethod
  readonly path: string
  readonly staticQuery: Readonly<Record<string, string>>
  readonly sourceUrl: string
  readonly upstream: UpstreamBundle
  readonly curations: CurationsFile
}): InventoryOperation =>
  InventoryOperation.make({
    operationId: input.operationId,
    resource: input.resource,
    action: "QueryReport",
    group: InventoryOperationGroup.Enum.Report,
    title: input.title,
    method: input.method,
    path: input.path,
    staticQuery: input.staticQuery,
    sourceUrl: input.sourceUrl,
    reviewDate: input.curations.reviewDate,
    minorVersion: input.upstream.minorVersion,
    requestEncoding: InventoryRequestEncoding.Enum.None,
    responseEncoding: InventoryResponseEncoding.Enum.JsonReport,
    envelopeKey: input.resource,
    supportsRequestId: false,
    requestIdMaxLength: 0,
    allowEmptyEnvelope: false,
    supportsPagination: false,
    queryEntityName: "",
    prerequisites: prerequisitesFor({ resource: input.resource, curations: input.curations }),
    publicExport: input.operationId,
    streamExport: O.none(),
    contractTest: `wire:${input.operationId}`
  })

const compileReportEntries = (input: {
  readonly resource: string
  readonly raw: RawUpstreamOperation
  readonly upstream: UpstreamBundle
  readonly curations: CurationsFile
}): ReadonlyArray<InventoryOperation> => {
  const sourceUrl = sourceUrlFor({
    resource: input.resource,
    isReport: true,
    slugs: input.upstream.resourceSlugs,
    curations: input.curations
  })
  if (input.resource === "TrialBalance") {
    return [
      makeReportOperation({
        operationId: "getTrialBalanceReport",
        resource: "TrialBalance",
        title: "Query TrialBalance report",
        method: InventoryHttpMethod.Enum.GET,
        path: "/v3/company/{realmId}/reports/TrialBalance",
        staticQuery: {},
        sourceUrl,
        upstream: input.upstream,
        curations: input.curations
      }),
      makeReportOperation({
        operationId: "getTrialBalanceFrReport",
        resource: "TrialBalanceFR",
        title: "Query TrialBalanceFR report (FR locale)",
        method: InventoryHttpMethod.Enum.GET,
        path: "/v3/company/{realmId}/reports/TrialBalanceFR",
        staticQuery: {},
        sourceUrl,
        upstream: input.upstream,
        curations: input.curations
      })
    ]
  }
  const parsed = parseMethodAndUrl(input.raw.operation)
  const split = splitPathAndStaticQuery(parsed.url)
  return [
    makeReportOperation({
      operationId: `get${toPascalResource(input.resource)}Report`,
      resource: input.resource,
      title: `Query ${input.resource} report`,
      method: parsed.method,
      path: split.path,
      staticQuery: split.staticQuery,
      sourceUrl,
      upstream: input.upstream,
      curations: input.curations
    })
  ]
}

const compileEntityEntry = (input: {
  readonly resource: string
  readonly groupKey: string
  readonly raw: RawUpstreamOperation
  readonly upstream: UpstreamBundle
  readonly curations: CurationsFile
}): InventoryOperation => {
  const envelopeKey = envelopeKeyFor({ resource: input.resource, curations: input.curations })
  const queryEntity = queryEntityFor({ resource: input.resource, curations: input.curations })
  const classification = O.getOrElse(
    classifySpecialResource({
      resource: input.resource,
      groupKey: input.groupKey,
      raw: input.raw,
      queryEntity
    }),
    () =>
      classifyStandardAction({
        resource: input.resource,
        groupKey: input.groupKey,
        raw: input.raw,
        queryEntity
      })
  )
  const parsed = parseMethodAndUrl(input.raw.operation)
  const split = splitPathAndStaticQuery(parsed.url)
  const isSend = classification.action === "Send"
  const path = isSend ? normalizeSendPath({ resource: input.resource, path: split.path }) : split.path
  const allowEmptyEnvelope =
    classification.action === "Delete" &&
    A.some(input.curations.optionalDeleteEnvelopeEntities, (name) => name === input.resource)

  return InventoryOperation.make({
    operationId: classification.operationId,
    resource: input.resource,
    action: classification.action,
    group: classification.group,
    title: input.raw.name,
    method: isSend ? InventoryHttpMethod.Enum.POST : parsed.method,
    path,
    staticQuery: isSend ? {} : split.staticQuery,
    sourceUrl: sourceUrlFor({
      resource: input.resource,
      isReport: false,
      slugs: input.upstream.resourceSlugs,
      curations: input.curations
    }),
    reviewDate: input.curations.reviewDate,
    minorVersion: input.upstream.minorVersion,
    requestEncoding: classification.requestEncoding,
    responseEncoding: classification.responseEncoding,
    envelopeKey,
    supportsRequestId: classification.supportsRequestId,
    requestIdMaxLength: classification.requestIdMaxLength,
    allowEmptyEnvelope,
    supportsPagination: classification.supportsPagination,
    queryEntityName: classification.queryEntityName,
    prerequisites: prerequisitesFor({ resource: input.resource, curations: input.curations }),
    publicExport: classification.operationId,
    streamExport: classification.streamExport,
    contractTest: `wire:${classification.operationId}`
  })
}

const fromExtraOperation = (input: {
  readonly extra: CuratedExtraOperation
  readonly minorVersion: number
  readonly reviewDate: string
}): InventoryOperation =>
  InventoryOperation.make({
    operationId: input.extra.operationId,
    resource: input.extra.resource,
    action: input.extra.action,
    group: input.extra.group,
    title: input.extra.title,
    method: input.extra.method,
    path: input.extra.path,
    staticQuery: input.extra.staticQuery,
    sourceUrl: input.extra.sourceUrl,
    reviewDate: input.reviewDate,
    minorVersion: input.minorVersion,
    requestEncoding: input.extra.requestEncoding,
    responseEncoding: input.extra.responseEncoding,
    envelopeKey: input.extra.envelopeKey,
    supportsRequestId: input.extra.supportsRequestId,
    requestIdMaxLength: input.extra.requestIdMaxLength,
    allowEmptyEnvelope: false,
    supportsPagination: input.extra.supportsPagination,
    queryEntityName: input.extra.queryEntityName,
    prerequisites: input.extra.prerequisites,
    publicExport: input.extra.operationId,
    streamExport: input.extra.operationId === "executeQuery" ? O.some("executeQueryStream") : O.none(),
    contractTest: `wire:${input.extra.operationId}`
  })

const operationOrder: Order.Order<InventoryOperation> = Order.make((a, b) => {
  const byResource = Order.String(a.resource, b.resource)
  if (byResource !== 0) return byResource
  const byAction = Order.String(a.action, b.action)
  if (byAction !== 0) return byAction
  return Order.String(a.operationId, b.operationId)
})

/**
 * Compiles the pinned Intuit upstream reference bundle and curations into a deterministic OperationInventory.
 *
 * @category converting
 */
export const compileInventory = (input: {
  readonly upstream: UpstreamBundle
  readonly curations: CurationsFile
}): OperationInventory => {
  const reportSet = HashSet.fromIterable(input.upstream.reportResources)
  const compiledFromUpstream = A.flatMap(R.toEntries(input.upstream.entities), ([resource, groups]) => {
    const isReport = HashSet.has(reportSet, resource)
    return A.flatMap(R.toEntries(groups), ([groupKey, list]) =>
      A.flatMap(list, (raw) =>
        isReport
          ? compileReportEntries({ resource, raw, upstream: input.upstream, curations: input.curations })
          : [compileEntityEntry({ resource, groupKey, raw, upstream: input.upstream, curations: input.curations })]
      )
    )
  })
  const extras = A.map(input.curations.extraOperations, (extra) =>
    fromExtraOperation({
      extra: CuratedExtraOperation.make(extra),
      minorVersion: input.upstream.minorVersion,
      reviewDate: input.curations.reviewDate
    })
  )
  const operations = A.sort(A.appendAll(compiledFromUpstream, extras), operationOrder)
  const distinctResources = HashSet.fromIterable(A.map(operations, (op) => op.resource))

  return OperationInventory.make({
    minorVersion: input.upstream.minorVersion,
    reviewDate: input.curations.reviewDate,
    resourceCount: HashSet.size(distinctResources),
    operationCount: operations.length,
    operations
  })
}

const factoryByAction: Readonly<Record<string, string>> = {
  Upload: "uploadOp",
  Download: "downloadOp",
  Pdf: "entityPdfOp",
  Send: "entitySendOp",
  ReadByCurrency: "exchangeRateLookupOp",
  ReadChildren: "taxClassificationChildrenOp",
  ReadByLevel: "taxClassificationLevelOp",
  ReadAll: "queryNoArgOp",
  SparseUpdate: "entitySparseUpdateOp",
  Delete: "entityWriteOp",
  Void: "entityWriteOp"
}

type InventoryOpItem = OperationInventory["operations"][number]

const factoryNameFor = (op: InventoryOpItem): string => {
  const byGroup = InventoryOperationGroup.match(op.group, {
    Report: () => O.some("reportOp"),
    Batch: () => O.some("batchOp"),
    ChangeDataCapture: () => O.some("cdcOp"),
    System: () => O.some("entitlementsOp"),
    Query: () => O.some(InventoryHttpMethod.is.POST(op.method) ? "genericQueryPostOp" : "genericQueryGetOp"),
    Entity: () => O.none<string>(),
    Attachment: () => O.none<string>()
  })
  if (O.isSome(byGroup)) return byGroup.value
  const exact = R.get(factoryByAction, op.action)
  if (O.isSome(exact)) return exact.value
  if (Str.startsWith("Create")(op.action) || Str.startsWith("Update")(op.action)) return "entityWriteOp"
  if (Str.startsWith("Query")(op.action)) return "entityQueryOp"
  return Str.includes("{entityId}")(op.path) ? "entityReadOp" : "readNoIdOp"
}

const serializeStaticQuery = (query: Readonly<Record<string, string>>): string => {
  const entries = R.toEntries(query)
  if (A.isReadonlyArrayEmpty(entries)) return "{}"
  const pairs = A.map(entries, ([k, v]) => `${quote(k)}: ${quote(v)}`)
  return `{ ${A.join(pairs, ", ")} }`
}

/**
 * Renders the QuickBooksOperations.schema.ts module deterministically from the inventory.
 *
 * @category formatting
 */
export const renderOperationsSchemaTs = (inventory: OperationInventory): string => {
  const specEntries = A.map(inventory.operations, (op) =>
    A.join(
      [
        `  ${op.operationId}: {`,
        `    operationId: ${quote(op.operationId)},`,
        `    resource: ${quote(op.resource)},`,
        `    action: ${quote(op.action)},`,
        `    method: ${quote(op.method)},`,
        `    path: ${quote(op.path)},`,
        `    staticQuery: ${serializeStaticQuery(op.staticQuery)},`,
        `    requestEncoding: ${quote(op.requestEncoding)},`,
        `    responseEncoding: ${quote(op.responseEncoding)},`,
        `    envelopeKey: ${quote(op.envelopeKey)},`,
        `    supportsRequestId: ${op.supportsRequestId ? "true" : "false"},`,
        `    requestIdMaxLength: ${op.requestIdMaxLength},`,
        `    allowEmptyEnvelope: ${op.allowEmptyEnvelope ? "true" : "false"}`,
        `  }`
      ],
      "\n"
    )
  )

  const idLines = A.map(inventory.operations, (op) => `  ${quote(op.operationId)}`)

  return A.join(
    [
      "/**",
      " * Generated QuickBooks Online Accounting API v3 operation wire specifications and input contracts.",
      " *",
      " * @packageDocumentation",
      " */",
      "",
      'import type { QuickBooksAttachableUploadPart, QuickBooksBatchItemRequest, QuickBooksJsonRecord, QuickBooksRequestOptions } from "./QuickBooksModel.schema.ts"',
      'import type { QuickBooksQueryPagination } from "./QuickBooksPagination.rules.ts"',
      'import type { OperationWireSpec } from "./QuickBooksProtocol.service.ts"',
      "",
      "/**",
      " * Input for single-entity read, PDF and download operations identified by entityId.",
      " *",
      " * @category models",
      " */",
      "export interface EntityIdInput {",
      "  /** Target QuickBooks Online entity identifier. */",
      "  readonly entityId: string",
      "  /** Optional per-call request options. */",
      "  readonly options?: QuickBooksRequestOptions",
      "}",
      "",
      "/**",
      " * Input for singleton read operations such as CompanyInfo, Preferences, Entitlements and TaxClassification ReadAll.",
      " *",
      " * @category models",
      " */",
      "export interface SingletonReadInput {",
      "  /** Optional per-call request options. */",
      "  readonly options?: QuickBooksRequestOptions",
      "}",
      "",
      "/**",
      " * Input for JSON write operations (create, full update, sparse update, delete, void and tax service).",
      " *",
      " * @category models",
      " */",
      "export interface EntityWriteInput {",
      "  /** JSON payload sent to QuickBooks Online. */",
      "  readonly body: QuickBooksJsonRecord",
      "  /** Optional per-call request options including requestId for idempotent retries. */",
      "  readonly options?: QuickBooksRequestOptions",
      "}",
      "",
      "/**",
      " * Input for transaction email send operations with optional explicit recipient override.",
      " *",
      " * @category models",
      " */",
      "export interface EntitySendInput {",
      "  /** Target transaction identifier to email. */",
      "  readonly entityId: string",
      "  /** Optional recipient email address overriding the transaction BillEmail or POEmail. */",
      "  readonly sendTo?: string",
      "  /** Optional per-call request options. */",
      "  readonly options?: QuickBooksRequestOptions",
      "}",
      "",
      "/**",
      " * Input for single-page SQL-like entity query operations.",
      " *",
      " * @category models",
      " */",
      "export interface EntityQueryInput {",
      "  /** Complete SELECT statement or optional filter; omitted selects all records for the entity. */",
      "  readonly query?: string",
      "  /** Optional per-call request options. */",
      "  readonly options?: QuickBooksRequestOptions",
      "}",
      "",
      "/**",
      " * Input for lazy paginated entity query streams.",
      " *",
      " * @category models",
      " */",
      "export interface EntityStreamQueryInput {",
      "  /** Base SELECT statement without STARTPOSITION or MAXRESULTS; omitted selects all records for the entity. */",
      "  readonly query?: string",
      "  /** Pagination page size and starting offset. */",
      "  readonly pagination?: QuickBooksQueryPagination",
      "  /** Optional per-call request options. */",
      "  readonly options?: QuickBooksRequestOptions",
      "}",
      "",
      "/**",
      " * Input for generic GET or POST SQL-like Accounting queries.",
      " *",
      " * @category models",
      " */",
      "export interface GenericQueryInput {",
      "  /** SQL-like SELECT statement executed against QuickBooks Online. */",
      "  readonly query: string",
      "  /** Optional per-call request options. */",
      "  readonly options?: QuickBooksRequestOptions",
      "}",
      "",
      "/**",
      " * Input for generic lazy paginated Accounting query streams.",
      " *",
      " * @category models",
      " */",
      "export interface GenericStreamQueryInput {",
      "  /** Base SQL-like SELECT statement without STARTPOSITION or MAXRESULTS. */",
      "  readonly query: string",
      "  /** Pagination page size and starting offset. */",
      "  readonly pagination?: QuickBooksQueryPagination",
      "  /** Optional per-call request options. */",
      "  readonly options?: QuickBooksRequestOptions",
      "}",
      "",
      "/**",
      " * Input for QuickBooks Online financial report operations.",
      " *",
      " * @category models",
      " */",
      "export interface ReportQueryInput {",
      "  /** Query parameters such as start_date, end_date, date_macro, accounting_method or summarize_column_by. */",
      "  readonly params?: Readonly<Record<string, string>>",
      "  /** Optional per-call request options. */",
      "  readonly options?: QuickBooksRequestOptions",
      "}",
      "",
      "/**",
      " * Input for the QuickBooks Online Batch endpoint.",
      " *",
      " * @category models",
      " */",
      "export interface BatchExecuteInput {",
      "  /** Ordered batch item requests (Intuit recommends at most 30 per batch). */",
      "  readonly items: ReadonlyArray<QuickBooksBatchItemRequest>",
      "  /** Optional per-call request options including requestId (max 36 chars). */",
      "  readonly options?: QuickBooksRequestOptions",
      "}",
      "",
      "/**",
      " * Input for the Change Data Capture endpoint.",
      " *",
      " * @category models",
      " */",
      "export interface CdcQueryInput {",
      "  /** Entity names to inspect for changes (for example Customer, Invoice). */",
      "  readonly entities: ReadonlyArray<string>",
      "  /** ISO-8601 date or timestamp within the last 30 days. */",
      "  readonly changedSince: string",
      "  /** Optional per-call request options. */",
      "  readonly options?: QuickBooksRequestOptions",
      "}",
      "",
      "/**",
      " * Input for multipart attachment uploads.",
      " *",
      " * @category models",
      " */",
      "export interface AttachableUploadInput {",
      "  /** Binary file parts with optional Attachable metadata. */",
      "  readonly parts: ReadonlyArray<QuickBooksAttachableUploadPart>",
      "  /** Optional per-call request options including requestId for idempotent retries. */",
      "  readonly options?: QuickBooksRequestOptions",
      "}",
      "",
      "/**",
      " * Input for looking up an exchange rate by source currency code and optional date.",
      " *",
      " * @category models",
      " */",
      "export interface ExchangeRateLookupInput {",
      "  /** ISO currency code such as EUR or CAD. */",
      "  readonly sourceCurrencyCode: string",
      "  /** Optional YYYY-MM-DD effective date. */",
      "  readonly asOfDate?: string",
      "  /** Optional per-call request options. */",
      "  readonly options?: QuickBooksRequestOptions",
      "}",
      "",
      "/**",
      " * Input for reading child TaxClassification entries under a parent identifier.",
      " *",
      " * @category models",
      " */",
      "export interface TaxClassificationChildrenInput {",
      "  /** Parent TaxClassification identifier. */",
      "  readonly parentId: string",
      "  /** Optional per-call request options. */",
      "  readonly options?: QuickBooksRequestOptions",
      "}",
      "",
      "/**",
      " * Input for reading TaxClassification entries at a hierarchy level.",
      " *",
      " * @category models",
      " */",
      "export interface TaxClassificationLevelInput {",
      "  /** TaxClassification hierarchy level string. */",
      "  readonly level: string",
      "  /** Optional per-call request options. */",
      "  readonly options?: QuickBooksRequestOptions",
      "}",
      "",
      "/**",
      " * Complete map of pinned QuickBooks Online Accounting API v3 operation wire specifications.",
      " *",
      " * @category constants",
      " */",
      "export const QuickBooksOperationSpecs = {",
      A.join(specEntries, ",\n"),
      "} as const satisfies Readonly<Record<string, OperationWireSpec>>",
      "",
      "/**",
      " * Union of all pinned QuickBooks Online Accounting API operation identifiers.",
      " *",
      " * @category models",
      " */",
      "export type QuickBooksOperationId = keyof typeof QuickBooksOperationSpecs",
      "",
      "/**",
      " * Ordered list of all pinned QuickBooks Online operation identifiers.",
      " *",
      " * @category constants",
      " */",
      "export const QuickBooksOperationIds: ReadonlyArray<QuickBooksOperationId> = [",
      A.join(idLines, ",\n"),
      "]",
      ""
    ],
    "\n"
  )
}

/**
 * Renders the QuickBooksOperations.service.ts module deterministically from the inventory.
 *
 * @category formatting
 */
export const renderOperationsServiceTs = (inventory: OperationInventory): string => {
  const opDeclarations = A.flatMap(inventory.operations, (op) => {
    const factory = factoryNameFor(op)
    const call =
      factory === "entityQueryOp"
        ? `entityQueryOp({ spec: QuickBooksOperationSpecs.${op.operationId}, queryEntity: ${quote(op.queryEntityName)} })`
        : `${factory}(QuickBooksOperationSpecs.${op.operationId})`

    const mainDecl = A.join(
      [
        "/**",
        ` * ${op.title} (\`${op.method} ${op.path}\`).`,
        " *",
        " * @category programs",
        " */",
        `export const ${op.publicExport} = ${call}`
      ],
      "\n"
    )

    if (O.isNone(op.streamExport)) return [mainDecl]
    const streamName = op.streamExport.value
    const streamCall =
      op.operationId === "executeQuery"
        ? `genericQueryStreamOp(QuickBooksOperationSpecs.${op.operationId})`
        : `entityQueryStreamOp({ spec: QuickBooksOperationSpecs.${op.operationId}, queryEntity: ${quote(op.queryEntityName)} })`
    const streamDecl = A.join(
      [
        "/**",
        ` * Lazily streams paged query results for ${op.resource} (\`${op.method} ${op.path}\`).`,
        " *",
        " * @category programs",
        " */",
        `export const ${streamName} = ${streamCall}`
      ],
      "\n"
    )
    return [mainDecl, streamDecl]
  })

  return A.join(
    [
      "/**",
      " * Generated Effect operations and lazy paginated query streams covering the pinned QuickBooks Online Accounting API v3 inventory.",
      " *",
      " * @packageDocumentation",
      " */",
      "",
      'import * as A from "effect/Array"',
      'import * as Effect from "effect/Effect"',
      'import * as O from "effect/Option"',
      'import * as Stream from "effect/Stream"',
      "",
      'import type { QuickBooksApiError } from "./QuickBooksError.errors.ts"',
      'import type { QuickBooksAttachableUploadResponse, QuickBooksBatchResponse, QuickBooksCdcResponse, QuickBooksDownloadLink, QuickBooksEntitlementsResponse, QuickBooksEntityEnvelope, QuickBooksJsonRecord, QuickBooksQueryPage, QuickBooksReportResponse, QuickBooksRequestOptions } from "./QuickBooksModel.schema.ts"',
      "import type {",
      "  AttachableUploadInput,",
      "  BatchExecuteInput,",
      "  CdcQueryInput,",
      "  EntityIdInput,",
      "  EntityQueryInput,",
      "  EntitySendInput,",
      "  EntityStreamQueryInput,",
      "  EntityWriteInput,",
      "  ExchangeRateLookupInput,",
      "  GenericQueryInput,",
      "  GenericStreamQueryInput,",
      "  ReportQueryInput,",
      "  SingletonReadInput,",
      "  TaxClassificationChildrenInput,",
      "  TaxClassificationLevelInput",
      '} from "./QuickBooksOperations.schema.ts"',
      'import { QuickBooksOperationSpecs } from "./QuickBooksOperations.schema.ts"',
      'import { QuickBooksQueryPagination, buildPagedQuery, paginateQuery } from "./QuickBooksPagination.rules.ts"',
      'import type { OperationWireSpec } from "./QuickBooksProtocol.service.ts"',
      'import { QuickBooksProtocol } from "./QuickBooksProtocol.service.ts"',
      "",
      "const withOpt = (options: O.Option<QuickBooksRequestOptions>): { readonly options?: QuickBooksRequestOptions } =>",
      "  O.isSome(options) ? { options: options.value } : {}",
      "",
      "const optOf = (input: { readonly options?: QuickBooksRequestOptions } | undefined): O.Option<QuickBooksRequestOptions> =>",
      "  O.fromUndefinedOr(input).pipe(O.flatMap((v) => O.fromUndefinedOr(v.options)))",
      "",
      "const entityReadOp =",
      "  (spec: OperationWireSpec) =>",
      "  (input: EntityIdInput): Effect.Effect<QuickBooksEntityEnvelope, QuickBooksApiError, QuickBooksProtocol> =>",
      "    Effect.flatMap(QuickBooksProtocol, (protocol) =>",
      "      protocol.invokeEntity({",
      "        spec,",
      "        pathParams: { entityId: input.entityId },",
      "        ...withOpt(O.fromUndefinedOr(input.options))",
      "      })",
      "    )",
      "",
      "const readNoIdOp =",
      "  (spec: OperationWireSpec) =>",
      "  (input?: SingletonReadInput): Effect.Effect<QuickBooksEntityEnvelope, QuickBooksApiError, QuickBooksProtocol> =>",
      "    Effect.flatMap(QuickBooksProtocol, (protocol) =>",
      "      protocol.invokeEntity({",
      "        spec,",
      "        ...withOpt(optOf(input))",
      "      })",
      "    )",
      "",
      "const queryNoArgOp =",
      "  (spec: OperationWireSpec) =>",
      "  (input?: SingletonReadInput): Effect.Effect<QuickBooksQueryPage, QuickBooksApiError, QuickBooksProtocol> =>",
      "    Effect.flatMap(QuickBooksProtocol, (protocol) =>",
      "      protocol.invokeQuery({",
      "        spec,",
      "        ...withOpt(optOf(input))",
      "      })",
      "    )",
      "",
      "const entityWriteOp =",
      "  (spec: OperationWireSpec) =>",
      "  (input: EntityWriteInput): Effect.Effect<QuickBooksEntityEnvelope, QuickBooksApiError, QuickBooksProtocol> =>",
      "    Effect.flatMap(QuickBooksProtocol, (protocol) =>",
      "      protocol.invokeEntity({",
      "        spec,",
      "        jsonBody: input.body,",
      "        ...withOpt(O.fromUndefinedOr(input.options))",
      "      })",
      "    )",
      "",
      "const entitySparseUpdateOp =",
      "  (spec: OperationWireSpec) =>",
      "  (input: EntityWriteInput): Effect.Effect<QuickBooksEntityEnvelope, QuickBooksApiError, QuickBooksProtocol> =>",
      "    Effect.flatMap(QuickBooksProtocol, (protocol) =>",
      "      protocol.invokeEntity({",
      "        spec,",
      "        jsonBody: { ...input.body, sparse: true },",
      "        ...withOpt(O.fromUndefinedOr(input.options))",
      "      })",
      "    )",
      "",
      "const entitySendOp =",
      "  (spec: OperationWireSpec) =>",
      "  (input: EntitySendInput): Effect.Effect<QuickBooksEntityEnvelope, QuickBooksApiError, QuickBooksProtocol> =>",
      "    Effect.flatMap(QuickBooksProtocol, (protocol) =>",
      "      protocol.invokeEntity({",
      "        spec,",
      "        pathParams: { entityId: input.entityId },",
      "        queryParams: O.match(O.fromUndefinedOr(input.sendTo), {",
      "          onNone: () => ({}),",
      "          onSome: (sendTo) => ({ sendTo })",
      "        }),",
      "        ...withOpt(O.fromUndefinedOr(input.options))",
      "      })",
      "    )",
      "",
      "const entityPdfOp =",
      "  (spec: OperationWireSpec) =>",
      "  (input: EntityIdInput): Stream.Stream<Uint8Array, QuickBooksApiError, QuickBooksProtocol> =>",
      "    QuickBooksProtocol.pipe(",
      "      Effect.map((protocol) =>",
      "        protocol.invokePdfStream({",
      "          spec,",
      "          pathParams: { entityId: input.entityId },",
      "          ...withOpt(O.fromUndefinedOr(input.options))",
      "        })",
      "      ),",
      "      Stream.unwrap",
      "    )",
      "",
      "const entityQueryOp =",
      "  (cfg: { readonly spec: OperationWireSpec; readonly queryEntity: string }) =>",
      "  (input?: EntityQueryInput): Effect.Effect<QuickBooksQueryPage, QuickBooksApiError, QuickBooksProtocol> => {",
      "    const customQuery = O.fromUndefinedOr(input).pipe(O.flatMap((v) => O.fromUndefinedOr(v.query)))",
      "    const query = O.isSome(customQuery) ? customQuery.value : `SELECT * FROM ${cfg.queryEntity}`",
      "    return Effect.flatMap(QuickBooksProtocol, (protocol) =>",
      "      protocol.invokeQuery({",
      "        spec: cfg.spec,",
      "        queryParams: { query },",
      "        ...withOpt(optOf(input))",
      "      })",
      "    )",
      "  }",
      "",
      "const entityQueryStreamOp =",
      "  (cfg: { readonly spec: OperationWireSpec; readonly queryEntity: string }) =>",
      "  (input?: EntityStreamQueryInput): Stream.Stream<QuickBooksJsonRecord, QuickBooksApiError, QuickBooksProtocol> => {",
      "    const opts = O.fromUndefinedOr(input)",
      "    const customQuery = opts.pipe(O.flatMap((v) => O.fromUndefinedOr(v.query)))",
      "    const baseQuery = O.isSome(customQuery) ? customQuery.value : `SELECT * FROM ${cfg.queryEntity}`",
      "    const customPagination = opts.pipe(O.flatMap((v) => O.fromUndefinedOr(v.pagination)))",
      "    const pagination = O.isSome(customPagination) ? customPagination.value : QuickBooksQueryPagination.default",
      "    const reqOpts = optOf(input)",
      "    return paginateQuery({",
      "      pagination,",
      "      fetchPage: ({ startPosition, maxResults }) =>",
      "        Effect.flatMap(QuickBooksProtocol, (protocol) =>",
      "          protocol.invokeQuery({",
      "            spec: cfg.spec,",
      "            queryParams: { query: buildPagedQuery({ baseQuery, startPosition, maxResults }) },",
      "            ...withOpt(reqOpts)",
      "          })",
      "        )",
      "    })",
      "  }",
      "",
      "const genericQueryGetOp =",
      "  (spec: OperationWireSpec) =>",
      "  (input: GenericQueryInput): Effect.Effect<QuickBooksQueryPage, QuickBooksApiError, QuickBooksProtocol> =>",
      "    Effect.flatMap(QuickBooksProtocol, (protocol) =>",
      "      protocol.invokeQuery({",
      "        spec,",
      "        queryParams: { query: input.query },",
      "        ...withOpt(O.fromUndefinedOr(input.options))",
      "      })",
      "    )",
      "",
      "const genericQueryStreamOp =",
      "  (spec: OperationWireSpec) =>",
      "  (input: GenericStreamQueryInput): Stream.Stream<QuickBooksJsonRecord, QuickBooksApiError, QuickBooksProtocol> => {",
      "    const customPagination = O.fromUndefinedOr(input.pagination)",
      "    const pagination = O.isSome(customPagination) ? customPagination.value : QuickBooksQueryPagination.default",
      "    const reqOpts = O.fromUndefinedOr(input.options)",
      "    return paginateQuery({",
      "      pagination,",
      "      fetchPage: ({ startPosition, maxResults }) =>",
      "        Effect.flatMap(QuickBooksProtocol, (protocol) =>",
      "          protocol.invokeQuery({",
      "            spec,",
      "            queryParams: { query: buildPagedQuery({ baseQuery: input.query, startPosition, maxResults }) },",
      "            ...withOpt(reqOpts)",
      "          })",
      "        )",
      "    })",
      "  }",
      "",
      "const genericQueryPostOp =",
      "  (spec: OperationWireSpec) =>",
      "  (input: GenericQueryInput): Effect.Effect<QuickBooksQueryPage, QuickBooksApiError, QuickBooksProtocol> =>",
      "    Effect.flatMap(QuickBooksProtocol, (protocol) =>",
      "      protocol.invokeQuery({",
      "        spec,",
      "        textBody: input.query,",
      "        ...withOpt(O.fromUndefinedOr(input.options))",
      "      })",
      "    )",
      "",
      "const reportOp =",
      "  (spec: OperationWireSpec) =>",
      "  (input?: ReportQueryInput): Effect.Effect<QuickBooksReportResponse, QuickBooksApiError, QuickBooksProtocol> => {",
      "    const customParams = O.fromUndefinedOr(input).pipe(O.flatMap((v) => O.fromUndefinedOr(v.params)))",
      "    const params = O.isSome(customParams) ? customParams.value : {}",
      "    return Effect.flatMap(QuickBooksProtocol, (protocol) =>",
      "      protocol.invokeReport({",
      "        spec,",
      "        queryParams: params,",
      "        ...withOpt(optOf(input))",
      "      })",
      "    )",
      "  }",
      "",
      "const batchOp =",
      "  (spec: OperationWireSpec) =>",
      "  (input: BatchExecuteInput): Effect.Effect<QuickBooksBatchResponse, QuickBooksApiError, QuickBooksProtocol> =>",
      "    Effect.flatMap(QuickBooksProtocol, (protocol) =>",
      "      protocol.invokeBatch({",
      "        spec,",
      "        jsonBody: {",
      "          BatchItemRequest: A.map(input.items, (item) => ({ ...item.payload, bId: item.bId }))",
      "        },",
      "        batchItems: input.items,",
      "        ...withOpt(O.fromUndefinedOr(input.options))",
      "      })",
      "    )",
      "",
      "const cdcOp =",
      "  (spec: OperationWireSpec) =>",
      "  (input: CdcQueryInput): Effect.Effect<QuickBooksCdcResponse, QuickBooksApiError, QuickBooksProtocol> =>",
      "    Effect.flatMap(QuickBooksProtocol, (protocol) =>",
      "      protocol.invokeCdc({",
      "        spec,",
      "        queryParams: {",
      '          entities: A.join(input.entities, ","),',
      "          changedSince: input.changedSince",
      "        },",
      "        ...withOpt(O.fromUndefinedOr(input.options))",
      "      })",
      "    )",
      "",
      "const uploadOp =",
      "  (spec: OperationWireSpec) =>",
      "  (input: AttachableUploadInput): Effect.Effect<QuickBooksAttachableUploadResponse, QuickBooksApiError, QuickBooksProtocol> =>",
      "    Effect.flatMap(QuickBooksProtocol, (protocol) =>",
      "      protocol.invokeUpload({",
      "        spec,",
      "        uploadParts: input.parts,",
      "        ...withOpt(O.fromUndefinedOr(input.options))",
      "      })",
      "    )",
      "",
      "const downloadOp =",
      "  (spec: OperationWireSpec) =>",
      "  (input: EntityIdInput): Effect.Effect<QuickBooksDownloadLink, QuickBooksApiError, QuickBooksProtocol> =>",
      "    Effect.flatMap(QuickBooksProtocol, (protocol) =>",
      "      protocol.invokeDownloadLink({",
      "        spec,",
      "        pathParams: { entityId: input.entityId },",
      "        ...withOpt(O.fromUndefinedOr(input.options))",
      "      })",
      "    )",
      "",
      "const entitlementsOp =",
      "  (spec: OperationWireSpec) =>",
      "  (input?: SingletonReadInput): Effect.Effect<QuickBooksEntitlementsResponse, QuickBooksApiError, QuickBooksProtocol> =>",
      "    Effect.flatMap(QuickBooksProtocol, (protocol) =>",
      "      protocol.invokeEntitlements({",
      "        spec,",
      "        ...withOpt(optOf(input))",
      "      })",
      "    )",
      "",
      "const exchangeRateLookupOp =",
      "  (spec: OperationWireSpec) =>",
      "  (input: ExchangeRateLookupInput): Effect.Effect<QuickBooksEntityEnvelope, QuickBooksApiError, QuickBooksProtocol> =>",
      "    Effect.flatMap(QuickBooksProtocol, (protocol) =>",
      "      protocol.invokeEntity({",
      "        spec,",
      "        queryParams: {",
      "          sourcecurrencycode: input.sourceCurrencyCode,",
      "          ...O.match(O.fromUndefinedOr(input.asOfDate), {",
      "            onNone: () => ({}),",
      "            onSome: (asofdate) => ({ asofdate })",
      "          })",
      "        },",
      "        ...withOpt(O.fromUndefinedOr(input.options))",
      "      })",
      "    )",
      "",
      "const taxClassificationChildrenOp =",
      "  (spec: OperationWireSpec) =>",
      "  (input: TaxClassificationChildrenInput): Effect.Effect<QuickBooksQueryPage, QuickBooksApiError, QuickBooksProtocol> =>",
      "    Effect.flatMap(QuickBooksProtocol, (protocol) =>",
      "      protocol.invokeQuery({",
      "        spec,",
      "        pathParams: { parentId: input.parentId },",
      "        ...withOpt(O.fromUndefinedOr(input.options))",
      "      })",
      "    )",
      "",
      "const taxClassificationLevelOp =",
      "  (spec: OperationWireSpec) =>",
      "  (input: TaxClassificationLevelInput): Effect.Effect<QuickBooksQueryPage, QuickBooksApiError, QuickBooksProtocol> =>",
      "    Effect.flatMap(QuickBooksProtocol, (protocol) =>",
      "      protocol.invokeQuery({",
      "        spec,",
      "        queryParams: { level: input.level },",
      "        ...withOpt(O.fromUndefinedOr(input.options))",
      "      })",
      "    )",
      "",
      A.join(opDeclarations, "\n\n"),
      ""
    ],
    "\n"
  )
}

const manifestInvocationFor = (op: InventoryOpItem): string => {
  if (op.responseEncoding === "PdfStream") {
    return `Stream.runCollect(Operations.${op.publicExport}({ entityId: "42" }))`
  }
  if (op.group === "Report") {
    return `Operations.${op.publicExport}({ params: { start_date: "2026-01-01", end_date: "2026-12-09" } })`
  }
  if (op.group === "Batch") {
    return `Operations.${op.publicExport}({ items: [QuickBooksBatchItemRequest.make({ bId: "b1", payload: { operation: "create", Customer: { DisplayName: "A" } } }), QuickBooksBatchItemRequest.make({ bId: "b2", payload: { operation: "create", Customer: { DisplayName: "B" } } })], options: QuickBooksRequestOptions.make({ requestId: O.some("req-batch-1") }) })`
  }
  if (op.group === "ChangeDataCapture") {
    return `Operations.${op.publicExport}({ entities: ["Customer", "Invoice"], changedSince: "2026-12-01" })`
  }
  if (op.group === "System") {
    return `Operations.${op.publicExport}()`
  }
  if (op.group === "Query") {
    return `Operations.${op.publicExport}({ query: "SELECT * FROM Customer" })`
  }
  if (op.action === "Upload") {
    return `Operations.${op.publicExport}({ parts: [QuickBooksAttachableUploadPart.make({ fileName: "receipt.pdf", contentType: "application/pdf", bytes: new TextEncoder().encode("PDFDATA"), metadata: O.some({ FileName: "receipt.pdf", ContentType: "application/pdf" }) })] })`
  }
  if (op.action === "Download") {
    return `Operations.${op.publicExport}({ entityId: "42" })`
  }
  if (op.action === "Send") {
    return `Operations.${op.publicExport}({ entityId: "42", sendTo: "ap@example.com" })`
  }
  if (op.action === "ReadByCurrency") {
    return `Operations.${op.publicExport}({ sourceCurrencyCode: "EUR", asOfDate: "2026-12-09" })`
  }
  if (op.action === "ReadChildren") {
    return `Operations.${op.publicExport}({ parentId: "100" })`
  }
  if (op.action === "ReadByLevel") {
    return `Operations.${op.publicExport}({ level: "2" })`
  }
  if (op.action === "ReadAll") {
    return `Operations.${op.publicExport}()`
  }
  if (op.requestEncoding === "Json") {
    const optSuffix = op.supportsRequestId
      ? `, options: QuickBooksRequestOptions.make({ requestId: O.some(${quote(`req-${op.operationId}`)}) })`
      : ""
    return `Operations.${op.publicExport}({ body: { Id: "42", SyncToken: "0", Name: "Synthetic" }${optSuffix} })`
  }
  if (Str.startsWith("Query")(op.action)) {
    return `Operations.${op.publicExport}({ query: ${quote(`SELECT * FROM ${op.envelopeKey}`)} })`
  }
  if (Str.includes("{entityId}")(op.path)) {
    return `Operations.${op.publicExport}({ entityId: "42" })`
  }
  return `Operations.${op.publicExport}()`
}

/**
 * Renders the wire contract test manifest listing every inventoried operation's test case and wire expectations.
 *
 * @category formatting
 */
export const renderContractManifestTs = (inventory: OperationInventory): string => {
  const rows = A.map(inventory.operations, (op) => {
    const streamLine = O.match(op.streamExport, {
      onNone: () => "null",
      onSome: (name) => quote(name)
    })
    return `  { operationId: ${quote(op.operationId)}, resource: ${quote(op.resource)}, action: ${quote(op.action)}, group: ${quote(op.group)}, method: ${quote(op.method)}, path: ${quote(op.path)}, staticQuery: ${serializeStaticQuery(op.staticQuery)}, requestEncoding: ${quote(op.requestEncoding)}, responseEncoding: ${quote(op.responseEncoding)}, envelopeKey: ${quote(op.envelopeKey)}, publicExport: ${quote(op.publicExport)}, streamExport: ${streamLine}, contractTest: ${quote(op.contractTest)}, supportsRequestId: ${op.supportsRequestId ? "true" : "false"}, requestIdMaxLength: ${op.requestIdMaxLength}, allowEmptyEnvelope: ${op.allowEmptyEnvelope ? "true" : "false"}, invoke: ${manifestInvocationFor(op)} }`
  })
  return A.join(
    [
      "/**",
      " * Generated wire contract test manifest reconciling every inventoried QuickBooks Online operation to its test case.",
      " *",
      " * @packageDocumentation",
      " */",
      "",
      'import type * as Effect from "effect/Effect"',
      'import * as O from "effect/Option"',
      'import * as Stream from "effect/Stream"',
      "",
      'import type { QuickBooksApiError } from "@beep/quickbooks-online/Errors"',
      "import {",
      "  QuickBooksAttachableUploadPart,",
      "  QuickBooksBatchItemRequest,",
      "  QuickBooksRequestOptions",
      '} from "@beep/quickbooks-online/Model"',
      'import * as Operations from "@beep/quickbooks-online/Operations"',
      'import type { QuickBooksProtocol } from "@beep/quickbooks-online/Protocol"',
      "",
      "/** One contract test manifest entry for an inventoried QuickBooks Online operation. */",
      "export interface ContractManifestEntry {",
      "  readonly operationId: string",
      "  readonly resource: string",
      "  readonly action: string",
      "  readonly group: string",
      '  readonly method: "GET" | "POST"',
      "  readonly path: string",
      "  readonly staticQuery: Readonly<Record<string, string>>",
      "  readonly requestEncoding: string",
      "  readonly responseEncoding: string",
      "  readonly envelopeKey: string",
      "  readonly publicExport: string",
      "  readonly streamExport: string | null",
      "  readonly contractTest: string",
      "  readonly supportsRequestId: boolean",
      "  readonly requestIdMaxLength: number",
      "  readonly allowEmptyEnvelope: boolean",
      "  readonly invoke: Effect.Effect<unknown, QuickBooksApiError, QuickBooksProtocol>",
      "}",
      "",
      "/** All inventoried QuickBooks Online operations verified by the wire contract test suite. */",
      "export const quickBooksContractManifest: ReadonlyArray<ContractManifestEntry> = [",
      A.join(rows, ",\n"),
      "]",
      ""
    ],
    "\n"
  )
}

const checkOperationPresence = (input: {
  readonly op: InventoryOpItem
  readonly exportSet: HashSet.HashSet<string>
  readonly testSet: HashSet.HashSet<string>
}): ReadonlyArray<QuickBooksCheckFinding> => {
  const out: Array<QuickBooksCheckFinding> = []
  if (!HashSet.has(input.exportSet, input.op.publicExport)) {
    out.push(
      QuickBooksCheckFinding.make({
        code: "MissingPublicExport",
        message: `Inventory operation ${input.op.operationId} is missing public export ${input.op.publicExport}`
      })
    )
  }
  if (O.isSome(input.op.streamExport) && !HashSet.has(input.exportSet, input.op.streamExport.value)) {
    out.push(
      QuickBooksCheckFinding.make({
        code: "MissingStreamExport",
        message: `Inventory operation ${input.op.operationId} is missing stream export ${input.op.streamExport.value}`
      })
    )
  }
  if (!HashSet.has(input.testSet, input.op.contractTest)) {
    out.push(
      QuickBooksCheckFinding.make({
        code: "MissingContractTest",
        message: `Inventory operation ${input.op.operationId} is missing wire contract test ${input.op.contractTest}`
      })
    )
  }
  return out
}

const findDuplicateInventoryFindings = (
  operations: ReadonlyArray<InventoryOpItem>
): ReadonlyArray<QuickBooksCheckFinding> => {
  const findings: Array<QuickBooksCheckFinding> = []
  let seenIds = HashSet.empty<string>()
  let seenComposite = HashSet.empty<string>()
  for (const op of operations) {
    if (HashSet.has(seenIds, op.operationId)) {
      findings.push(
        QuickBooksCheckFinding.make({
          code: "DuplicateOperationId",
          message: `Duplicate operationId in inventory: ${op.operationId}`
        })
      )
    }
    seenIds = HashSet.add(seenIds, op.operationId)
    const composite = `${op.resource}::${op.action}::${op.method}::${op.path}`
    if (HashSet.has(seenComposite, composite)) {
      findings.push(
        QuickBooksCheckFinding.make({
          code: "DuplicateCompositeKey",
          message: `Duplicate (resource, action, method, path) key in inventory: ${composite}`
        })
      )
    }
    seenComposite = HashSet.add(seenComposite, composite)
  }
  return findings
}

/**
 * Reconciles every inventory row against exported operation symbols and contract test IDs, reporting missing or duplicate operations.
 *
 * @category predicates
 */
export const reconcileCoverage = (input: {
  readonly inventory: OperationInventory
  readonly exportedNames: ReadonlyArray<string>
  readonly contractTestIds: ReadonlyArray<string>
}): ReadonlyArray<QuickBooksCheckFinding> => {
  const exportSet = HashSet.fromIterable(input.exportedNames)
  const testSet = HashSet.fromIterable(input.contractTestIds)
  const expectedExports = HashSet.fromIterable(
    A.flatMap(input.inventory.operations, (op) =>
      O.match(op.streamExport, {
        onNone: () => [op.publicExport],
        onSome: (streamName) => [op.publicExport, streamName]
      })
    )
  )
  const duplicates = findDuplicateInventoryFindings(input.inventory.operations)
  const missing = A.flatMap(input.inventory.operations, (op) => checkOperationPresence({ op, exportSet, testSet }))
  const uninventoried = A.getSomes(
    A.map(input.exportedNames, (name) =>
      HashSet.has(expectedExports, name)
        ? O.none()
        : O.some(
            QuickBooksCheckFinding.make({
              code: "UninventoriedExport",
              message: `Public operation export ${name} is not listed in the inventory`
            })
          )
    )
  )
  return A.flatten([duplicates, missing, uninventoried])
}

/**
 * Compares two inventories and returns visible diff findings for added, removed or modified operations.
 *
 * @category predicates
 */
export const diffInventories = (input: {
  readonly expected: OperationInventory
  readonly actual: OperationInventory
}): ReadonlyArray<QuickBooksCheckFinding> => {
  const expectedMap = R.fromEntries(A.map(input.expected.operations, (op) => [op.operationId, op] as const))
  const actualMap = R.fromEntries(A.map(input.actual.operations, (op) => [op.operationId, op] as const))

  const addedOrChanged = A.getSomes(
    A.map(input.expected.operations, (op) => {
      const found = R.get(actualMap, op.operationId)
      if (O.isNone(found)) {
        return O.some(
          QuickBooksCheckFinding.make({
            code: "OperationAddedUpstream",
            message: `New upstream operation not yet generated: ${op.operationId} (${op.method} ${op.path})`
          })
        )
      }
      return !operationEquals(op, found.value)
        ? O.some(
            QuickBooksCheckFinding.make({
              code: "OperationChanged",
              message: `Inventory operation changed from pinned upstream inputs: ${op.operationId}`
            })
          )
        : O.none()
    })
  )

  const removed = A.getSomes(
    A.map(input.actual.operations, (op) =>
      O.isNone(R.get(expectedMap, op.operationId))
        ? O.some(
            QuickBooksCheckFinding.make({
              code: "OperationRemovedUpstream",
              message: `Stale operation in inventory no longer present in upstream inputs: ${op.operationId}`
            })
          )
        : O.none()
    )
  )

  return A.appendAll(addedOrChanged, removed)
}

const parseRawEntityOperations = (rawQbo: Readonly<Record<string, unknown>>): UpstreamBundle["entities"] =>
  R.fromEntries(
    A.getSomes(
      A.map(R.toEntries(rawQbo), ([resource, def]) => {
        if (!P.isObject(def)) return O.none()
        const ops = R.get(def, "operations").pipe(O.filter(P.isObject))
        if (O.isNone(ops)) return O.none()
        const parsedGroups = R.fromEntries(
          A.getSomes(
            A.map(R.toEntries(ops.value), ([groupKey, list]) => {
              if (!A.isArray(list)) return O.none()
              const entries = A.getSomes(
                A.map(list, (item) => {
                  if (!P.isObject(item)) return O.none()
                  const definition = R.get(item, "definition").pipe(O.filter(P.isObject))
                  return O.some<RawUpstreamOperation>({
                    name: R.get(item, "name").pipe(
                      O.filter(P.isString),
                      O.getOrElse(() => "")
                    ),
                    operation: definition.pipe(
                      O.flatMap((d) => R.get(d, "Operation")),
                      O.filter(P.isString),
                      O.getOrElse(() => "")
                    ),
                    contentType: definition.pipe(
                      O.flatMap((d) => R.get(d, "Content type")),
                      O.filter(P.isString),
                      O.getOrElse(() => "")
                    )
                  })
                })
              )
              return O.some([groupKey, entries] as const)
            })
          )
        )
        return O.some([resource, parsedGroups] as const)
      })
    )
  )

const childAttributesOf = (input: {
  readonly parent: Readonly<Record<string, unknown>>
  readonly key: string
}): O.Option<Readonly<Record<string, unknown>>> =>
  R.get(input.parent, input.key).pipe(
    O.filter(P.isObject),
    O.flatMap((node) => R.get(node, "childAttributes")),
    O.filter(P.isObject)
  )

const parseTocMetadata = (
  tocJson: Readonly<Record<string, unknown>>
): O.Option<{
  readonly reportResources: ReadonlyArray<string>
  readonly resourceSlugs: Readonly<Record<string, string>>
}> =>
  childAttributesOf({ parent: tocJson, key: "qbo" }).pipe(
    O.flatMap((parent) => childAttributesOf({ parent, key: "accounting" })),
    O.map((accounting) => {
      const allChildren = childAttributesOf({ parent: accounting, key: "all-entities" })
      const reportChildren = childAttributesOf({ parent: accounting, key: "report-entities" })
      return {
        resourceSlugs: O.match(allChildren, {
          onNone: () => ({}),
          onSome: (children) =>
            R.fromEntries(
              A.getSomes(
                A.map(R.toEntries(children), ([slug, name]) =>
                  P.isString(name) ? O.some([name, slug] as const) : O.none()
                )
              )
            )
        }),
        reportResources: O.match(reportChildren, {
          onNone: () => [],
          onSome: (children) => A.filter(R.values(children), P.isString)
        })
      }
    })
  )

/**
 * Extracts raw upstream bundle fields from parsed Intuit JSON documents.
 *
 * @category converting
 */
export const parseUpstreamBundle = (input: {
  readonly minorVersionsJson: unknown
  readonly tocJson: unknown
  readonly entitiesJson: unknown
}): O.Option<UpstreamBundle> => {
  if (!P.isObject(input.minorVersionsJson) || !P.isObject(input.tocJson) || !P.isObject(input.entitiesJson)) {
    return O.none()
  }
  const minorVersion = R.get(input.minorVersionsJson, "defaultMinorVersion").pipe(
    O.filter(P.isString),
    O.map((v) => Number.parseInt(v, 10)),
    O.filter((n) => !Number.isNaN(n)),
    O.getOrElse(() => 75)
  )
  const toc = parseTocMetadata(input.tocJson)
  const rawQbo = R.get(input.entitiesJson, "entities").pipe(
    O.filter(P.isObject),
    O.flatMap((e) => R.get(e, "qbo")),
    O.filter(P.isObject)
  )
  if (O.isNone(toc) || O.isNone(rawQbo)) return O.none()
  return O.some({
    minorVersion,
    reportResources: toc.value.reportResources,
    resourceSlugs: toc.value.resourceSlugs,
    entities: parseRawEntityOperations(rawQbo.value)
  })
}
