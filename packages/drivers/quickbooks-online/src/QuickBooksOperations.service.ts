/**
 * Generated Effect operations and lazy paginated query streams covering the pinned QuickBooks Online Accounting API v3 inventory.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Stream from "effect/Stream"

import type { QuickBooksApiError } from "./QuickBooksError.errors.ts"
import type {
  QuickBooksAttachableUploadResponse,
  QuickBooksBatchResponse,
  QuickBooksCdcResponse,
  QuickBooksDownloadLink,
  QuickBooksEntitlementsResponse,
  QuickBooksEntityEnvelope,
  QuickBooksJsonRecord,
  QuickBooksQueryPage,
  QuickBooksReportResponse,
  QuickBooksRequestOptions
} from "./QuickBooksModel.schema.ts"
import type {
  AttachableUploadInput,
  BatchExecuteInput,
  CdcQueryInput,
  EntityIdInput,
  EntityQueryInput,
  EntitySendInput,
  EntityStreamQueryInput,
  EntityWriteInput,
  ExchangeRateLookupInput,
  GenericQueryInput,
  GenericStreamQueryInput,
  ReportQueryInput,
  SingletonReadInput,
  TaxClassificationChildrenInput,
  TaxClassificationLevelInput
} from "./QuickBooksOperations.schema.ts"
import { QuickBooksOperationSpecs } from "./QuickBooksOperations.schema.ts"
import { QuickBooksQueryPagination, buildPagedQuery, paginateQuery } from "./QuickBooksPagination.rules.ts"
import type { OperationWireSpec } from "./QuickBooksProtocol.service.ts"
import { QuickBooksProtocol } from "./QuickBooksProtocol.service.ts"

const withOpt = (options: O.Option<QuickBooksRequestOptions>): { readonly options?: QuickBooksRequestOptions } =>
  O.isSome(options) ? { options: options.value } : {}

const optOf = (
  input: { readonly options?: QuickBooksRequestOptions } | undefined
): O.Option<QuickBooksRequestOptions> => O.fromUndefinedOr(input).pipe(O.flatMap((v) => O.fromUndefinedOr(v.options)))

const entityReadOp =
  (spec: OperationWireSpec) =>
  (input: EntityIdInput): Effect.Effect<QuickBooksEntityEnvelope, QuickBooksApiError, QuickBooksProtocol> =>
    Effect.flatMap(QuickBooksProtocol, (protocol) =>
      protocol.invokeEntity({
        spec,
        pathParams: { entityId: input.entityId },
        ...withOpt(O.fromUndefinedOr(input.options))
      })
    )

const readNoIdOp =
  (spec: OperationWireSpec) =>
  (input?: SingletonReadInput): Effect.Effect<QuickBooksEntityEnvelope, QuickBooksApiError, QuickBooksProtocol> =>
    Effect.flatMap(QuickBooksProtocol, (protocol) =>
      protocol.invokeEntity({
        spec,
        ...withOpt(optOf(input))
      })
    )

const queryNoArgOp =
  (spec: OperationWireSpec) =>
  (input?: SingletonReadInput): Effect.Effect<QuickBooksQueryPage, QuickBooksApiError, QuickBooksProtocol> =>
    Effect.flatMap(QuickBooksProtocol, (protocol) =>
      protocol.invokeQuery({
        spec,
        ...withOpt(optOf(input))
      })
    )

const entityWriteOp =
  (spec: OperationWireSpec) =>
  (input: EntityWriteInput): Effect.Effect<QuickBooksEntityEnvelope, QuickBooksApiError, QuickBooksProtocol> =>
    Effect.flatMap(QuickBooksProtocol, (protocol) =>
      protocol.invokeEntity({
        spec,
        jsonBody: input.body,
        ...withOpt(O.fromUndefinedOr(input.options))
      })
    )

const entitySparseUpdateOp =
  (spec: OperationWireSpec) =>
  (input: EntityWriteInput): Effect.Effect<QuickBooksEntityEnvelope, QuickBooksApiError, QuickBooksProtocol> =>
    Effect.flatMap(QuickBooksProtocol, (protocol) =>
      protocol.invokeEntity({
        spec,
        jsonBody: { ...input.body, sparse: true },
        ...withOpt(O.fromUndefinedOr(input.options))
      })
    )

const entitySendOp =
  (spec: OperationWireSpec) =>
  (input: EntitySendInput): Effect.Effect<QuickBooksEntityEnvelope, QuickBooksApiError, QuickBooksProtocol> =>
    Effect.flatMap(QuickBooksProtocol, (protocol) =>
      protocol.invokeEntity({
        spec,
        pathParams: { entityId: input.entityId },
        queryParams: O.match(O.fromUndefinedOr(input.sendTo), {
          onNone: () => ({}),
          onSome: (sendTo) => ({ sendTo })
        }),
        ...withOpt(O.fromUndefinedOr(input.options))
      })
    )

const entityPdfOp =
  (spec: OperationWireSpec) =>
  (input: EntityIdInput): Stream.Stream<Uint8Array, QuickBooksApiError, QuickBooksProtocol> =>
    QuickBooksProtocol.pipe(
      Effect.map((protocol) =>
        protocol.invokePdfStream({
          spec,
          pathParams: { entityId: input.entityId },
          ...withOpt(O.fromUndefinedOr(input.options))
        })
      ),
      Stream.unwrap
    )

const entityQueryOp =
  (cfg: { readonly spec: OperationWireSpec; readonly queryEntity: string }) =>
  (input?: EntityQueryInput): Effect.Effect<QuickBooksQueryPage, QuickBooksApiError, QuickBooksProtocol> => {
    const customQuery = O.fromUndefinedOr(input).pipe(O.flatMap((v) => O.fromUndefinedOr(v.query)))
    const query = O.isSome(customQuery) ? customQuery.value : `SELECT * FROM ${cfg.queryEntity}`
    return Effect.flatMap(QuickBooksProtocol, (protocol) =>
      protocol.invokeQuery({
        spec: cfg.spec,
        queryParams: { query },
        ...withOpt(optOf(input))
      })
    )
  }

const entityQueryStreamOp =
  (cfg: { readonly spec: OperationWireSpec; readonly queryEntity: string }) =>
  (input?: EntityStreamQueryInput): Stream.Stream<QuickBooksJsonRecord, QuickBooksApiError, QuickBooksProtocol> => {
    const opts = O.fromUndefinedOr(input)
    const customQuery = opts.pipe(O.flatMap((v) => O.fromUndefinedOr(v.query)))
    const baseQuery = O.isSome(customQuery) ? customQuery.value : `SELECT * FROM ${cfg.queryEntity}`
    const customPagination = opts.pipe(O.flatMap((v) => O.fromUndefinedOr(v.pagination)))
    const pagination = O.isSome(customPagination) ? customPagination.value : QuickBooksQueryPagination.default
    const reqOpts = optOf(input)
    return paginateQuery({
      pagination,
      fetchPage: ({ startPosition, maxResults }) =>
        Effect.flatMap(QuickBooksProtocol, (protocol) =>
          protocol.invokeQuery({
            spec: cfg.spec,
            queryParams: { query: buildPagedQuery({ baseQuery, startPosition, maxResults }) },
            ...withOpt(reqOpts)
          })
        )
    })
  }

const genericQueryGetOp =
  (spec: OperationWireSpec) =>
  (input: GenericQueryInput): Effect.Effect<QuickBooksQueryPage, QuickBooksApiError, QuickBooksProtocol> =>
    Effect.flatMap(QuickBooksProtocol, (protocol) =>
      protocol.invokeQuery({
        spec,
        queryParams: { query: input.query },
        ...withOpt(O.fromUndefinedOr(input.options))
      })
    )

const genericQueryStreamOp =
  (spec: OperationWireSpec) =>
  (input: GenericStreamQueryInput): Stream.Stream<QuickBooksJsonRecord, QuickBooksApiError, QuickBooksProtocol> => {
    const customPagination = O.fromUndefinedOr(input.pagination)
    const pagination = O.isSome(customPagination) ? customPagination.value : QuickBooksQueryPagination.default
    const reqOpts = O.fromUndefinedOr(input.options)
    return paginateQuery({
      pagination,
      fetchPage: ({ startPosition, maxResults }) =>
        Effect.flatMap(QuickBooksProtocol, (protocol) =>
          protocol.invokeQuery({
            spec,
            queryParams: { query: buildPagedQuery({ baseQuery: input.query, startPosition, maxResults }) },
            ...withOpt(reqOpts)
          })
        )
    })
  }

const genericQueryPostOp =
  (spec: OperationWireSpec) =>
  (input: GenericQueryInput): Effect.Effect<QuickBooksQueryPage, QuickBooksApiError, QuickBooksProtocol> =>
    Effect.flatMap(QuickBooksProtocol, (protocol) =>
      protocol.invokeQuery({
        spec,
        textBody: input.query,
        ...withOpt(O.fromUndefinedOr(input.options))
      })
    )

const reportOp =
  (spec: OperationWireSpec) =>
  (input?: ReportQueryInput): Effect.Effect<QuickBooksReportResponse, QuickBooksApiError, QuickBooksProtocol> => {
    const customParams = O.fromUndefinedOr(input).pipe(O.flatMap((v) => O.fromUndefinedOr(v.params)))
    const params = O.isSome(customParams) ? customParams.value : {}
    return Effect.flatMap(QuickBooksProtocol, (protocol) =>
      protocol.invokeReport({
        spec,
        queryParams: params,
        ...withOpt(optOf(input))
      })
    )
  }

const batchOp =
  (spec: OperationWireSpec) =>
  (input: BatchExecuteInput): Effect.Effect<QuickBooksBatchResponse, QuickBooksApiError, QuickBooksProtocol> =>
    Effect.flatMap(QuickBooksProtocol, (protocol) =>
      protocol.invokeBatch({
        spec,
        jsonBody: {
          BatchItemRequest: A.map(input.items, (item) => ({ ...item.payload, bId: item.bId }))
        },
        batchItems: input.items,
        ...withOpt(O.fromUndefinedOr(input.options))
      })
    )

const cdcOp =
  (spec: OperationWireSpec) =>
  (input: CdcQueryInput): Effect.Effect<QuickBooksCdcResponse, QuickBooksApiError, QuickBooksProtocol> =>
    Effect.flatMap(QuickBooksProtocol, (protocol) =>
      protocol.invokeCdc({
        spec,
        queryParams: {
          entities: A.join(input.entities, ","),
          changedSince: input.changedSince
        },
        ...withOpt(O.fromUndefinedOr(input.options))
      })
    )

const uploadOp =
  (spec: OperationWireSpec) =>
  (
    input: AttachableUploadInput
  ): Effect.Effect<QuickBooksAttachableUploadResponse, QuickBooksApiError, QuickBooksProtocol> =>
    Effect.flatMap(QuickBooksProtocol, (protocol) =>
      protocol.invokeUpload({
        spec,
        uploadParts: input.parts,
        ...withOpt(O.fromUndefinedOr(input.options))
      })
    )

const downloadOp =
  (spec: OperationWireSpec) =>
  (input: EntityIdInput): Effect.Effect<QuickBooksDownloadLink, QuickBooksApiError, QuickBooksProtocol> =>
    Effect.flatMap(QuickBooksProtocol, (protocol) =>
      protocol.invokeDownloadLink({
        spec,
        pathParams: { entityId: input.entityId },
        ...withOpt(O.fromUndefinedOr(input.options))
      })
    )

const entitlementsOp =
  (spec: OperationWireSpec) =>
  (input?: SingletonReadInput): Effect.Effect<QuickBooksEntitlementsResponse, QuickBooksApiError, QuickBooksProtocol> =>
    Effect.flatMap(QuickBooksProtocol, (protocol) =>
      protocol.invokeEntitlements({
        spec,
        ...withOpt(optOf(input))
      })
    )

const exchangeRateLookupOp =
  (spec: OperationWireSpec) =>
  (input: ExchangeRateLookupInput): Effect.Effect<QuickBooksEntityEnvelope, QuickBooksApiError, QuickBooksProtocol> =>
    Effect.flatMap(QuickBooksProtocol, (protocol) =>
      protocol.invokeEntity({
        spec,
        queryParams: {
          sourcecurrencycode: input.sourceCurrencyCode,
          ...O.match(O.fromUndefinedOr(input.asOfDate), {
            onNone: () => ({}),
            onSome: (asofdate) => ({ asofdate })
          })
        },
        ...withOpt(O.fromUndefinedOr(input.options))
      })
    )

const taxClassificationChildrenOp =
  (spec: OperationWireSpec) =>
  (input: TaxClassificationChildrenInput): Effect.Effect<QuickBooksQueryPage, QuickBooksApiError, QuickBooksProtocol> =>
    Effect.flatMap(QuickBooksProtocol, (protocol) =>
      protocol.invokeQuery({
        spec,
        pathParams: { parentId: input.parentId },
        ...withOpt(O.fromUndefinedOr(input.options))
      })
    )

const taxClassificationLevelOp =
  (spec: OperationWireSpec) =>
  (input: TaxClassificationLevelInput): Effect.Effect<QuickBooksQueryPage, QuickBooksApiError, QuickBooksProtocol> =>
    Effect.flatMap(QuickBooksProtocol, (protocol) =>
      protocol.invokeQuery({
        spec,
        queryParams: { level: input.level },
        ...withOpt(O.fromUndefinedOr(input.options))
      })
    )

/**
 * Query APAgingDetail report (`GET /v3/company/{realmId}/reports/AgedPayableDetail`).
 *
 * @category programs
 */
