---
type: Decision
title: "The projections' shared code splits by the kernel test: the write place in the kernel, the name-based id in a foundation package"
date: 2026-12-16
state: answered
chose: benjamin
asked: dialog
decides: goals/alchemy-domain-uptake#6
options:
  - "Split by your kernel test"
  - "All in the kernel, as built"
  - "Each context keeps a copy"
recommended: "Split by your kernel test"
answer: "Split by your kernel test"
supersedes:
  - "explorations/ideal-architecture/decisions/2026-12-01-item-instance-and-write-mark-parsers-go-in-catalog-domain#WritePlace in catalog-domain beside WriteMark: WritePlace moves to the kernel, WriteMark stays in catalog-domain"
  - "explorations/ideal-architecture/decisions/2026-12-01-the-kernel-holds-shared-language-only#The kernel holds only names of the business, or of who acts, that two or more contexts both use"
---

Asked as move 6's third slice (`MemberRows` writing the member rows) was built.

**Question:** `MemberRows` keys its writes and its lines as catalog's projections do. The slice moved catalog's
`WritePlace`, `WriteMark`, `nameUuidOf` and `storageInBackground` into `@inventory/kernel` so both contexts share them.
Two answered decisions say otherwise: `WriteMark` lives beside `WritePlace` in catalog-domain
([the item instance and write mark parsers go in catalog-domain](../../ideal-architecture/decisions/2026-12-01-item-instance-and-write-mark-parsers-go-in-catalog-domain.md)),
and the kernel holds shared language only, a technique being foundation
([the kernel holds shared language only](../../ideal-architecture/decisions/2026-12-01-the-kernel-holds-shared-language-only.md)).
Where does each piece live?

**Answer:** I chose to split them by my kernel test; the agent recommended the same.

- `WritePlace` (where an event is in its stream: what every context's projection writes once for) and
  `storageInBackground` (beside `StorageUnavailable`, the refusal every context's store answers) stay in
  `@inventory/kernel`. The test gains one case for them: besides the names of the business and of who acts, the kernel
  holds the record's own terms that two or more contexts' projections write by, the place of an event and how a write
  to storage runs.
- `nameUuidOf` (a UUID worked out from a name) is a technique that reads the same in another product: it moves to a
  foundation package of the modeling family, `@beep/text` (text identity), as `@beep/text/NameUuid`.
- `WriteMark` (catalog's marker key, the `stream:seq` text) goes back to catalog-domain
  (`Item/values/WritePlace.value.ts`), reading the kernel's `WritePlace`. Access keeps its own mark,
  `MemberRowsMark` (the organization and the place, as `accessProjectionMarker` keys its row). The two contexts share
  the place, not the way each marker stores it.

**Why:**
- Each piece lands where the test puts it, so `docs/architecture.md`'s test keeps holding for the kernel with one
  named addition.
- Rejected, all in the kernel as built: no file moves again, but the kernel gains a technique (`nameUuidOf`) and a
  catalog marker's text (`WriteMark`), against the test.
- Rejected, each context keeps a copy: nothing shared, but two copies of the line id's derivation could drift, and an
  Activity line keyed one way by catalog and another by access breaks "the same name gives the same key on every
  store".
