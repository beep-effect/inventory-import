/**
 * The reader supplied to each HttpApi handler.
 *
 * @packageDocumentation
 */

import * as HttpApiMiddleware from "effect/http-api/HttpApiMiddleware"

import type { ReaderLocale } from "@beep/locale/ReaderLocale"

import { StorageUnavailable } from "@inventory/kernel/Storage"

import { $AccessContractId } from "../internal/identity.ts"

const $I = $AccessContractId.create("Session/Reader")

/** Resolves the request's language and time zone before its handler runs. */
export class ReaderMiddleware extends HttpApiMiddleware.Service<
  ReaderMiddleware,
  { readonly provides: ReaderLocale; readonly requires: never }
>()($I`ReaderMiddleware`, { error: StorageUnavailable }) {}