export const getAPAgingDetailReport = reportOp(QuickBooksOperationSpecs.getAPAgingDetailReport)

/**
 * Query APAgingSummary report (`GET /v3/company/{realmId}/reports/AgedPayables`).
 *
 * @category programs
 */
export const getAPAgingSummaryReport = reportOp(QuickBooksOperationSpecs.getAPAgingSummaryReport)

/**
 * Query ARAgingDetail report (`GET /v3/company/{realmId}/reports/AgedReceivableDetail`).
 *
 * @category programs
 */
export const getARAgingDetailReport = reportOp(QuickBooksOperationSpecs.getARAgingDetailReport)

/**
 * Query ARAgingSummary report (`GET /v3/company/{realmId}/reports/AgedReceivables`).
 *
 * @category programs
 */
export const getARAgingSummaryReport = reportOp(QuickBooksOperationSpecs.getARAgingSummaryReport)

/**
 * Create an account (`POST /v3/company/{realmId}/account`).
 *
 * @category programs
 */
export const createAccount = entityWriteOp(QuickBooksOperationSpecs.createAccount)

/**
 * Query an account (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryAccount = entityQueryOp({ spec: QuickBooksOperationSpecs.queryAccount, queryEntity: "Account" })

/**
 * Lazily streams paged query results for Account (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryAccountStream = entityQueryStreamOp({
  spec: QuickBooksOperationSpecs.queryAccount,
  queryEntity: "Account"
})

/**
 * Read an account (`GET /v3/company/{realmId}/account/{entityId}`).
 *
 * @category programs
 */
export const readAccount = entityReadOp(QuickBooksOperationSpecs.readAccount)

/**
 * Full update an account (`POST /v3/company/{realmId}/account`).
 *
 * @category programs
 */
export const updateAccount = entityWriteOp(QuickBooksOperationSpecs.updateAccount)

/**
 * Query AccountListDetail report (`GET /v3/company/{realmId}/reports/AccountList`).
 *
 * @category programs
 */
export const getAccountListDetailReport = reportOp(QuickBooksOperationSpecs.getAccountListDetailReport)

/**
 * Create a note attachment (`POST /v3/company/{realmId}/attachable`).
 *
 * @category programs
 */
export const createAttachable = entityWriteOp(QuickBooksOperationSpecs.createAttachable)

/**
 * Delete an attachable (`POST /v3/company/{realmId}/attachable`).
 *
 * @category programs
 */
export const deleteAttachable = entityWriteOp(QuickBooksOperationSpecs.deleteAttachable)

/**
 * Download an attachment (`GET /v3/company/{realmId}/download/{entityId}`).
 *
 * @category programs
 */
export const downloadAttachable = downloadOp(QuickBooksOperationSpecs.downloadAttachable)

/**
 * Query an attachable (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryAttachable = entityQueryOp({
  spec: QuickBooksOperationSpecs.queryAttachable,
  queryEntity: "Attachable"
})

/**
 * Lazily streams paged query results for Attachable (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryAttachableStream = entityQueryStreamOp({
  spec: QuickBooksOperationSpecs.queryAttachable,
  queryEntity: "Attachable"
})

/**
 * Read an attachable (`GET /v3/company/{realmId}/attachable/{entityId}`).
 *
 * @category programs
 */
export const readAttachable = entityReadOp(QuickBooksOperationSpecs.readAttachable)

/**
 * Full update an attachable (`POST /v3/company/{realmId}/attachable`).
 *
 * @category programs
 */
export const updateAttachable = entityWriteOp(QuickBooksOperationSpecs.updateAttachable)

/**
 * Upload attachments (`POST /v3/company/{realmId}/upload`).
 *
 * @category programs
 */
export const uploadAttachable = uploadOp(QuickBooksOperationSpecs.uploadAttachable)

/**
 * Query BalanceSheet report (`GET /v3/company/{realmId}/reports/BalanceSheet`).
 *
 * @category programs
 */
export const getBalanceSheetReport = reportOp(QuickBooksOperationSpecs.getBalanceSheetReport)

/**
 * Sample batch request (`POST /v3/company/{realmId}/batch`).
 *
 * @category programs
 */
export const executeBatch = batchOp(QuickBooksOperationSpecs.executeBatch)

/**
 * Create a bill (`POST /v3/company/{realmId}/bill`).
 *
 * @category programs
 */
export const createBill = entityWriteOp(QuickBooksOperationSpecs.createBill)

/**
 * Delete a bill (`POST /v3/company/{realmId}/bill`).
 *
 * @category programs
 */
export const deleteBill = entityWriteOp(QuickBooksOperationSpecs.deleteBill)

/**
 * Query a bill (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryBill = entityQueryOp({ spec: QuickBooksOperationSpecs.queryBill, queryEntity: "Bill" })

/**
 * Lazily streams paged query results for Bill (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryBillStream = entityQueryStreamOp({ spec: QuickBooksOperationSpecs.queryBill, queryEntity: "Bill" })

/**
 * Read a bill (`GET /v3/company/{realmId}/bill/{entityId}`).
 *
 * @category programs
 */
export const readBill = entityReadOp(QuickBooksOperationSpecs.readBill)

/**
 * Full update a bill (`POST /v3/company/{realmId}/bill`).
 *
 * @category programs
 */
export const updateBill = entityWriteOp(QuickBooksOperationSpecs.updateBill)

/**
 * Create a billpayment (`POST /v3/company/{realmId}/billpayment`).
 *
 * @category programs
 */
