/**
 * Hosted checks for the generated static reference.
 *
 * @packageDocumentation
 */

import { defineConfig } from "vitest/config"

import { slowLimits } from "../../vitest.shared.ts"

export default defineConfig({ test: { ...slowLimits, include: ["test/Reference.hosted.test.ts"] } })
