/**
 * The service that supplies item samples to the table.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"

import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"

import { $I } from "../internal/identity.ts"

/** The decoded ready rows of each sample, in source order. */
export interface SampleItemsShape {
  readonly Messy: ReadonlyArray<StoredItem>
  readonly Clean: ReadonlyArray<StoredItem>
}

/** Holds the ready rows for the table's two sample files. */
export class SampleItems extends Context.Service<SampleItems, SampleItemsShape>()($I.id("SampleItems")) {}