export const createBillPayment = entityWriteOp(QuickBooksOperationSpecs.createBillPayment)

/**
 * Delete a billpayment (`POST /v3/company/{realmId}/billpayment`).
 *
 * @category programs
 */
export const deleteBillPayment = entityWriteOp(QuickBooksOperationSpecs.deleteBillPayment)

/**
 * Query a billpayment (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryBillPayment = entityQueryOp({
  spec: QuickBooksOperationSpecs.queryBillPayment,
  queryEntity: "BillPayment"
})

/**
 * Lazily streams paged query results for BillPayment (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryBillPaymentStream = entityQueryStreamOp({
  spec: QuickBooksOperationSpecs.queryBillPayment,
  queryEntity: "BillPayment"
})

/**
 * Read a billpayment (`GET /v3/company/{realmId}/billpayment/{entityId}`).
 *
 * @category programs
 */
export const readBillPayment = entityReadOp(QuickBooksOperationSpecs.readBillPayment)

/**
 * Full update a billpayment (`POST /v3/company/{realmId}/billpayment`).
 *
 * @category programs
 */
export const updateBillPayment = entityWriteOp(QuickBooksOperationSpecs.updateBillPayment)

/**
 * Void a billpayment (`POST /v3/company/{realmId}/billpayment`).
 *
 * @category programs
 */
export const voidBillPayment = entityWriteOp(QuickBooksOperationSpecs.voidBillPayment)

/**
 * Create a budget (`POST /v3/company/{realmId}/budget`).
 *
 * @category programs
 */
export const createBudget = entityWriteOp(QuickBooksOperationSpecs.createBudget)

/**
 * Delete a budget (`POST /v3/company/{realmId}/budget`).
 *
 * @category programs
 */
export const deleteBudget = entityWriteOp(QuickBooksOperationSpecs.deleteBudget)

/**
 * Query a budget (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryBudget = entityQueryOp({ spec: QuickBooksOperationSpecs.queryBudget, queryEntity: "Budget" })

/**
 * Lazily streams paged query results for Budget (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryBudgetStream = entityQueryStreamOp({
  spec: QuickBooksOperationSpecs.queryBudget,
  queryEntity: "Budget"
})

/**
 * Read a budget (`GET /v3/company/{realmId}/budget/{entityId}`).
 *
 * @category programs
 */
export const readBudget = entityReadOp(QuickBooksOperationSpecs.readBudget)

/**
 * Full update a budget (`POST /v3/company/{realmId}/budget`).
 *
 * @category programs
 */
export const updateBudget = entityWriteOp(QuickBooksOperationSpecs.updateBudget)

/**
 * Query CashFlow report (`GET /v3/company/{realmId}/reports/CashFlow`).
 *
 * @category programs
 */
export const getCashFlowReport = reportOp(QuickBooksOperationSpecs.getCashFlowReport)

/**
 * Get a list of changed entities (`GET /v3/company/{realmId}/cdc`).
 *
 * @category programs
 */
export const getChangeDataCapture = cdcOp(QuickBooksOperationSpecs.getChangeDataCapture)

/**
 * Create a change order (`POST /v3/company/{realmId}/changeorder`).
 *
 * @category programs
 */
export const createChangeOrder = entityWriteOp(QuickBooksOperationSpecs.createChangeOrder)

/**
 * Delete a change order (`POST /v3/company/{realmId}/changeorder`).
 *
 * @category programs
 */
export const deleteChangeOrder = entityWriteOp(QuickBooksOperationSpecs.deleteChangeOrder)

/**
 * Read a change order (`GET /v3/company/{realmId}/changeorder/{entityId}`).
 *
 * @category programs
 */
export const readChangeOrder = entityReadOp(QuickBooksOperationSpecs.readChangeOrder)

/**
 * Full update a change order (`POST /v3/company/{realmId}/changeorder`).
 *
 * @category programs
 */
export const updateChangeOrder = entityWriteOp(QuickBooksOperationSpecs.updateChangeOrder)

/**
 * Create a class (`POST /v3/company/{realmId}/class`).
 *
 * @category programs
 */
export const createClass = entityWriteOp(QuickBooksOperationSpecs.createClass)

/**
 * Query a class (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryClass = entityQueryOp({ spec: QuickBooksOperationSpecs.queryClass, queryEntity: "Class" })

/**
 * Lazily streams paged query results for Class (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryClassStream = entityQueryStreamOp({ spec: QuickBooksOperationSpecs.queryClass, queryEntity: "Class" })

/**
 * Read a class (`GET /v3/company/{realmId}/class/{entityId}`).
 *
 * @category programs
 */
export const readClass = entityReadOp(QuickBooksOperationSpecs.readClass)

/**
 * Full update a class (`POST /v3/company/{realmId}/class`).
 *
 * @category programs
 */
export const updateClass = entityWriteOp(QuickBooksOperationSpecs.updateClass)

/**
 * Create a companycurrency (`POST /v3/company/{realmId}/companycurrency`).
 *
 * @category programs
 */
export const createCompanyCurrency = entityWriteOp(QuickBooksOperationSpecs.createCompanyCurrency)

/**
 * Query a companycurrency (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryCompanyCurrency = entityQueryOp({
  spec: QuickBooksOperationSpecs.queryCompanyCurrency,
  queryEntity: "CompanyCurrency"
})

/**
 * Lazily streams paged query results for CompanyCurrency (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryCompanyCurrencyStream = entityQueryStreamOp({
  spec: QuickBooksOperationSpecs.queryCompanyCurrency,
  queryEntity: "CompanyCurrency"
})

/**
 * Read a companycurrency (`GET /v3/company/{realmId}/companycurrency/{entityId}`).
 *
 * @category programs
 */
export const readCompanyCurrency = entityReadOp(QuickBooksOperationSpecs.readCompanyCurrency)

/**
 * Update a companycurrency (`POST /v3/company/{realmId}/companycurrency`).
 *
 * @category programs
 */
export const updateCompanyCurrency = entityWriteOp(QuickBooksOperationSpecs.updateCompanyCurrency)

/**
 * Query companyinfo (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryCompanyInfo = entityQueryOp({
  spec: QuickBooksOperationSpecs.queryCompanyInfo,
  queryEntity: "CompanyInfo"
})

/**
 * Lazily streams paged query results for CompanyInfo (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryCompanyInfoStream = entityQueryStreamOp({
  spec: QuickBooksOperationSpecs.queryCompanyInfo,
  queryEntity: "CompanyInfo"
})

/**
 * Read companyinfo (`GET /v3/company/{realmId}/companyinfo/{realmId}`).
 *
 * @category programs
 */
export const readCompanyInfo = readNoIdOp(QuickBooksOperationSpecs.readCompanyInfo)

/**
 * Sparse update companyinfo (`POST /v3/company/{realmId}/companyinfo`).
 *
 * @category programs
 */
export const sparseUpdateCompanyInfo = entitySparseUpdateOp(QuickBooksOperationSpecs.sparseUpdateCompanyInfo)

/**
 * Full update companyinfo (`POST /v3/company/{realmId}/companyinfo`).
 *
 * @category programs
 */
export const updateCompanyInfo = entityWriteOp(QuickBooksOperationSpecs.updateCompanyInfo)

/**
 * Create a creditcardpayment (`POST /v3/company/{realmId}/creditcardpayment`).
 *
 * @category programs
 */
export const createCreditCardPayment = entityWriteOp(QuickBooksOperationSpecs.createCreditCardPayment)

/**
 * Delete a creditcardpayment (`POST /v3/company/{realmId}/creditcardpayment`).
 *
 * @category programs
 */
export const deleteCreditCardPayment = entityWriteOp(QuickBooksOperationSpecs.deleteCreditCardPayment)

/**
 * Query a creditcardpayment (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryCreditCardPayment = entityQueryOp({
  spec: QuickBooksOperationSpecs.queryCreditCardPayment,
  queryEntity: "CreditCardPaymentTxn"
})

/**
 * Lazily streams paged query results for CreditCardPayment (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryCreditCardPaymentStream = entityQueryStreamOp({
  spec: QuickBooksOperationSpecs.queryCreditCardPayment,
  queryEntity: "CreditCardPaymentTxn"
})

/**
 * Read a creditcardpayment (`GET /v3/company/{realmId}/creditcardpayment/{entityId}`).
 *
 * @category programs
 */
export const readCreditCardPayment = entityReadOp(QuickBooksOperationSpecs.readCreditCardPayment)

/**
 * Sparse update a creditcardpayment (`POST /v3/company/{realmId}/creditcardpayment`).
 *
 * @category programs
 */
export const sparseUpdateCreditCardPayment = entitySparseUpdateOp(
  QuickBooksOperationSpecs.sparseUpdateCreditCardPayment
)

/**
 * Full update a creditcardpayment (`POST /v3/company/{realmId}/creditcardpayment`).
 *
 * @category programs
 */
export const updateCreditCardPayment = entityWriteOp(QuickBooksOperationSpecs.updateCreditCardPayment)

/**
 * Create a credit memo (`POST /v3/company/{realmId}/creditmemo`).
 *
 * @category programs
 */
export const createCreditMemo = entityWriteOp(QuickBooksOperationSpecs.createCreditMemo)

/**
 * Delete a credit memo (`POST /v3/company/{realmId}/creditmemo`).
 *
 * @category programs
 */
export const deleteCreditMemo = entityWriteOp(QuickBooksOperationSpecs.deleteCreditMemo)

