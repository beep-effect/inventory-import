/**
 * Public domain entry points follow the domain kinds in Kinds.schema.ts.
 *
 * @packageDocumentation
 */

import { globSync } from "node:fs"

import { expect, it } from "@effect/vitest"

import manifest from "../package.json" with { type: "json" }

it("1. opens each declared public domain kind and keeps implementation files private", () => {
  const publicKinds = [
    "aggregate",
    "api",
    "command",
    "context",
    "event",
    "memory",
    "middleware",
    "model",
    "port",
    "rejection",
    "rules",
    "state",
    "value",
    "view"
  ]
  const files = globSync("**/*.ts", { cwd: new URL("../src/", import.meta.url) })
  const entries = publicKinds
    .filter((kind) => files.some((file) => file.endsWith(`.${kind}.ts`)))
    .map((kind) => [`./*.${kind}`, `./src/*.${kind}.ts`])
  expect(manifest.exports).toEqual({
    "./package.json": "./package.json",
    ...Object.fromEntries(entries),
    "./internal/*": null
  })
  expect(manifest.exports).not.toHaveProperty(["./*.query"])
  expect(manifest.exports).not.toHaveProperty(["./*.projection"])
})
