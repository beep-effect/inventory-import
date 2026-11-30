---
type: History
title: "Promise ledger, step 3: access/web, catalog/contract, review"
description: What step 3 took off the ledger, the one change it made in packages/client to do it, and what was seen on screen.
from: goals/promise-ledger
---

# Step 3: `packages/access/web`, `packages/catalog/contract`, `packages/review`

**Taken off: 9 places. The ledger goes from 147 places in 38 files to 138 in 33.**

- `packages/access/web/src/People.screen.tsx` (2): "Add a person" was `void add(...).then(...)` over a
  `promiseExit` setter. It is now one write. Once the server has added the person, the write itself shows "added as",
  closes the form and empties the email. It does this through the atom registry it runs in. An email nobody signed up
  with comes back as data, as before: the form stays open with the email in it.
- To make that possible, `packages/client/src/Api.atoms.ts` lets a write's effect require
  `AtomRegistry.AtomRegistry`, which the API runtime's `fn` already provides. The internal `send` is generic in its
  requirement. The `send` that `ApiAtoms` exposes keeps its type. Step 4's `promiseExit` setters (Match, Review,
  Result and the table assistant) can take the same route.
- `packages/review/src/SavedProgress.hook.ts` (3): `file()` returned a Promise. It is now `file(use)`: the kept file
  is read on the page's runtime, as before, so a Cancel still interrupts it, and then handed to `use`. Its one caller,
  the Upload step's "Continue" (`packages/catalog/web/src/UploadStep.screen.tsx`), passes its handler in. That takes
  the last places off that file, which leaves the ledger.
- `packages/review/src/internal/parts.tsx` (1): the phone drawer's chunk has `PhoneDrawer` as its default export, so
  `React.lazy(() => import("./PhoneDrawer.tsx"))` needs no `.then`. `lazyScreen` is not used here: the review
  package does not depend on `@inventory/client`, as `LazyScreen.atoms.ts` says.
- `packages/catalog/contract/test/FileProblem.test.ts` (1): the `Promise<unknown>` annotation became
  `const json: unknown`.

**Checked:**

- The types of the five packages.
- Their lint.
- `promises:check` and `dual:check`.
- The tests:
  - client: 109
  - review: 253
  - catalog/contract: 104
  - catalog/web: 418

**Seen on screen** (dev server on 5174, Benjamin's yes for this step; headless browser, signed in as Dana Whitfield,
Example Works (test)):

- People, "Add a person":
  - Typed nobody@nowhere.test and pressed Enter. The form stayed open with the email in it, and read "Not added:
    Nobody has signed up with nobody@nowhere.test yet."
  - Typed elena@sample-supply.test and pressed Add. The dialog closed, the header read "4 people", and the new row read
    "Elena Sokolova, elena@sample-supply.test, Editor".
  - Opened the form again: the email was empty, with no alert.
  - Added tom@sample-supply.test: the toast read "Tom Becker added as editor".
- Upload, "Continue": the upload's POST was held in the browser after "Use items_messy.csv", then the page was
  reloaded. The Upload step offered "Continue items_messy.csv". Pressed, it sent the kept file (upload, its chunks,
  finish, each 200) and opened the Review step: "Review items_messy.csv · 200 rows read · 20 values fixed for you".
- Phone drawer: at 390 by 844, "Activity" opened a bottom sheet (0, 223, 390 by 621) reading "Activity, What the
  review did before you saw it". `PhoneDrawer.tsx` and `vaul` were fetched (200), and the console had no error.

**Not checked:** no test covers adding a person; what was seen above is the only check of it.