/**
 * Get a credit memo as PDF (`GET /v3/company/{realmId}/creditmemo/{entityId}/pdf`).
 *
 * @category programs
 */
export const getCreditMemoPdf = entityPdfOp(QuickBooksOperationSpecs.getCreditMemoPdf)

/**
 * Query a credit memo (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryCreditMemo = entityQueryOp({
  spec: QuickBooksOperationSpecs.queryCreditMemo,
  queryEntity: "CreditMemo"
})

/**
 * Lazily streams paged query results for CreditMemo (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryCreditMemoStream = entityQueryStreamOp({
  spec: QuickBooksOperationSpecs.queryCreditMemo,
  queryEntity: "CreditMemo"
})

/**
 * Read a credit memo (`GET /v3/company/{realmId}/creditmemo/{entityId}`).
 *
 * @category programs
 */
export const readCreditMemo = entityReadOp(QuickBooksOperationSpecs.readCreditMemo)

/**
 * Send a credit memo (`POST /v3/company/{realmId}/creditmemo/{entityId}/send`).
 *
 * @category programs
 */
export const sendCreditMemo = entitySendOp(QuickBooksOperationSpecs.sendCreditMemo)

/**
 * Full update a credit memo (`POST /v3/company/{realmId}/creditmemo`).
 *
 * @category programs
 */
export const updateCreditMemo = entityWriteOp(QuickBooksOperationSpecs.updateCreditMemo)

/**
 * Create a customer (`POST /v3/company/{realmId}/customer`).
 *
 * @category programs
 */
export const createCustomer = entityWriteOp(QuickBooksOperationSpecs.createCustomer)

/**
 * Query a customer (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryCustomer = entityQueryOp({ spec: QuickBooksOperationSpecs.queryCustomer, queryEntity: "Customer" })

/**
 * Lazily streams paged query results for Customer (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryCustomerStream = entityQueryStreamOp({
  spec: QuickBooksOperationSpecs.queryCustomer,
  queryEntity: "Customer"
})

/**
 * Read a customer (`GET /v3/company/{realmId}/customer/{entityId}`).
 *
 * @category programs
 */
export const readCustomer = entityReadOp(QuickBooksOperationSpecs.readCustomer)

/**
 * Sparse update a customer (`POST /v3/company/{realmId}/customer`).
 *
 * @category programs
 */
export const sparseUpdateCustomer = entitySparseUpdateOp(QuickBooksOperationSpecs.sparseUpdateCustomer)

/**
 * Full update a customer (`POST /v3/company/{realmId}/customer`).
 *
 * @category programs
 */
export const updateCustomer = entityWriteOp(QuickBooksOperationSpecs.updateCustomer)

/**
 * Query CustomerBalance report (`GET /v3/company/{realmId}/reports/CustomerBalance`).
 *
 * @category programs
 */
export const getCustomerBalanceReport = reportOp(QuickBooksOperationSpecs.getCustomerBalanceReport)

/**
 * Query CustomerBalanceDetail report (`GET /v3/company/{realmId}/reports/CustomerBalanceDetail`).
 *
 * @category programs
 */
export const getCustomerBalanceDetailReport = reportOp(QuickBooksOperationSpecs.getCustomerBalanceDetailReport)

/**
 * Query CustomerIncome report (`GET /v3/company/{realmId}/reports/CustomerIncome`).
 *
 * @category programs
 */
export const getCustomerIncomeReport = reportOp(QuickBooksOperationSpecs.getCustomerIncomeReport)

/**
 * Query a customertype (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryCustomerType = entityQueryOp({
  spec: QuickBooksOperationSpecs.queryCustomerType,
  queryEntity: "CustomerType"
})

/**
 * Lazily streams paged query results for CustomerType (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryCustomerTypeStream = entityQueryStreamOp({
  spec: QuickBooksOperationSpecs.queryCustomerType,
  queryEntity: "CustomerType"
})

/**
 * Read a customertype (`GET /v3/company/{realmId}/customertype/{entityId}`).
 *
 * @category programs
 */
export const readCustomerType = entityReadOp(QuickBooksOperationSpecs.readCustomerType)

/**
 * Create a department (`POST /v3/company/{realmId}/department`).
 *
 * @category programs
 */
export const createDepartment = entityWriteOp(QuickBooksOperationSpecs.createDepartment)

/**
 * Query a department (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryDepartment = entityQueryOp({
  spec: QuickBooksOperationSpecs.queryDepartment,
  queryEntity: "Department"
})

/**
 * Lazily streams paged query results for Department (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryDepartmentStream = entityQueryStreamOp({
  spec: QuickBooksOperationSpecs.queryDepartment,
  queryEntity: "Department"
})

/**
 * Read a department (`GET /v3/company/{realmId}/department/{entityId}`).
 *
 * @category programs
 */
export const readDepartment = entityReadOp(QuickBooksOperationSpecs.readDepartment)

/**
 * Full update a department (`POST /v3/company/{realmId}/department`).
 *
 * @category programs
 */
export const updateDepartment = entityWriteOp(QuickBooksOperationSpecs.updateDepartment)

/**
 * Create a deposit (`POST /v3/company/{realmId}/deposit`).
 *
 * @category programs
 */
export const createDeposit = entityWriteOp(QuickBooksOperationSpecs.createDeposit)

/**
 * Delete a deposit (`POST /v3/company/{realmId}/deposit`).
 *
 * @category programs
 */
export const deleteDeposit = entityWriteOp(QuickBooksOperationSpecs.deleteDeposit)

/**
 * Query a deposit (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryDeposit = entityQueryOp({ spec: QuickBooksOperationSpecs.queryDeposit, queryEntity: "Deposit" })

/**
 * Lazily streams paged query results for Deposit (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryDepositStream = entityQueryStreamOp({
  spec: QuickBooksOperationSpecs.queryDeposit,
  queryEntity: "Deposit"
})

/**
 * Read a deposit (`GET /v3/company/{realmId}/deposit/{entityId}`).
 *
 * @category programs
 */
export const readDeposit = entityReadOp(QuickBooksOperationSpecs.readDeposit)

/**
 * Sparse update a deposit (`POST /v3/company/{realmId}/deposit`).
 *
 * @category programs
 */
export const sparseUpdateDeposit = entitySparseUpdateOp(QuickBooksOperationSpecs.sparseUpdateDeposit)

/**
 * Full update a deposit (`POST /v3/company/{realmId}/deposit`).
 *
 * @category programs
 */
export const updateDeposit = entityWriteOp(QuickBooksOperationSpecs.updateDeposit)

/**
 * Create an employee (`POST /v3/company/{realmId}/employee`).
 *
 * @category programs
 */
export const createEmployee = entityWriteOp(QuickBooksOperationSpecs.createEmployee)

/**
 * Query an employee (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryEmployee = entityQueryOp({ spec: QuickBooksOperationSpecs.queryEmployee, queryEntity: "Employee" })

/**
 * Lazily streams paged query results for Employee (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryEmployeeStream = entityQueryStreamOp({
  spec: QuickBooksOperationSpecs.queryEmployee,
  queryEntity: "Employee"
})

/**
 * Read an employee (`GET /v3/company/{realmId}/employee/{entityId}`).
 *
 * @category programs
 */
export const readEmployee = entityReadOp(QuickBooksOperationSpecs.readEmployee)

/**
 * Full update an employee (`POST /v3/company/{realmId}/employee`).
 *
 * @category programs
 */
export const updateEmployee = entityWriteOp(QuickBooksOperationSpecs.updateEmployee)

/**
 * Read entitlements (`GET /entitlements/v3/{realmId}`).
 *
 * @category programs
 */
export const readEntitlements = entitlementsOp(QuickBooksOperationSpecs.readEntitlements)

/**
 * Create an estimate (`POST /v3/company/{realmId}/estimate`).
 *
 * @category programs
 */
export const createEstimate = entityWriteOp(QuickBooksOperationSpecs.createEstimate)

/**
 * Delete an estimate (`POST /v3/company/{realmId}/estimate`).
 *
 * @category programs
 */
export const deleteEstimate = entityWriteOp(QuickBooksOperationSpecs.deleteEstimate)

/**
 * Get an estimate as PDF (`GET /v3/company/{realmId}/estimate/{entityId}/pdf`).
 *
 * @category programs
 */
export const getEstimatePdf = entityPdfOp(QuickBooksOperationSpecs.getEstimatePdf)

/**
 * Query an estimate (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryEstimate = entityQueryOp({ spec: QuickBooksOperationSpecs.queryEstimate, queryEntity: "Estimate" })

/**
 * Lazily streams paged query results for Estimate (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryEstimateStream = entityQueryStreamOp({
  spec: QuickBooksOperationSpecs.queryEstimate,
  queryEntity: "Estimate"
})

/**
 * Read an estimate (`GET /v3/company/{realmId}/estimate/{entityId}`).
 *
 * @category programs
 */
export const readEstimate = entityReadOp(QuickBooksOperationSpecs.readEstimate)

/**
 * Send an estimate (`POST /v3/company/{realmId}/estimate/{entityId}/send`).
 *
 * @category programs
 */
export const sendEstimate = entitySendOp(QuickBooksOperationSpecs.sendEstimate)

/**
 * Sparse update an estimate (`POST /v3/company/{realmId}/estimate`).
 *
 * @category programs
 */
export const sparseUpdateEstimate = entitySparseUpdateOp(QuickBooksOperationSpecs.sparseUpdateEstimate)

