# Always / Never — Core Modeling (Examples 1-9)


Loaded on demand from `effect-first-development/SKILL.md`. Repository laws win on conflict.

## Table of Contents

- [1) Absence handling](#1-absence-handling)
- [2) Typed error boundary](#2-typed-error-boundary)
- [3) Schema naming + annotation](#3-schema-naming--annotation)
- [4) Type checks](#4-type-checks)
- [4b) Schema-backed guards + internal modeling](#4b-schema-backed-guards--internal-modeling)
- [5) Match over switch](#5-match-over-switch)
- [6) Tagged unions and exhaustive branching](#6-tagged-unions-and-exhaustive-branching)
- [7) Service identity via package composer](#7-service-identity-via-package-composer)
- [8) Discriminated union schemas](#8-discriminated-union-schemas)
- [9) Effect-returning functions](#9-effect-returning-functions)

### 1) Absence handling

```ts
import { pipe } from "effect/Function";
import * as A from "effect/Array"
import * as O from "effect/Option"
declare const users: ReadonlyArray<{ readonly id: string; readonly name: string }>;
declare const id: string;

// NEVER: User | undefined
// const user = users.find((u) => u.id === id)

// ALWAYS: Option<User>
const user = pipe(
  users,
  A.findFirst((u) => u.id === id)
)

const name = pipe(
  user,
  O.map((u) => u.name),
  O.getOrElse(() => "anonymous")
)
```

### 2) Typed error boundary

```ts
import { UnknownValue } from "@beep/schema/Wire"
import * as Effect from "effect/Effect";
import * as S from "effect/Schema"
import { $I } from "./internal/identity.ts"


class JsonParseError extends S.TaggedError<JsonParseError, { readonly brand: unique symbol }>($I.id("JsonParseError"))(
  "JsonParseError",
  { message: S.String, input: S.String },
  { description: "Invalid JSON payload" }
) {}

const parseJson = (raw: string) =>
  UnknownValue.FromJson.decodeEffect(raw).pipe(
    Effect.mapError((cause) => new JsonParseError({ message: cause.message, input: raw }))
  )
```

### 3) Schema naming + annotation

```ts
import { $I } from "./internal/identity.ts"
import * as S from "effect/Schema"


// NEVER: export const UserSchema = S.Struct(...)
// NEVER: export interface User { readonly id: string; readonly name: string }
// NEVER: an unbranded schema class (`S.Class<User>(...)`, `S.Opaque<User>()(...)`).
// NEVER: S.Class for plain data; it rejects structurally valid plain objects.
// ALWAYS: branded S.Opaque over an annotated S.Struct for plain data.
export class User extends S.Opaque<User, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String,
    name: S.String
  }).pipe($I.annotate("User", {
    description: "Application user payload."
  }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(User)
}

const user = User.make({ id: "u-1", name: "Ada" })
```

### 4) Type checks

```ts
import * as P from "effect/Predicate"
declare const value: unknown;

// NEVER: typeof value === "string"
// ALWAYS:
const isStringValue = P.isString(value)
```

### 4b) Schema-backed guards + internal modeling

```ts
import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"
import { $I } from "./internal/identity.ts"
import * as Match from "effect/Match";
import { pipe } from "effect/Function";
import * as F from "effect/Function"
import * as A from "effect/Array"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Str from "effect/String"


const TopicKind = LiteralKit(["plain", "scoped"])

const ContainsScopeSeparator = S.String.check(
  S.isIncluding(":", {
    title: "Contains Scope Separator",
    description: "A string that contains `:`.",
    message: "Topic text must contain :",
  })
).pipe(
  S.brand("ContainsScopeSeparator"),
  $I.annotate("ContainsScopeSeparator", {
    description: "A string containing the topic scope separator `:`."
  }),
  withStatics((schema) => ({ is: S.is(schema) }))
)

const TopicSegment = S.NonEmptyString.check(
  S.makeFilter(P.not(ContainsScopeSeparator.is), {
    title: "Topic Segment No Separator",
    description: "A topic segment that does not contain `:`.",
    message: "Topic segments must not contain :",
  })
).pipe(
  S.brand("TopicSegment"),
  $I.annotate("TopicSegment", {
    description: "A non-empty topic segment without the scope separator."
  }),
  withStatics((schema) => ({ is: S.is(schema) }))
)

const classifyTopicKind = Match.type<string>().pipe(
  Match.when(ContainsScopeSeparator.is, F.constant(TopicKind.Enum.scoped)),
  Match.orElse(F.constant(TopicKind.Enum.plain))
)

export const TopicName = S.NonEmptyString.check(
  S.makeFilterGroup(
    [
      S.makeFilter(P.not(Str.endsWith(":")), {
        title: "Topic Name No Trailing Separator",
        description: "A topic name that does not end with `:`.",
        message: "Topic names must not end with :",
      }),
      S.makeFilter((value: string) =>
        pipe(
          value,
          classifyTopicKind,
          TopicKind.match({
            plain: TopicSegment.is,
            scoped: () => pipe(value, Str.split(":"), A.every(TopicSegment.is))
          })
        ), {
        title: "Topic Name Segments",
        description: "A topic name whose segments are valid topic segments.",
        message: "Topic names must contain only valid segments",
      })
    ],
    {
      title: "Topic Name",
      description: "Checks for a plain or scoped topic name.",
    })
).pipe(
  S.brand("TopicName"),
  $I.annotate("TopicName", {
    description: "A topic name composed from valid plain or scoped segments."
  })
)
```

// NEVER: build forests of regex/predicate helpers when the named concepts can be schemas.

### 5) Match over switch

```ts
import * as Match from "effect/Match";
import * as A from "effect/Array"

type Status = "queued" | "running" | "failed"

// NEVER:
// switch (status) {
//   case "queued": return "queued"
//   case "running": return "running"
//   case "failed": return "failed"
// }

// ALWAYS:
const toLabel = Match.type<Status>().pipe(
  Match.when("queued", () => "queued"),
  Match.when("running", () => "running"),
  Match.when("failed", () => "failed"),
  Match.exhaustive
)

const summarize = (items: ReadonlyArray<string>) =>
  A.match(items, {
    onEmpty: () => "none",
    onNonEmpty: (values) => `count:${A.length(values)}`
  })
```

### 6) Tagged unions and exhaustive branching

```ts
import { LiteralKit } from "@beep/schema"
import { $I } from "./internal/identity.ts"
import * as Tuple from "effect/Tuple";
import * as S from "effect/Schema"


const JobStateTag = LiteralKit(["queued", "running", "failed"])

export class JobQueued extends S.Opaque<JobQueued, { readonly brand: unique symbol }>()(
  S.Struct({ state: S.tag("queued") }).pipe(
    $I.annotate("JobQueued", { description: "Queued job state." })
  )
) {}

export class JobRunning extends S.Opaque<JobRunning, { readonly brand: unique symbol }>()(
  S.Struct({ state: S.tag("running"), workerId: S.String }).pipe(
    $I.annotate("JobRunning", { description: "Running job state." })
  )
) {}

export class JobFailed extends S.Opaque<JobFailed, { readonly brand: unique symbol }>()(
  S.Struct({ state: S.tag("failed"), reason: S.String }).pipe(
    $I.annotate("JobFailed", { description: "Failed job state." })
  )
) {}

export const JobState = JobStateTag
  .mapMembers(Tuple.evolve([
    () => JobQueued,
    () => JobRunning,
    () => JobFailed
  ]))
  .pipe(S.toTaggedUnion("state"), $I.annotate("JobState", { description: "Job lifecycle state union." }))

export type JobState = typeof JobState.Type

export const render = (state: JobState) =>
  JobState.match(state, {
    queued: () => "queued",
    running: ({ workerId }) => `running:${workerId}`,
    failed: ({ reason }) => `failed:${reason}`
  })
```

### 7) Service identity via package composer

```ts
import { $I } from "./internal/identity.ts"
import * as Context from "effect/Context";

export class MyService extends Context.Service<MyService, {
  readonly ping: () => string
}>()($I.id("MyService")) {}
```

### 8) Discriminated union schemas

```ts
import { LiteralKit } from "@beep/schema"
import { $I } from "./internal/identity.ts"
import * as Tuple from "effect/Tuple";
import * as S from "effect/Schema"


// Preferred when the discriminant is `_tag`.
export const TaskEvent = S.TaggedUnion({
  Created: { id: S.String },
  Completed: { id: S.String, at: S.String }
}).pipe($I.annotate("TaskEvent", {
  description: "Canonical internal event union discriminated by `_tag`."
}))

// Use toTaggedUnion for external unions or non-standard discriminants.
export class ExternalTaskCreated extends S.Opaque<ExternalTaskCreated, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("created"),
    id: S.String
  }).pipe($I.annotate("ExternalTaskCreated", {
    description: "Created event from an external task source."
  }))
) {}

export class ExternalTaskCompleted extends S.Opaque<ExternalTaskCompleted, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("completed"),
    id: S.String,
    at: S.String
  }).pipe($I.annotate("ExternalTaskCompleted", {
    description: "Completed event from an external task source."
  }))
) {}

const ExternalTaskKind = LiteralKit(["created", "completed"])

export const ExternalTaskEvent = ExternalTaskKind
  .mapMembers(Tuple.evolve([
    () => ExternalTaskCreated,
    () => ExternalTaskCompleted
  ]))
  .pipe(
    S.toTaggedUnion("kind"),
    $I.annotate("ExternalTaskEvent", {
      description: "External task events discriminated by `kind`."
    })
  )
```

### 9) Effect-returning functions

```ts
import { UnknownValue } from "@beep/schema/Wire"
import * as Effect from "effect/Effect";
import * as S from "effect/Schema"

// Public or reusable flow: traced.
export const fetchProfile = Effect.fn("Profile.fetch")(function* (userId: string) {
  yield* Effect.logDebug("fetch profile", userId)
  return { userId }
})

// Internal hot-path flow: untraced.
const readPayload = Effect.fnUntraced(function* (raw: string) {
  const value = yield* UnknownValue.FromJson.decodeEffect(raw)
  yield* Effect.logTrace("Read profile payload")
  return value
})

// Zero-arg reusable values can stay as effects instead of immediate Effect.fn() invocation.
const loadAppConfig = Effect.gen(function* () {
  return yield* S.decodeUnknownEffect(S.Struct({ port: S.Number }))({ port: 8787 })
}).pipe(Effect.withSpan("AppConfig.load"))
```
