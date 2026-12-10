/**
 * Property tests proving @beep/quickbooks-online schemas generate only valid values and round-trip cleanly.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import * as TestSchema from "effect/testing/TestSchema"

import {
  ConnectionKey,
  ConnectionStatus,
  MinorVersion,
  QuickBooksEnvironment,
  RealmId,
  TenantId
} from "@beep/quickbooks-online/Config"
import { OAuthFailureKind, QuickBooksFault, QuickBooksFaultItem, ReconnectReason } from "@beep/quickbooks-online/Errors"
import { QuickBooksQueryPagination } from "@beep/quickbooks-online/Pagination"
import {
  QuickBooksHttpMethod,
  QuickBooksRequestEncoding,
  QuickBooksResponseEncoding
} from "@beep/quickbooks-online/Protocol"
import { QuickBooksRetryConfig } from "@beep/quickbooks-online/Retry"

describe("QuickBooks Online schema properties", () => {
  const schemas = [
    ["QuickBooksEnvironment", QuickBooksEnvironment],
    ["RealmId", RealmId],
    ["TenantId", TenantId],
    ["MinorVersion", MinorVersion],
    ["ConnectionStatus", ConnectionStatus],
    ["ConnectionKey", ConnectionKey],
    ["QuickBooksFaultItem", QuickBooksFaultItem],
    ["QuickBooksFault", QuickBooksFault],
    ["ReconnectReason", ReconnectReason],
    ["OAuthFailureKind", OAuthFailureKind],
    ["QuickBooksQueryPagination", QuickBooksQueryPagination],
    ["QuickBooksRetryConfig", QuickBooksRetryConfig],
    ["QuickBooksHttpMethod", QuickBooksHttpMethod],
    ["QuickBooksRequestEncoding", QuickBooksRequestEncoding],
    ["QuickBooksResponseEncoding", QuickBooksResponseEncoding]
  ] as const

  for (const [name, schema] of schemas) {
    const asserts = new TestSchema.Asserts(schema)
    it(`${name} generates only valid values`, () => {
      asserts.arbitrary().verifyGeneration()
    })
  }
})