/**
 * Full update an estimate (`POST /v3/company/{realmId}/estimate`).
 *
 * @category programs
 */
export const updateEstimate = entityWriteOp(QuickBooksOperationSpecs.updateEstimate)

/**
 * Query exchangerate objects. (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryExchangeRate = entityQueryOp({
  spec: QuickBooksOperationSpecs.queryExchangeRate,
  queryEntity: "ExchangeRate"
})

/**
 * Lazily streams paged query results for Exchangerate (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryExchangeRateStream = entityQueryStreamOp({
  spec: QuickBooksOperationSpecs.queryExchangeRate,
  queryEntity: "ExchangeRate"
})

/**
 * Get an exchangerate for an individual currency code. (`GET /v3/company/{realmId}/exchangerate`).
 *
 * @category programs
 */
export const readExchangeRate = exchangeRateLookupOp(QuickBooksOperationSpecs.readExchangeRate)

/**
 * Update an exchangerate (`POST /v3/company/{realmId}/exchangerate`).
 *
 * @category programs
 */
export const updateExchangeRate = entityWriteOp(QuickBooksOperationSpecs.updateExchangeRate)

/**
 * Query GeneralLedger report (`GET /v3/company/{realmId}/reports/GeneralLedger`).
 *
 * @category programs
 */
export const getGeneralLedgerReport = reportOp(QuickBooksOperationSpecs.getGeneralLedgerReport)

/**
 * Create an inventory adjustment (`POST /v3/company/{realmId}/inventoryadjustment`).
 *
 * @category programs
 */
export const createInventoryAdjustment = entityWriteOp(QuickBooksOperationSpecs.createInventoryAdjustment)

/**
 * Delete an inventory adjustment (`POST /v3/company/{realmId}/inventoryadjustment`).
 *
 * @category programs
 */
export const deleteInventoryAdjustment = entityWriteOp(QuickBooksOperationSpecs.deleteInventoryAdjustment)

/**
 * Read an inventory adjustment (`GET /v3/company/{realmId}/inventoryadjustment/{entityId}`).
 *
 * @category programs
 */
export const readInventoryAdjustment = entityReadOp(QuickBooksOperationSpecs.readInventoryAdjustment)

/**
 * Update an inventory adjustment (`POST /v3/company/{realmId}/inventoryadjustment`).
 *
 * @category programs
 */
export const updateInventoryAdjustment = entityWriteOp(QuickBooksOperationSpecs.updateInventoryAdjustment)

/**
 * Query InventoryValuationDetail report (`GET /v3/company/{realmId}/reports/InventoryValuationDetail`).
 *
 * @category programs
 */
export const getInventoryValuationDetailReport = reportOp(QuickBooksOperationSpecs.getInventoryValuationDetailReport)

/**
 * Query InventoryValuationSummary report (`GET /v3/company/{realmId}/reports/InventoryValuationSummary`).
 *
 * @category programs
 */
export const getInventoryValuationSummaryReport = reportOp(QuickBooksOperationSpecs.getInventoryValuationSummaryReport)

/**
 * Create an invoice (`POST /v3/company/{realmId}/invoice`).
 *
 * @category programs
 */
export const createInvoice = entityWriteOp(QuickBooksOperationSpecs.createInvoice)

/**
 * Delete an invoice (`POST /v3/company/{realmId}/invoice`).
 *
 * @category programs
 */
export const deleteInvoice = entityWriteOp(QuickBooksOperationSpecs.deleteInvoice)

/**
 * Get an invoice as PDF (`GET /v3/company/{realmId}/invoice/{entityId}/pdf`).
 *
 * @category programs
 */
export const getInvoicePdf = entityPdfOp(QuickBooksOperationSpecs.getInvoicePdf)

/**
 * Query an invoice (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryInvoice = entityQueryOp({ spec: QuickBooksOperationSpecs.queryInvoice, queryEntity: "Invoice" })

/**
 * Lazily streams paged query results for Invoice (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryInvoiceStream = entityQueryStreamOp({
  spec: QuickBooksOperationSpecs.queryInvoice,
  queryEntity: "Invoice"
})

/**
 * Read an invoice (`GET /v3/company/{realmId}/invoice/{entityId}`).
 *
 * @category programs
 */
export const readInvoice = entityReadOp(QuickBooksOperationSpecs.readInvoice)

/**
 * Send an invoice (`POST /v3/company/{realmId}/invoice/{entityId}/send`).
 *
 * @category programs
 */
export const sendInvoice = entitySendOp(QuickBooksOperationSpecs.sendInvoice)

/**
 * Sparse update an invoice (`POST /v3/company/{realmId}/invoice`).
 *
 * @category programs
 */
export const sparseUpdateInvoice = entitySparseUpdateOp(QuickBooksOperationSpecs.sparseUpdateInvoice)

/**
 * Full update an invoice (`POST /v3/company/{realmId}/invoice`).
 *
 * @category programs
 */
export const updateInvoice = entityWriteOp(QuickBooksOperationSpecs.updateInvoice)

/**
 * Void an invoice (`POST /v3/company/{realmId}/invoice`).
 *
 * @category programs
 */
export const voidInvoice = entityWriteOp(QuickBooksOperationSpecs.voidInvoice)

/**
 * Create an item (`POST /v3/company/{realmId}/item`).
 *
 * @category programs
 */
export const createItem = entityWriteOp(QuickBooksOperationSpecs.createItem)

/**
 * Create a category (`POST /v3/company/{realmId}/item`).
 *
 * @category programs
 */
export const createItemCategory = entityWriteOp(QuickBooksOperationSpecs.createItemCategory)

/**
 * Query an item (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryItem = entityQueryOp({ spec: QuickBooksOperationSpecs.queryItem, queryEntity: "Item" })

/**
 * Lazily streams paged query results for Item (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryItemStream = entityQueryStreamOp({ spec: QuickBooksOperationSpecs.queryItem, queryEntity: "Item" })

/**
 * Query a bundle (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryItemBundle = entityQueryOp({ spec: QuickBooksOperationSpecs.queryItemBundle, queryEntity: "Item" })

/**
 * Lazily streams paged query results for Item (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryItemBundleStream = entityQueryStreamOp({
  spec: QuickBooksOperationSpecs.queryItemBundle,
  queryEntity: "Item"
})

/**
 * Query a category (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryItemCategory = entityQueryOp({
  spec: QuickBooksOperationSpecs.queryItemCategory,
  queryEntity: "Item"
})

/**
 * Lazily streams paged query results for Item (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryItemCategoryStream = entityQueryStreamOp({
  spec: QuickBooksOperationSpecs.queryItemCategory,
  queryEntity: "Item"
})

/**
 * Read an item (`GET /v3/company/{realmId}/item/{entityId}`).
 *
 * @category programs
 */
export const readItem = entityReadOp(QuickBooksOperationSpecs.readItem)

/**
 * Read a bundle (`GET /v3/company/{realmId}/item/{entityId}`).
 *
 * @category programs
 */
export const readItemBundle = entityReadOp(QuickBooksOperationSpecs.readItemBundle)

/**
 * Read a category (`GET /v3/company/{realmId}/item/{entityId}`).
 *
 * @category programs
 */
export const readItemCategory = entityReadOp(QuickBooksOperationSpecs.readItemCategory)

/**
 * Full update an item (`POST /v3/company/{realmId}/item`).
 *
 * @category programs
 */
export const updateItem = entityWriteOp(QuickBooksOperationSpecs.updateItem)

/**
 * Update a category (`POST /v3/company/{realmId}/item`).
 *
 * @category programs
 */
export const updateItemCategory = entityWriteOp(QuickBooksOperationSpecs.updateItemCategory)

/**
 * Create a journalentry (`POST /v3/company/{realmId}/journalentry`).
 *
 * @category programs
 */
export const createJournalEntry = entityWriteOp(QuickBooksOperationSpecs.createJournalEntry)

/**
 * Delete a journalentry (`POST /v3/company/{realmId}/journalentry`).
 *
 * @category programs
 */
export const deleteJournalEntry = entityWriteOp(QuickBooksOperationSpecs.deleteJournalEntry)

/**
 * Query a journalentry (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryJournalEntry = entityQueryOp({
  spec: QuickBooksOperationSpecs.queryJournalEntry,
  queryEntity: "JournalEntry"
})

/**
 * Lazily streams paged query results for JournalEntry (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryJournalEntryStream = entityQueryStreamOp({
  spec: QuickBooksOperationSpecs.queryJournalEntry,
  queryEntity: "JournalEntry"
})

/**
 * Read a journalentry (`GET /v3/company/{realmId}/journalentry/{entityId}`).
 *
 * @category programs
 */
export const readJournalEntry = entityReadOp(QuickBooksOperationSpecs.readJournalEntry)

/**
 * Sparse update a journalentry (`POST /v3/company/{realmId}/journalentry`).
 *
 * @category programs
 */
export const sparseUpdateJournalEntry = entitySparseUpdateOp(QuickBooksOperationSpecs.sparseUpdateJournalEntry)

/**
 * Full update a journalentry (`POST /v3/company/{realmId}/journalentry`).
 *
 * @category programs
 */
export const updateJournalEntry = entityWriteOp(QuickBooksOperationSpecs.updateJournalEntry)

/**
 * Query JournalReport report (`GET /v3/company/{realmId}/reports/JournalReport`).
 *
 * @category programs
 */
export const getJournalReportReport = reportOp(QuickBooksOperationSpecs.getJournalReportReport)

