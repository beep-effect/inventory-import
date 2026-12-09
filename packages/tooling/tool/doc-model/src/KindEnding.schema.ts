/**
 * File endings shared by the source registry and the API reference.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./internal/identity.ts"

/**
 * An ending the registry of kinds knows, one for each of its records
 *
 * **Details**
 *
 * The endings the registry knows, one for each record of `kinds`: the type-check refuses an ending listed here with no
 * record, and a record whose ending is not listed.
 *
 * @category models
 */
// literal-case: each is a file ending (`X.command.ts`) and a package.json exports key (`./*.command`)
export const KindEnding = LiteralKit([
  "id",
  "value",
  "schema",
  "read",
  "payload",
  "catalog",
  "contract",
  "rejection",
  "command",
  "event",
  "state",
  "transition",
  "union",
  "sealed",
  "rules",
  "aggregate",
  "decision",
  "reference",
  "context",
  "model",
  "middleware",
  "api",
  "view",
  "query",
  "stream",
  "projection",
  "policy",
  "saga",
  "rewrite",
  "compaction",
  "external",
  "port",
  "ports",
  "handler",
  "handlers",
  "memory",
  "adapter",
  "http",
  "test-layer",
  "host",
  "cron",
  "singleton",
  "cli",
  "toolkit",
  "mcp",
  "route",
  "config",
  "table",
  "relations",
  "screen",
  "atoms",
  "runtime",
  "form",
  "service",
  "errors",
  "layer",
  "main",
  "stack",
  "data",
  "vocab",
  "metrics",
  "component",
  "hook",
  "browser",
  "check",
  "task",
  "fixture"
]).pipe(
  $I.annotate("KindEnding", {
    description: "An ending the registry of kinds knows, one for each of its records"
  })
)

export type KindEnding = typeof KindEnding.Type

export declare namespace KindEnding {
  /**
   * The literal suffixes used to classify source files.
   *
   * @category models
   */
  export type Encoded =
    | "id"
    | "value"
    | "schema"
    | "read"
    | "payload"
    | "catalog"
    | "contract"
    | "rejection"
    | "command"
    | "event"
    | "state"
    | "transition"
    | "union"
    | "sealed"
    | "rules"
    | "aggregate"
    | "decision"
    | "reference"
    | "context"
    | "model"
    | "middleware"
    | "api"
    | "view"
    | "query"
    | "stream"
    | "projection"
    | "policy"
    | "saga"
    | "rewrite"
    | "compaction"
    | "external"
    | "port"
    | "ports"
    | "handler"
    | "handlers"
    | "memory"
    | "adapter"
    | "http"
    | "test-layer"
    | "host"
    | "cron"
    | "singleton"
    | "cli"
    | "toolkit"
    | "mcp"
    | "route"
    | "config"
    | "table"
    | "relations"
    | "screen"
    | "atoms"
    | "runtime"
    | "form"
    | "service"
    | "errors"
    | "layer"
    | "main"
    | "stack"
    | "data"
    | "vocab"
    | "metrics"
    | "component"
    | "hook"
    | "browser"
    | "check"
    | "task"
    | "fixture"
}
