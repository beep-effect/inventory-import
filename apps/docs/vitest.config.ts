/**
 * Fast tests for the reference's model projection.
 *
 * @packageDocumentation
 */

import { defineConfig } from "vitest/config"

import { limits } from "../../vitest.shared.ts"

export default defineConfig({ test: { ...limits, include: ["test/Reference.test.ts"] } })