/**
 * Create a payment (`POST /v3/company/{realmId}/payment`).
 *
 * @category programs
 */
export const createPayment = entityWriteOp(QuickBooksOperationSpecs.createPayment)

/**
 * Delete a payment (`POST /v3/company/{realmId}/payment`).
 *
 * @category programs
 */
export const deletePayment = entityWriteOp(QuickBooksOperationSpecs.deletePayment)

/**
 * Get a payment as PDF (`GET /v3/company/{realmId}/payment/{entityId}/pdf`).
 *
 * @category programs
 */
export const getPaymentPdf = entityPdfOp(QuickBooksOperationSpecs.getPaymentPdf)

/**
 * Query a payment (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryPayment = entityQueryOp({ spec: QuickBooksOperationSpecs.queryPayment, queryEntity: "Payment" })

/**
 * Lazily streams paged query results for Payment (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryPaymentStream = entityQueryStreamOp({
  spec: QuickBooksOperationSpecs.queryPayment,
  queryEntity: "Payment"
})

/**
 * Read a payment (`GET /v3/company/{realmId}/payment/{entityId}`).
 *
 * @category programs
 */
export const readPayment = entityReadOp(QuickBooksOperationSpecs.readPayment)

/**
 * Send a payment (`POST /v3/company/{realmId}/payment/{entityId}/send`).
 *
 * @category programs
 */
export const sendPayment = entitySendOp(QuickBooksOperationSpecs.sendPayment)

/**
 * Full update a payment (`POST /v3/company/{realmId}/payment`).
 *
 * @category programs
 */
export const updatePayment = entityWriteOp(QuickBooksOperationSpecs.updatePayment)

/**
 * Void a payment (`POST /v3/company/{realmId}/payment`).
 *
 * @category programs
 */
export const voidPayment = entityWriteOp(QuickBooksOperationSpecs.voidPayment)

/**
 * Create a paymentmethod (`POST /v3/company/{realmId}/paymentmethod`).
 *
 * @category programs
 */
export const createPaymentMethod = entityWriteOp(QuickBooksOperationSpecs.createPaymentMethod)

/**
 * Query a paymentmethod (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryPaymentMethod = entityQueryOp({
  spec: QuickBooksOperationSpecs.queryPaymentMethod,
  queryEntity: "PaymentMethod"
})

/**
 * Lazily streams paged query results for PaymentMethod (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryPaymentMethodStream = entityQueryStreamOp({
  spec: QuickBooksOperationSpecs.queryPaymentMethod,
  queryEntity: "PaymentMethod"
})

/**
 * Read a paymentmethod (`GET /v3/company/{realmId}/paymentmethod/{entityId}`).
 *
 * @category programs
 */
export const readPaymentMethod = entityReadOp(QuickBooksOperationSpecs.readPaymentMethod)

/**
 * Full update a paymentmethod (`POST /v3/company/{realmId}/paymentmethod`).
 *
 * @category programs
 */
export const updatePaymentMethod = entityWriteOp(QuickBooksOperationSpecs.updatePaymentMethod)

/**
 * Query preferences (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryPreferences = entityQueryOp({
  spec: QuickBooksOperationSpecs.queryPreferences,
  queryEntity: "Preferences"
})

/**
 * Lazily streams paged query results for Preferences (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryPreferencesStream = entityQueryStreamOp({
  spec: QuickBooksOperationSpecs.queryPreferences,
  queryEntity: "Preferences"
})

/**
 * Read preferences (`GET /v3/company/{realmId}/preferences`).
 *
 * @category programs
 */
export const readPreferences = readNoIdOp(QuickBooksOperationSpecs.readPreferences)

/**
 * Full update preferences (`POST /v3/company/{realmId}/preferences`).
 *
 * @category programs
 */
export const updatePreferences = entityWriteOp(QuickBooksOperationSpecs.updatePreferences)

/**
 * Query ProfitAndLoss report (`GET /v3/company/{realmId}/reports/ProfitAndLoss`).
 *
 * @category programs
 */
export const getProfitAndLossReport = reportOp(QuickBooksOperationSpecs.getProfitAndLossReport)

/**
 * Query ProfitAndLossDetail report (`GET /v3/company/{realmId}/reports/ProfitAndLossDetail`).
 *
 * @category programs
 */
export const getProfitAndLossDetailReport = reportOp(QuickBooksOperationSpecs.getProfitAndLossDetailReport)

/**
 * Create a purchase (`POST /v3/company/{realmId}/purchase`).
 *
 * @category programs
 */
export const createPurchase = entityWriteOp(QuickBooksOperationSpecs.createPurchase)

/**
 * Delete a purchase (`POST /v3/company/{realmId}/purchase`).
 *
 * @category programs
 */
export const deletePurchase = entityWriteOp(QuickBooksOperationSpecs.deletePurchase)

/**
 * Query a purchase (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryPurchase = entityQueryOp({ spec: QuickBooksOperationSpecs.queryPurchase, queryEntity: "Purchase" })

/**
 * Lazily streams paged query results for Purchase (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryPurchaseStream = entityQueryStreamOp({
  spec: QuickBooksOperationSpecs.queryPurchase,
  queryEntity: "Purchase"
})

/**
 * Read a purchase (`GET /v3/company/{realmId}/purchase/{entityId}`).
 *
 * @category programs
 */
export const readPurchase = entityReadOp(QuickBooksOperationSpecs.readPurchase)

/**
 * Full update a purchase (`POST /v3/company/{realmId}/purchase`).
 *
 * @category programs
 */
export const updatePurchase = entityWriteOp(QuickBooksOperationSpecs.updatePurchase)

/**
 * Create a purchase order (`POST /v3/company/{realmId}/purchaseorder`).
 *
 * @category programs
 */
export const createPurchaseOrder = entityWriteOp(QuickBooksOperationSpecs.createPurchaseOrder)

/**
 * Delete a purchase order (`POST /v3/company/{realmId}/purchaseorder`).
 *
 * @category programs
 */
export const deletePurchaseOrder = entityWriteOp(QuickBooksOperationSpecs.deletePurchaseOrder)

/**
 * Get a purchase order as PDF (`GET /v3/company/{realmId}/purchaseorder/{entityId}/pdf`).
 *
 * @category programs
 */
export const getPurchaseOrderPdf = entityPdfOp(QuickBooksOperationSpecs.getPurchaseOrderPdf)

/**
 * Query a purchase order (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryPurchaseOrder = entityQueryOp({
  spec: QuickBooksOperationSpecs.queryPurchaseOrder,
  queryEntity: "PurchaseOrder"
})

/**
 * Lazily streams paged query results for PurchaseOrder (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryPurchaseOrderStream = entityQueryStreamOp({
  spec: QuickBooksOperationSpecs.queryPurchaseOrder,
  queryEntity: "PurchaseOrder"
})

/**
 * Read a purchase order (`GET /v3/company/{realmId}/purchaseorder/{entityId}`).
 *
 * @category programs
 */
export const readPurchaseOrder = entityReadOp(QuickBooksOperationSpecs.readPurchaseOrder)

/**
 * Send a purchase order (`POST /v3/company/{realmId}/purchaseorder/{entityId}/send`).
 *
 * @category programs
 */
export const sendPurchaseOrder = entitySendOp(QuickBooksOperationSpecs.sendPurchaseOrder)

/**
 * Full update a purchase order (`POST /v3/company/{realmId}/purchaseorder`).
 *
 * @category programs
 */
export const updatePurchaseOrder = entityWriteOp(QuickBooksOperationSpecs.updatePurchaseOrder)

/**
 * Execute a query via GET (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const executeQuery = genericQueryGetOp(QuickBooksOperationSpecs.executeQuery)

/**
 * Lazily streams paged query results for Query (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const executeQueryStream = genericQueryStreamOp(QuickBooksOperationSpecs.executeQuery)

/**
 * Execute a query via POST (`POST /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const executeQueryPost = genericQueryPostOp(QuickBooksOperationSpecs.executeQueryPost)

/**
 * Create a recurring transaction (`POST /v3/company/{realmId}/recurringtransaction`).
 *
 * @category programs
 */
export const createRecurringTransaction = entityWriteOp(QuickBooksOperationSpecs.createRecurringTransaction)

/**
 * Delete a recurring transaction (`POST /v3/company/{realmId}/recurringtransaction`).
 *
 * @category programs
 */
export const deleteRecurringTransaction = entityWriteOp(QuickBooksOperationSpecs.deleteRecurringTransaction)

/**
 * Query a recurring transaction (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryRecurringTransaction = entityQueryOp({
  spec: QuickBooksOperationSpecs.queryRecurringTransaction,
  queryEntity: "RecurringTransaction"
})

/**
 * Lazily streams paged query results for RecurringTransaction (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryRecurringTransactionStream = entityQueryStreamOp({
  spec: QuickBooksOperationSpecs.queryRecurringTransaction,
  queryEntity: "RecurringTransaction"
})

/**
 * Read a recurring transaction (`GET /v3/company/{realmId}/recurringtransaction/{entityId}`).
 *
 * @category programs
 */
export const readRecurringTransaction = entityReadOp(QuickBooksOperationSpecs.readRecurringTransaction)

/**
 * Create a refund receipt (`POST /v3/company/{realmId}/refundreceipt`).
 *
 * @category programs
 */
export const createRefundReceipt = entityWriteOp(QuickBooksOperationSpecs.createRefundReceipt)

/**
 * Delete a refund receipt (`POST /v3/company/{realmId}/refundreceipt`).
 *
 * @category programs
 */
