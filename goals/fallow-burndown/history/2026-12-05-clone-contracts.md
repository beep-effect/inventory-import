---
type: History
title: Ten retained clone groups in the utilities and the review model
description: Nine vendored signature groups and one independent review test classifier, traced from the hosted duplication report to merged source.
---

# Ten retained clone groups

Fallow reported the ten groups below on `f5b83a78f`. We traced their source on merged main `742e49ecc`.
All ten count as retained findings. The raw duplication count still includes them.
[Hosted duplication report](https://github.com/beep-effect/inventory-import/actions/runs/47517238133/artifacts/15932081471)

## Vendored utility signatures

Nine groups touch files listed in the foundation vendor manifests. Both instances in each group occur in the same
utility file. The four files were byte-identical between the scan and merged main. On main, each file's SHA-256
after its provenance line matched the manifest pinned to upstream `beep-effect@ca239781a`.
The manifest also records the existing patches to `Struct.ts`.
[Utility vendor manifest](../../../packages/foundation/modeling/utils/vendor.json)

| Fallow group | File and lines (first / second instance) | Tokens | Reason to retain |
| --- | --- | ---: | --- |
| `dup:51e46bcb` | `Struct.ts` 162–167 / 169–174 | 93 | The declaration and assertion around the single `dotGet` body carry its inferred return type for string and tuple paths in both call forms. |
| `dup:0d0e42ce` | `Struct.ts` 209–214 / 219–224 | 105 | The two sides of the `dotGetOption` declaration preserve the path-dependent type inside `Option`. Both use one lookup body. |
| `dup:09b3f423` | `Struct.ts` 276–293 / 299–316 | 128 | The `mapPath` overloads constrain which mapper accepts the selected value. The public declaration and assertion describe the same implementation. |
| `dup:1a3be64a` | `Struct.ts` 354–371 / 378–395 | 128 | The `mapPathLazy` overloads describe one implementation that defers the lookup and mapping until the returned thunk runs. |
| `dup:6cb08d2f` | `Option.ts` 134–141 / 146–153 | 111 | The declaration and assertion on `propFromNullishOr` give each call form an `Option` of the non-nullable value at the path. |
| `dup:8204fc76` | `Predicate.ts` 55–66 / 269–288 | 55 | The builder and direct call both type an eight-step refinement ending at `H`. |
| `dup:8955b48f` | `Predicate.ts` 68–89 / 291–312 | 61 | Both call forms type a nine-step refinement ending at `I`. |
| `dup:b380b84c` | `Predicate.ts` 91–114 / 315–338 | 67 | Both call forms type a ten-step refinement ending at `J`. All three arities share the same runtime implementation. |
| `dup:d394b90e` | `Str.ts` 761–777 / 815–831 | 76 | The replacer overloads accept the same callback arguments. The two bodies select different search flags. With a repeated literal, the tests expect `BEEP beep` for `replaceWith` and `BEEP BEEP` for `replaceAllWith`. |

The utility tests specify path lookup and lazy evaluation, nullish lookup, inferred and explicit refinement inputs,
and replacement behavior. The repeated signatures can be reviewed with the upstream APIs if those contracts change.
[Struct tests](../../../packages/foundation/modeling/utils/test/Struct.test.ts),
[Option tests](../../../packages/foundation/modeling/utils/test/Option.test.ts),
[Predicate tests](../../../packages/foundation/modeling/utils/test/Predicate.test.ts) and
[string replacement tests](../../../packages/foundation/modeling/utils/test/Str.test.ts).

## Independent review model

`dup:481d317a` covers 129 tokens in the test helper `reviewModelFold.ts` (scan lines 345–365) and the production
`Act.rules.ts` (495–519). The eleven arms of `Action.match` in `isGroupAct` were byte-identical in both files
at both revisions. Three actions always address a group. Accept and leave-out address a group when they affect
multiple rows. The other six actions return false.

Keep the test classifier independent. The test helper uses its classification to send either a group decision or a
row decision. It then checks the rows against the result of applying the review model. If both sides called the
production classifier, a classification error could change both sides of the comparison together.
This decision covers only this fingerprint.
[Test-side decision](../../../packages/catalog/web/test/support/reviewModelFold.ts),
[production rule](../../../packages/review/src/Draft/Act.rules.ts) and
[test that asserts agreement](../../../packages/catalog/web/test/Review/ReviewModelFoldChanged.fold.test.ts).

The earlier [CLI law clone comparison](2026-12-05-cli-law-clones.md) records the duplicates removed from the syntax readers and ledger diagnostics.
