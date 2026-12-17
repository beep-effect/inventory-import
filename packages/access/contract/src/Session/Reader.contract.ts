/**
 * {@link ReaderMiddleware} supplies each HttpApi handler with the request's {@link ReaderLocale}.
 *
 * @packageDocumentation
 */

import * as HttpApiMiddleware from "effect/http-api/HttpApiMiddleware"

import type { ReaderLocale } from "@beep/locale/ReaderLocale"

import { StorageUnavailable } from "@inventory/kernel/Storage"

import { $I } from "../internal/identity.ts"

/**
 * Provides the request's language and time zone as {@link ReaderLocale} before the handler runs.
 * A failed storage lookup returns {@link StorageUnavailable}.
 *
 * @category services
 */
export class ReaderMiddleware extends HttpApiMiddleware.Service<
  ReaderMiddleware,
  { readonly provides: ReaderLocale; readonly requires: never }
>()($I.id("ReaderMiddleware"), { error: StorageUnavailable }) {}