export const deleteRefundReceipt = entityWriteOp(QuickBooksOperationSpecs.deleteRefundReceipt)

/**
 * Get a refund receipt as PDF (`GET /v3/company/{realmId}/refundreceipt/{entityId}/pdf`).
 *
 * @category programs
 */
export const getRefundReceiptPdf = entityPdfOp(QuickBooksOperationSpecs.getRefundReceiptPdf)

/**
 * Query a refund receipt (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryRefundReceipt = entityQueryOp({
  spec: QuickBooksOperationSpecs.queryRefundReceipt,
  queryEntity: "RefundReceipt"
})

/**
 * Lazily streams paged query results for RefundReceipt (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryRefundReceiptStream = entityQueryStreamOp({
  spec: QuickBooksOperationSpecs.queryRefundReceipt,
  queryEntity: "RefundReceipt"
})

/**
 * Read a refund receipt (`GET /v3/company/{realmId}/refundreceipt/{entityId}`).
 *
 * @category programs
 */
export const readRefundReceipt = entityReadOp(QuickBooksOperationSpecs.readRefundReceipt)

/**
 * Send a refund receipt (`POST /v3/company/{realmId}/refundreceipt/{entityId}/send`).
 *
 * @category programs
 */
export const sendRefundReceipt = entitySendOp(QuickBooksOperationSpecs.sendRefundReceipt)

/**
 * Sparse update a refund receipt (`POST /v3/company/{realmId}/refundreceipt`).
 *
 * @category programs
 */
export const sparseUpdateRefundReceipt = entitySparseUpdateOp(QuickBooksOperationSpecs.sparseUpdateRefundReceipt)

/**
 * Full update a refund receipt (`POST /v3/company/{realmId}/refundreceipt`).
 *
 * @category programs
 */
export const updateRefundReceipt = entityWriteOp(QuickBooksOperationSpecs.updateRefundReceipt)

/**
 * Query a reimburse charge (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryReimburseCharge = entityQueryOp({
  spec: QuickBooksOperationSpecs.queryReimburseCharge,
  queryEntity: "ReimburseCharge"
})

/**
 * Lazily streams paged query results for ReimburseCharge (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryReimburseChargeStream = entityQueryStreamOp({
  spec: QuickBooksOperationSpecs.queryReimburseCharge,
  queryEntity: "ReimburseCharge"
})

/**
 * Read a reimburse charge (`GET /v3/company/{realmId}/reimbursecharge/{entityId}`).
 *
 * @category programs
 */
export const readReimburseCharge = entityReadOp(QuickBooksOperationSpecs.readReimburseCharge)

/**
 * Query SalesByClassSummary report (`GET /v3/company/{realmId}/reports/ClassSales`).
 *
 * @category programs
 */
export const getSalesByClassSummaryReport = reportOp(QuickBooksOperationSpecs.getSalesByClassSummaryReport)

/**
 * Query SalesByCustomer report (`GET /v3/company/{realmId}/reports/CustomerSales`).
 *
 * @category programs
 */
export const getSalesByCustomerReport = reportOp(QuickBooksOperationSpecs.getSalesByCustomerReport)

/**
 * Query SalesByDepartment report (`GET /v3/company/{realmId}/reports/DepartmentSales`).
 *
 * @category programs
 */
export const getSalesByDepartmentReport = reportOp(QuickBooksOperationSpecs.getSalesByDepartmentReport)

/**
 * Query SalesByProduct report (`GET /v3/company/{realmId}/reports/ItemSales`).
 *
 * @category programs
 */
export const getSalesByProductReport = reportOp(QuickBooksOperationSpecs.getSalesByProductReport)

/**
 * Create a salesreceipt (`POST /v3/company/{realmId}/salesreceipt`).
 *
 * @category programs
 */
export const createSalesReceipt = entityWriteOp(QuickBooksOperationSpecs.createSalesReceipt)

/**
 * Delete a salesreceipt (`POST /v3/company/{realmId}/salesreceipt`).
 *
 * @category programs
 */
export const deleteSalesReceipt = entityWriteOp(QuickBooksOperationSpecs.deleteSalesReceipt)

/**
 * Get a salesreceipt as PDF (`GET /v3/company/{realmId}/salesreceipt/{entityId}/pdf`).
 *
 * @category programs
 */
export const getSalesReceiptPdf = entityPdfOp(QuickBooksOperationSpecs.getSalesReceiptPdf)

/**
 * Query a salesreceipt (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const querySalesReceipt = entityQueryOp({
  spec: QuickBooksOperationSpecs.querySalesReceipt,
  queryEntity: "SalesReceipt"
})

/**
 * Lazily streams paged query results for SalesReceipt (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const querySalesReceiptStream = entityQueryStreamOp({
  spec: QuickBooksOperationSpecs.querySalesReceipt,
  queryEntity: "SalesReceipt"
})

/**
 * Read a salesreceipt (`GET /v3/company/{realmId}/salesreceipt/{entityId}`).
 *
 * @category programs
 */
export const readSalesReceipt = entityReadOp(QuickBooksOperationSpecs.readSalesReceipt)

/**
 * Send a salesreceipt (`POST /v3/company/{realmId}/salesreceipt/{entityId}/send`).
 *
 * @category programs
 */
export const sendSalesReceipt = entitySendOp(QuickBooksOperationSpecs.sendSalesReceipt)

/**
 * Sparse update a salesreceipt (`POST /v3/company/{realmId}/salesreceipt`).
 *
 * @category programs
 */
export const sparseUpdateSalesReceipt = entitySparseUpdateOp(QuickBooksOperationSpecs.sparseUpdateSalesReceipt)

/**
 * Full update a salesreceipt (`POST /v3/company/{realmId}/salesreceipt`).
 *
 * @category programs
 */
export const updateSalesReceipt = entityWriteOp(QuickBooksOperationSpecs.updateSalesReceipt)

/**
 * Void a salesreceipt (`POST /v3/company/{realmId}/salesreceipt`).
 *
 * @category programs
 */
export const voidSalesReceipt = entityWriteOp(QuickBooksOperationSpecs.voidSalesReceipt)

/**
 * Create a taxagency (`POST /v3/company/{realmId}/taxagency`).
 *
 * @category programs
 */
export const createTaxAgency = entityWriteOp(QuickBooksOperationSpecs.createTaxAgency)

/**
 * Query a taxagency (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryTaxAgency = entityQueryOp({ spec: QuickBooksOperationSpecs.queryTaxAgency, queryEntity: "TaxAgency" })

/**
 * Lazily streams paged query results for TaxAgency (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryTaxAgencyStream = entityQueryStreamOp({
  spec: QuickBooksOperationSpecs.queryTaxAgency,
  queryEntity: "TaxAgency"
})

/**
 * Read a taxagency (`GET /v3/company/{realmId}/taxagency/{entityId}`).
 *
 * @category programs
 */
export const readTaxAgency = entityReadOp(QuickBooksOperationSpecs.readTaxAgency)

/**
 * Read a taxclassification by ID (`GET /v3/company/{realmId}/taxclassification/{entityId}`).
 *
 * @category programs
 */
export const readTaxClassification = entityReadOp(QuickBooksOperationSpecs.readTaxClassification)

/**
 * Read all taxclassifications (`GET /v3/company/{realmId}/taxclassification`).
 *
 * @category programs
 */
export const readAllTaxClassifications = queryNoArgOp(QuickBooksOperationSpecs.readAllTaxClassifications)

/**
 * Read taxclassifications by level (`GET /v3/company/{realmId}/taxclassification`).
 *
 * @category programs
 */
export const readTaxClassificationsByLevel = taxClassificationLevelOp(
  QuickBooksOperationSpecs.readTaxClassificationsByLevel
)

/**
 * Read a taxclassification by Parent ID (`GET /v3/company/{realmId}/taxclassification/{parentId}/children`).
 *
 * @category programs
 */
export const readTaxClassificationChildren = taxClassificationChildrenOp(
  QuickBooksOperationSpecs.readTaxClassificationChildren
)

/**
 * Query a taxcode (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryTaxCode = entityQueryOp({ spec: QuickBooksOperationSpecs.queryTaxCode, queryEntity: "TaxCode" })

/**
 * Lazily streams paged query results for TaxCode (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryTaxCodeStream = entityQueryStreamOp({
  spec: QuickBooksOperationSpecs.queryTaxCode,
  queryEntity: "TaxCode"
})

/**
 * Read a taxcode (`GET /v3/company/{realmId}/taxcode/{entityId}`).
 *
 * @category programs
 */
export const readTaxCode = entityReadOp(QuickBooksOperationSpecs.readTaxCode)

/**
 * Query taxpayment (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryTaxPayment = entityQueryOp({
  spec: QuickBooksOperationSpecs.queryTaxPayment,
  queryEntity: "TaxPayment"
})

/**
 * Lazily streams paged query results for TaxPayment (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryTaxPaymentStream = entityQueryStreamOp({
  spec: QuickBooksOperationSpecs.queryTaxPayment,
  queryEntity: "TaxPayment"
})

/**
 * Read taxpayment (`GET /v3/company/{realmId}/taxpayment/{entityId}`).
 *
 * @category programs
 */
export const readTaxPayment = entityReadOp(QuickBooksOperationSpecs.readTaxPayment)

