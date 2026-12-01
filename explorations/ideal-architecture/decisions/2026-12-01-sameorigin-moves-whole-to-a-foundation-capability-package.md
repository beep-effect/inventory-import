---
type: Decision
title: "SameOrigin moves whole to a foundation capability package"
date: 2026-12-01
state: answered
---

`packages/kernel/src/SameOrigin.middleware.ts` holds the pure rule (`RequestSource.allows`) and the middleware
declaration, which fails with `CrossSiteRequest` of `AccessError.errors.ts`. The app, `access-host` and the web
runtimes of access and catalog import it. Asked by dialog on 2026-12-01 with "Whole, to foundation" first. He
answered: "I would say yes. 'Whole, to foundation' in beep effect I believe this would be in the `capability`
package family of foundation? Do you agree?"

- Question: where does SameOrigin live?
- Answer: whole, in a package under `packages/foundation/capability/`, and `CrossSiteRequest` moves with it. The
  agent agrees with the family, read from beep-effect at commit `01bc82b91a`:
  `packages/foundation/AGENTS.md` there says "`capability`: reusable technical capability packages with runtime
  behavior", and rule F4 of [research 04](../research/04-beep-direction.md) admits a package that has no product
  semantics, wraps no external engine, is not tooling or UI, and has at least two named consumers. SameOrigin is a
  middleware (runtime behavior), wraps no engine, and has four consumers: `apps/inventory`, `access-host`,
  `access-web` and `catalog-web`. A capability package may import `modeling`, which it needs for `@beep/schema` and
  `@beep/identity`.
- Consequence: this is the first capability package here. Research 04 created none, because each candidate then had
  one consumer. `beep create-package` offers the kinds modeling, primitive, testing and typing, so it gains
  `capability`. The schema name of `CrossSiteRequest` changes root. Its tag and its 403 do not change.
- Rejected: split (the rule to foundation, the declaration kept in the kernel). The access context (catalog's web
  runtime would import an access package). Keep it as a named exception.
- Open: the name of the package.
- Reverse: move the file and the error back to the kernel.
