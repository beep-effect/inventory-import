/**
 * The reader supplied to each HttpApi handler.
 *
 * @packageDocumentation
 */

import * as HttpApiMiddleware from "effect/http-api/HttpApiMiddleware"

import type { ReaderLocale } from "@beep/locale/ReaderLocale"

import { StorageUnavailable } from "@inventory/kernel/Storage"

import { $I } from "../internal/identity.ts"

/**
 * Resolves the request's language and time zone before its handler runs.
 *
 * @category services
 */
export class ReaderMiddleware extends HttpApiMiddleware.Service<
  ReaderMiddleware,
  { readonly provides: ReaderLocale; readonly requires: never }
>()($I.id("ReaderMiddleware"), { error: StorageUnavailable }) {}
