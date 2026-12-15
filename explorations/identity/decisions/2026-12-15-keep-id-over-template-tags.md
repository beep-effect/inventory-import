---
type: Decision
title: Keep id until template tags preserve literal names
date: 2026-12-15
state: answered
decides: goals/identity-keys
chose: benjamin
asked: dialog
options:
  - Keep $I.id and document the compiler proof
  - Prototype $I("Clock") as a shorter alternative
  - Explore tagged templates only for non-key strings
recommended: Keep $I.id and document the compiler proof
answer: Keep $I.id and document the compiler proof
---

I chose the recommended spelling. The [original design](2026-12-03-three-verbs-on-the-composer.md)
kept names in fixed literal arguments. The [API study](../research/07-effect-naming-apis.md) records
the template inference problem. A runtime check can reject bad input but cannot recover the exported key type.

## Compiler proof

On 2026-12-15 the repository compiler (`7.0.2+effect-tsgo.0.76.0`) compiled this isolated inference probe
with `node_modules/.bin/tsc --ignoreConfig --strict --declaration --emitDeclarationOnly --skipLibCheck probe.ts`.
These signatures isolate inference, omitting the real id method's additional name validation.

```ts
declare function $I<const T extends TemplateStringsArray>(parts: T): `@example/pkg/${T[0]}`
declare namespace $I {
  function id<const T extends string>(name: T): `@example/pkg/${T}`
}
export const tagged = $I`Clock`
export const called = $I.id("Clock")
export const typo = $I`bad/name`
```

The emitted declarations were:

```ts
export declare const tagged: `@example/pkg/${string}`;
export declare const called: "@example/pkg/Clock";
export declare const typo: `@example/pkg/${string}`;
```

Reconsider the tag when the compiler infers the exact key from the bare template and can reject invalid names
and substitutions at the call site. Require parity with id's type tests and the identity law before adoption.