/**
 * Query a taxrate (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryTaxRate = entityQueryOp({ spec: QuickBooksOperationSpecs.queryTaxRate, queryEntity: "TaxRate" })

/**
 * Lazily streams paged query results for TaxRate (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryTaxRateStream = entityQueryStreamOp({
  spec: QuickBooksOperationSpecs.queryTaxRate,
  queryEntity: "TaxRate"
})

/**
 * Read a taxrate (`GET /v3/company/{realmId}/taxrate/{entityId}`).
 *
 * @category programs
 */
export const readTaxRate = entityReadOp(QuickBooksOperationSpecs.readTaxRate)

/**
 * Create a taxservice (`POST /v3/company/{realmId}/taxservice/taxcode`).
 *
 * @category programs
 */
export const createTaxService = entityWriteOp(QuickBooksOperationSpecs.createTaxService)

/**
 * Query TaxSummary report (`GET /v3/company/{realmId}/reports/TaxSummary`).
 *
 * @category programs
 */
export const getTaxSummaryReport = reportOp(QuickBooksOperationSpecs.getTaxSummaryReport)

/**
 * Create a term (`POST /v3/company/{realmId}/term`).
 *
 * @category programs
 */
export const createTerm = entityWriteOp(QuickBooksOperationSpecs.createTerm)

/**
 * Query a term (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryTerm = entityQueryOp({ spec: QuickBooksOperationSpecs.queryTerm, queryEntity: "Term" })

/**
 * Lazily streams paged query results for Term (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryTermStream = entityQueryStreamOp({ spec: QuickBooksOperationSpecs.queryTerm, queryEntity: "Term" })

/**
 * Read a term (`GET /v3/company/{realmId}/term/{entityId}`).
 *
 * @category programs
 */
export const readTerm = entityReadOp(QuickBooksOperationSpecs.readTerm)

/**
 * Full update a term (`POST /v3/company/{realmId}/term`).
 *
 * @category programs
 */
export const updateTerm = entityWriteOp(QuickBooksOperationSpecs.updateTerm)

/**
 * Create a timeactivity object (`POST /v3/company/{realmId}/timeactivity`).
 *
 * @category programs
 */
export const createTimeActivity = entityWriteOp(QuickBooksOperationSpecs.createTimeActivity)

/**
 * Delete a timeactivity object (`POST /v3/company/{realmId}/timeactivity`).
 *
 * @category programs
 */
export const deleteTimeActivity = entityWriteOp(QuickBooksOperationSpecs.deleteTimeActivity)

/**
 * Query a timeactivity object (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryTimeActivity = entityQueryOp({
  spec: QuickBooksOperationSpecs.queryTimeActivity,
  queryEntity: "TimeActivity"
})

/**
 * Lazily streams paged query results for TimeActivity (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryTimeActivityStream = entityQueryStreamOp({
  spec: QuickBooksOperationSpecs.queryTimeActivity,
  queryEntity: "TimeActivity"
})

/**
 * Read a timeactivity object (`GET /v3/company/{realmId}/timeactivity/{entityId}`).
 *
 * @category programs
 */
export const readTimeActivity = entityReadOp(QuickBooksOperationSpecs.readTimeActivity)

/**
 * Full update a timeactivity object (`POST /v3/company/{realmId}/timeactivity`).
 *
 * @category programs
 */
export const updateTimeActivity = entityWriteOp(QuickBooksOperationSpecs.updateTimeActivity)

/**
 * Query TransactionList report (`GET /v3/company/{realmId}/reports/TransactionList`).
 *
 * @category programs
 */
export const getTransactionListReport = reportOp(QuickBooksOperationSpecs.getTransactionListReport)

/**
 * Query TransactionListByCustomer report (`GET /v3/company/{realmId}/reports/TransactionListByCustomer`).
 *
 * @category programs
 */
export const getTransactionListByCustomerReport = reportOp(QuickBooksOperationSpecs.getTransactionListByCustomerReport)

/**
 * Query TransactionListByVendor report (`GET /v3/company/{realmId}/reports/TransactionListByVendor`).
 *
 * @category programs
 */
export const getTransactionListByVendorReport = reportOp(QuickBooksOperationSpecs.getTransactionListByVendorReport)

/**
 * Query TransactionListWithSplits report (`GET /v3/company/{realmId}/reports/TransactionListWithSplits`).
 *
 * @category programs
 */
export const getTransactionListWithSplitsReport = reportOp(QuickBooksOperationSpecs.getTransactionListWithSplitsReport)

/**
 * Create an transfer (`POST /v3/company/{realmId}/transfer`).
 *
 * @category programs
 */
export const createTransfer = entityWriteOp(QuickBooksOperationSpecs.createTransfer)

/**
 * Delete an transfer (`POST /v3/company/{realmId}/transfer`).
 *
 * @category programs
 */
export const deleteTransfer = entityWriteOp(QuickBooksOperationSpecs.deleteTransfer)

/**
 * Query an transfer (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryTransfer = entityQueryOp({ spec: QuickBooksOperationSpecs.queryTransfer, queryEntity: "Transfer" })

/**
 * Lazily streams paged query results for Transfer (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryTransferStream = entityQueryStreamOp({
  spec: QuickBooksOperationSpecs.queryTransfer,
  queryEntity: "Transfer"
})

/**
 * Read an transfer (`GET /v3/company/{realmId}/transfer/{entityId}`).
 *
 * @category programs
 */
export const readTransfer = entityReadOp(QuickBooksOperationSpecs.readTransfer)

/**
 * Sparse update an transfer (`POST /v3/company/{realmId}/transfer`).
 *
 * @category programs
 */
export const sparseUpdateTransfer = entitySparseUpdateOp(QuickBooksOperationSpecs.sparseUpdateTransfer)

/**
 * Full update an transfer (`POST /v3/company/{realmId}/transfer`).
 *
 * @category programs
 */
export const updateTransfer = entityWriteOp(QuickBooksOperationSpecs.updateTransfer)

/**
 * Query TrialBalance report (`GET /v3/company/{realmId}/reports/TrialBalance`).
 *
 * @category programs
 */
export const getTrialBalanceReport = reportOp(QuickBooksOperationSpecs.getTrialBalanceReport)

/**
 * Query TrialBalanceFR report (FR locale) (`GET /v3/company/{realmId}/reports/TrialBalanceFR`).
 *
 * @category programs
 */
export const getTrialBalanceFrReport = reportOp(QuickBooksOperationSpecs.getTrialBalanceFrReport)

/**
 * Create a vendor (`POST /v3/company/{realmId}/vendor`).
 *
 * @category programs
 */
export const createVendor = entityWriteOp(QuickBooksOperationSpecs.createVendor)

/**
 * Query a vendor (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryVendor = entityQueryOp({ spec: QuickBooksOperationSpecs.queryVendor, queryEntity: "Vendor" })

/**
 * Lazily streams paged query results for Vendor (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryVendorStream = entityQueryStreamOp({
  spec: QuickBooksOperationSpecs.queryVendor,
  queryEntity: "Vendor"
})

/**
 * Read a vendor (`GET /v3/company/{realmId}/vendor/{entityId}`).
 *
 * @category programs
 */
export const readVendor = entityReadOp(QuickBooksOperationSpecs.readVendor)

/**
 * Full update a vendor (`POST /v3/company/{realmId}/vendor`).
 *
 * @category programs
 */
export const updateVendor = entityWriteOp(QuickBooksOperationSpecs.updateVendor)

/**
 * Query VendorBalance report (`GET /v3/company/{realmId}/reports/VendorBalance`).
 *
 * @category programs
 */
export const getVendorBalanceReport = reportOp(QuickBooksOperationSpecs.getVendorBalanceReport)

/**
 * Query VendorBalanceDetail report (`GET /v3/company/{realmId}/reports/VendorBalanceDetail`).
 *
 * @category programs
 */
export const getVendorBalanceDetailReport = reportOp(QuickBooksOperationSpecs.getVendorBalanceDetailReport)

/**
 * Create a vendorcredit (`POST /v3/company/{realmId}/vendorcredit`).
 *
 * @category programs
 */
export const createVendorCredit = entityWriteOp(QuickBooksOperationSpecs.createVendorCredit)

/**
 * Delete a vendorcredit (`POST /v3/company/{realmId}/vendorcredit`).
 *
 * @category programs
 */
export const deleteVendorCredit = entityWriteOp(QuickBooksOperationSpecs.deleteVendorCredit)

/**
 * Query a vendorcredit (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryVendorCredit = entityQueryOp({
  spec: QuickBooksOperationSpecs.queryVendorCredit,
  queryEntity: "VendorCredit"
})

/**
 * Lazily streams paged query results for VendorCredit (`GET /v3/company/{realmId}/query`).
 *
 * @category programs
 */
export const queryVendorCreditStream = entityQueryStreamOp({
  spec: QuickBooksOperationSpecs.queryVendorCredit,
  queryEntity: "VendorCredit"
})

/**
 * Read a vendorcredit (`GET /v3/company/{realmId}/vendorcredit/{entityId}`).
 *
 * @category programs
 */
export const readVendorCredit = entityReadOp(QuickBooksOperationSpecs.readVendorCredit)

/**
 * Full update a vendorcredit (`POST /v3/company/{realmId}/vendorcredit`).
 *
 * @category programs
 */
export const updateVendorCredit = entityWriteOp(QuickBooksOperationSpecs.updateVendorCredit)

/**
 * Query VendorExpenses report (`GET /v3/company/{realmId}/reports/VendorExpenses`).
 *
 * @category programs
 */
export const getVendorExpensesReport = reportOp(QuickBooksOperationSpecs.getVendorExpensesReport)
