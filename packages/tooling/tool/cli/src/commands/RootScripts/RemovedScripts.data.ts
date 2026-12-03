/**
 * The 97 root scripts that go in goals/root-scripts' step 8, each with the line that runs its command from the root,
 * read from the table of the root's scripts in `docs/commands.md` at the step's start (each row says the command its
 * line runs). `preview` is not among them: `start` takes its place in that step. The list is a record of what each
 * name ran, kept after the names leave `package.json`, for `scripts rewrite` and the Bash hook's answer.
 *
 * @packageDocumentation
 */

import { RemovedScript } from "./RootScripts.schema.ts"

/**
 * The root scripts that go, by name.
 *
 * @category data
 */
export const removedScripts: ReadonlyArray<RemovedScript> = [
  RemovedScript.make({ name: "alchemy:check", command: "bun run beep vendor alchemy check", passesDashes: false }),
  RemovedScript.make({ name: "alchemy:repin", command: "bun run beep vendor alchemy repin", passesDashes: false }),
  RemovedScript.make({ name: "assertions:check", command: "bun run beep laws assertions", passesDashes: false }),
  RemovedScript.make({ name: "atom-builds:check", command: "bun run beep laws atom-builds", passesDashes: false }),
  RemovedScript.make({ name: "atom-names:check", command: "bun run beep laws atom-names", passesDashes: false }),
  RemovedScript.make({ name: "auth:schema", command: "bun run beep app auth schema", passesDashes: false }),
  RemovedScript.make({ name: "block-files:check", command: "bun run beep laws block-files", passesDashes: false }),
  RemovedScript.make({ name: "boundaries:check", command: "bun run beep laws boundaries", passesDashes: false }),
  RemovedScript.make({ name: "cause-string:check", command: "bun run beep laws cause-string", passesDashes: false }),
  RemovedScript.make({ name: "ceilings:check", command: "bun run beep quality ceilings", passesDashes: false }),
  RemovedScript.make({ name: "check:ci", command: "bun run beep check run --tier ci", passesDashes: true }),
  RemovedScript.make({ name: "collections:check", command: "bun run beep laws collections", passesDashes: false }),
  RemovedScript.make({
    name: "component-names:check",
    command: "bun run beep laws component-names",
    passesDashes: false
  }),
  RemovedScript.make({ name: "config-sync:check", command: "bun run beep config-sync --check", passesDashes: false }),
  RemovedScript.make({ name: "configs:check", command: "bun run beep laws configs", passesDashes: false }),
  RemovedScript.make({
    name: "conflict-markers:check",
    command: "bun run beep laws conflict-markers",
    passesDashes: false
  }),
  RemovedScript.make({ name: "defaults:check", command: "bun run beep laws defaults", passesDashes: false }),
  RemovedScript.make({ name: "deprecated:check", command: "bun run beep laws deprecated-apis", passesDashes: false }),
  RemovedScript.make({ name: "deps:lint", command: "bun run beep deps lint", passesDashes: false }),
  RemovedScript.make({ name: "deps:outdated", command: "bun run beep deps outdated", passesDashes: false }),
  RemovedScript.make({ name: "deps:update", command: "bun run beep deps update", passesDashes: false }),
  RemovedScript.make({ name: "dev:alchemy", command: "bun run beep infra dev", passesDashes: false }),
  RemovedScript.make({ name: "diagnostics:check", command: "bun run beep laws diagnostics", passesDashes: false }),
  RemovedScript.make({ name: "die:check", command: "bun run beep laws die", passesDashes: false }),
  RemovedScript.make({ name: "docs:check", command: "bun run beep docs check", passesDashes: false }),
  RemovedScript.make({ name: "dual:check", command: "bun run beep laws dual", passesDashes: false }),
  RemovedScript.make({ name: "empty-checks:check", command: "bun run beep laws empty-checks", passesDashes: false }),
  RemovedScript.make({ name: "event-props:check", command: "bun run beep laws event-props", passesDashes: false }),
  RemovedScript.make({
    name: "fallow-projects:check",
    command: "bun run beep laws fallow-projects",
    passesDashes: false
  }),
  RemovedScript.make({ name: "fast-refresh:check", command: "bun run beep laws fast-refresh", passesDashes: false }),
  RemovedScript.make({ name: "fn-return:check", command: "bun run beep laws fn-return", passesDashes: false }),
  RemovedScript.make({ name: "format:check", command: "bun run beep laws format", passesDashes: false }),
  RemovedScript.make({ name: "imports:check", command: "bun run beep laws imports", passesDashes: false }),
  RemovedScript.make({ name: "imports:fix", command: "bun run beep laws imports --write", passesDashes: false }),
  RemovedScript.make({ name: "keys:check", command: "bun run beep laws keys", passesDashes: false }),
  RemovedScript.make({
    name: "literal-aliases:check",
    command: "bun run beep laws literal-aliases",
    passesDashes: false
  }),
  RemovedScript.make({ name: "lockfile:check", command: "bun run beep deps lockfile", passesDashes: false }),
  RemovedScript.make({ name: "loggers:check", command: "bun run beep laws loggers", passesDashes: false }),
  RemovedScript.make({ name: "metrics:check", command: "bun run beep laws metrics", passesDashes: false }),
  RemovedScript.make({ name: "model-inputs:check", command: "bun run beep laws model-inputs", passesDashes: false }),
  RemovedScript.make({
    name: "module-folders:check",
    command: "bun run beep laws module-folders",
    passesDashes: false
  }),
  RemovedScript.make({
    name: "module-headers:check",
    command: "bun run beep laws module-headers",
    passesDashes: false
  }),
  RemovedScript.make({ name: "native-arrays:check", command: "bun run beep laws native-arrays", passesDashes: false }),
  RemovedScript.make({
    name: "ontology-terms:check",
    command: "bun run beep laws ontology-terms",
    passesDashes: false
  }),
  RemovedScript.make({ name: "ontology:write", command: "bun run beep ontology write", passesDashes: false }),
  RemovedScript.make({
    name: "opaque-structs:check",
    command: "bun run beep laws opaque-structs",
    passesDashes: false
  }),
  RemovedScript.make({
    name: "option-identity:check",
    command: "bun run beep laws option-identity",
    passesDashes: false
  }),
  RemovedScript.make({ name: "or-die:check", command: "bun run beep laws or-die", passesDashes: false }),
  RemovedScript.make({ name: "patches:check", command: "bun run beep patches check", passesDashes: false }),
  RemovedScript.make({ name: "patches:installed", command: "bun run beep patches installed", passesDashes: false }),
  RemovedScript.make({ name: "patches:prove", command: "bun run beep patches prove", passesDashes: false }),
  RemovedScript.make({ name: "pattern-keys:check", command: "bun run beep laws pattern-keys", passesDashes: false }),
  RemovedScript.make({ name: "private-paths:check", command: "bun run beep laws private-paths", passesDashes: false }),
  RemovedScript.make({ name: "promises:check", command: "bun run beep laws promises", passesDashes: false }),
  RemovedScript.make({ name: "proofs", command: "bun run beep check proofs", passesDashes: false }),
  RemovedScript.make({ name: "proofs:nightly", command: "bun run beep check proofs --nightly", passesDashes: false }),
  RemovedScript.make({ name: "props-types:check", command: "bun run beep laws props-types", passesDashes: false }),
  RemovedScript.make({ name: "readonly:check", command: "bun run beep laws readonly", passesDashes: false }),
  RemovedScript.make({ name: "refs:check", command: "bun run beep laws ref-callbacks", passesDashes: false }),
  RemovedScript.make({
    name: "registry-order:check",
    command: "bun run beep laws registry-order",
    passesDashes: false
  }),
  RemovedScript.make({ name: "release", command: "bun run beep release cut", passesDashes: false }),
  RemovedScript.make({ name: "reporting:check", command: "bun run beep laws reporting", passesDashes: false }),
  RemovedScript.make({ name: "runs:check", command: "bun run beep laws runs", passesDashes: false }),
  RemovedScript.make({ name: "schema-types:check", command: "bun run beep laws schema-types", passesDashes: false }),
  RemovedScript.make({ name: "scopes:check", command: "bun run beep laws scopes", passesDashes: false }),
  RemovedScript.make({ name: "scratch:check", command: "bun run beep scratch check", passesDashes: false }),
  RemovedScript.make({ name: "scratch:drop", command: "bun run beep scratch drop", passesDashes: false }),
  RemovedScript.make({ name: "scratch:graduate", command: "bun run beep scratch graduate", passesDashes: false }),
  RemovedScript.make({ name: "scratch:list", command: "bun run beep scratch list", passesDashes: false }),
  RemovedScript.make({ name: "scratch:new", command: "bun run beep scratch new", passesDashes: false }),
  RemovedScript.make({ name: "scratch:serve", command: "bun run beep scratch serve", passesDashes: false }),
  RemovedScript.make({ name: "scratch:test", command: "bun run beep scratch test", passesDashes: false }),
  RemovedScript.make({ name: "screens:check", command: "bun run beep laws screens", passesDashes: false }),
  RemovedScript.make({ name: "scripts:check", command: "bun run beep laws scripts", passesDashes: false }),
  RemovedScript.make({ name: "service-shape:check", command: "bun run beep laws service-shape", passesDashes: false }),
  RemovedScript.make({ name: "silenced:check", command: "bun run beep laws silenced", passesDashes: false }),
  RemovedScript.make({ name: "sort-imports:check", command: "bun run beep laws sort-imports", passesDashes: false }),
  RemovedScript.make({
    name: "sort-imports:fix",
    command: "bun run beep laws sort-imports --fix",
    passesDashes: false
  }),
  RemovedScript.make({ name: "span-keys:check", command: "bun run beep laws span-keys", passesDashes: false }),
  RemovedScript.make({ name: "squash:check", command: "bun run beep laws squash", passesDashes: false }),
  RemovedScript.make({ name: "swallow:check", command: "bun run beep laws swallow", passesDashes: false }),
  RemovedScript.make({ name: "tags:check", command: "bun run beep laws tags", passesDashes: false }),
  RemovedScript.make({ name: "telemetry", command: "bun run beep app telemetry up", passesDashes: false }),
  RemovedScript.make({ name: "telemetry:down", command: "bun run beep app telemetry down", passesDashes: false }),
  RemovedScript.make({ name: "test-asserts:check", command: "bun run beep laws test-asserts", passesDashes: false }),
  RemovedScript.make({ name: "test-bodies:check", command: "bun run beep laws test-bodies", passesDashes: false }),
  RemovedScript.make({ name: "throw:check", command: "bun run beep laws throw", passesDashes: false }),
  RemovedScript.make({
    name: "tracked-ignored:check",
    command: "bun run beep laws tracked-ignored",
    passesDashes: false
  }),
  RemovedScript.make({ name: "try:check", command: "bun run beep laws try", passesDashes: false }),
  RemovedScript.make({ name: "type-imports:check", command: "bun run beep laws type-imports", passesDashes: false }),
  RemovedScript.make({
    name: "type-imports:fix",
    command: "bun run beep laws type-imports --fix",
    passesDashes: false
  }),
  RemovedScript.make({ name: "typecheck", command: "bun run beep check types", passesDashes: false }),
  RemovedScript.make({ name: "unchecked:check", command: "bun run beep laws unchecked", passesDashes: false }),
  RemovedScript.make({ name: "unions:check", command: "bun run beep laws unions", passesDashes: false }),
  RemovedScript.make({ name: "vendor:check", command: "bun run beep vendor check", passesDashes: false }),
  RemovedScript.make({ name: "waits:check", command: "bun run beep laws waits", passesDashes: false }),
  RemovedScript.make({ name: "words:check", command: "bun run beep laws words", passesDashes: false })
]
