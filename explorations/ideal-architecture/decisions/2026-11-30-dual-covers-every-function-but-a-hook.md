---
type: Decision
title: "Dual, widened a third time: every function and declared function type of two values or more is dual, but a React hook"
date: 2026-11-30
state: answered
reversal: "Drop the type-member, inner-function, object-member and instance-member readers (typeMembersNotDual, innerFunctionsNotDual, objectMembersNotDual, instanceMembersNotDual) from dual:check in packages/tooling/tool/cli/src/commands/Laws/, and restore SH-3's wording to functions at module scope and class statics."
governs:
  - packages/tooling/tool/cli/src/commands/Laws/internal/shapesCode.ts
  - packages/tooling/tool/cli/src/commands/Laws/ShapeRules.check.ts
---

Question: `Holds.left(registry, member, held)` in `packages/client/src/Api.atoms.ts` is not dual, nor is the
`left: (registry, member, held) => …` that `makeHolds` returns for it, nor the handlers declared inside React
components (`onDraftChange(index, value)`, `onFilterUpdate(filterId, updates)`), and `bun run check` passed them after
goals/dual-everywhere closed twice. Why, and how wide is the rule?

Why they slipped: `dual:check` read a function given a name at module scope ("dual, widened", 2026-11-29), a class's
static ("dual covers class statics", 2026-11-30), a named generator at any depth (R3) and a service shape's members.
A function type declared as an interface's or a type literal's member (`Holds.left`) was read only on the interface a
`Context.Service` names as its shape; an object's member was read only in a layer's `X.of({ … })`; a function declared
inside another function's body was left out on purpose (2026-11-29, "about 290 more closures over local state, where
piping buys little"); and an instance method was left out because `this` sets its subject. A first count on 2026-11-30
found 105 declared function types, 347 functions declared inside another, 8 instance members and the object members
that implement those types.

Answer (Benjamin, 2026-11-30, who found the case): "The only time a function or method with 2 or more parameters
shouldn't be dual is if that function is a react hook." So the law reads, beside what it read before:

1. **A function type we declare**: an interface's or a type literal's member that is a function type or a method
   signature, and a type alias of a function type, of two values or more. It is written as its two signatures (an
   overload type, or two method signatures), so every function that implements it is `dual(…)`, which the
   type-check then holds. React props and an options object's callbacks are members like any other. A type inside
   `declare global` or `declare module "…"` is another library's, and is not read.
2. **A function declared inside another function's body** (a `const` arrow or function expression, a function
   declaration), at any depth, a component's or a hook's body included. The rejection of 2026-11-29 is withdrawn.
3. **An object's member** that is a function of two values or more (a method, or a property holding a function), where
   the object is a declaration of its own: a `const` with no type of its own, or what a function with no stated return
   type returns.
4. **A class's instance method**, and an instance field holding a function, of two values or more, on any class.

Left free (Benjamin chose; the agent recommended the same): a function whose order a type not ours sets. An
anonymous callback handed to a call (`A.reduce(xs, 0, (acc, x) => …)`, a JSX attribute, `registry.subscribe(key, …)`,
601 places on 2026-11-30) takes its callee's order; an object handed to a call, or typed by a library (a fake
`Storage`'s `setItem(key, value)`, `fetch(input, init)`, a Vite plugin's `transform(code, id)`), takes the library's.
When the callee or the type is ours, rule 1 makes its type dual and the type-check holds the callback.

What stays as it was: a React hook (`use` and a capital) is left out, its own members and the functions declared in
its body are not; a TypeScript `this` parameter is not a value; an optional or rest value becomes one options value;
a `const` typed by a library's type takes that type's order. The rollout is one pull request with no ledger, as
"dual covers class statics" was.

Rejected: reading anonymous callbacks too (about 830 places wrapped in `dual(…)` that every library still calls
data-first, so nothing a caller does changes).
