---
type: Capture
title: "Identity: Benjamin's words"
description: "What Benjamin asked for when he opened the identity exploration, verbatim and append-only."
from: explorations/identity
---

# Capture

## 2026-12-03

> In beep-effect we use a `packages.ts` module to export our package level IdentityComposer's. In this project we
> follow a different pattern which I like more where we place the composers in an `internal/identity.ts` module. The
> only problem I have is that to me the api/syntax of our `Id`
> (`packages/access/web/src/internal/identity.ts`, line 10) doesn't quite fit the new pattern as well. If you were to
> redesign the package from first principles what would you change to make this better & more suited for how we
> actually use it. What would you add / remove. I want you to redesign & refactor the package from first principles
> (No upstream). use /grill-with-docs to align with me, ask me clarifying questions & lock in decisions. I want you to
> create a new exploration packet & scratchpad experiment to test out the designs. Do your work in
> `scratchpad/experiments` so I can see the work in my editor.
>
> By the end I want this graduated into a new ./goals packet. As part of this goal packet I would also like us to
> more strictly enforce its usage across the repository as I find that we aren't consistently using it for schema
> annotations, Context.Service tags and `@alchemy.run/domain` abstraction annotations like
> `packages/catalog/domain/src/Catalog.model.ts`, line 147.

The line he pointed at in `internal/identity.ts`:

```ts
export const $AccessWebId = Id.make("inventory").$InventoryId.compose("access").$AccessId.compose("web").$WebId
```

The line he pointed at in `Catalog.model.ts` is the model's annotation, a bare record:

```ts
{ description: "The catalog: the review of an import, its rows, the acts on groups of them, and the acts on each" }
```
