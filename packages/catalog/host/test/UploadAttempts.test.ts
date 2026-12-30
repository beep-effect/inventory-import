/**
 * The shared tests of the store of upload attempts, over its twin in memory. `Uploads.slow.test.ts` runs them on D1.
 *
 * @packageDocumentation
 */

import { layer } from "@effect/vitest"

import { UploadAttemptsMemory } from "@inventory/catalog-domain/Delivery/UploadAttempts.memory"

import { uploadAttemptsContract } from "./support/uploadAttemptsContract.ts"

layer(UploadAttemptsMemory)("upload attempts in memory", uploadAttemptsContract)
