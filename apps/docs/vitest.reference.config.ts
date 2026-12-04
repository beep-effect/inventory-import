/**
 * Hosted checks for the generated static reference.
 *
 * @packageDocumentation
 */

import { defineConfig } from "vitest/config"

export default defineConfig({ test: { include: ["test/Reference.hosted.test.ts"], testTimeout: 120_000 } })
