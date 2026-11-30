---
type: History
title: "Step 1, what is stored is pinned: each key and shape, its test, and what is left"
description: What step 1's status cell would say beyond its word, the stored keys and stored shapes of the UI packages with the test that pins each, how each pin was proved, the keys the dry run had not found, and the four things no test reaches.
from: goals/ui-grammar
---

# What is stored is pinned, 2026-11-30

Step 1's status cell in [PLAN.md](../PLAN.md) is `doing` until its pull request merges. No file under a `src/` or
`public/` folder changed: twelve test files, ten new and two extended.

## How each pin was proved

A second reader took each pin, changed one character of the literal (or one field, tag or version of the shape) in
the source, ran the pinning test, and put the file back. 119 changes were tried: 117 failed their test. Of the other
two, one was a claim that an older test pinned `inventory:tab` (it does not; the new test does), and one is a guard
no page can reach (below). Every expected key and stored text is a string literal in its test, never read from the
source's own constant.

## What is pinned, and where

| What the browser keeps | Where the literal is | The test |
| --- | --- | --- |
| localStorage `progress:v1:<org>:<member>:<screen>`, its escaping, the whole stored text (version 1, three fixtures), versions 0 and 2 and text that is not JSON read as none | `packages/review/src/SavedProgress.schema.ts`, `SavedProgress.hook.ts` | `packages/review/test/StoredKeys.test.ts` |
| IndexedDB `saved-progress`, version 1, store `files`, the record under the progress key | `packages/review/src/SavedProgress.hook.ts` | the same file |
| localStorage `review-density`, the words `compact` and `comfortable`, an unknown word read as compact | `packages/review/src/Density.atoms.ts` | the same file |
| `kept()` stores under the key its caller gives, as JSON text, none as no entry | `packages/review/src/Kept.atoms.ts` | the same file |
| the screen `upload`: `progress:v1:org_prairie:mem_dana:upload`, written when a file is chosen and offered again after a reload | `packages/catalog/web/src/UploadStep.screen.tsx` | `apps/inventory/test/web/uploadProgress.test.ts` |
| the screen `import:<id>`, the unticked rows under it | `packages/catalog/web/src/ReviewDraft.atoms.ts` | `packages/catalog/web/test/StoredDraft.test.ts` |
| `import:<id>:waiting:<tab>`, the older `import:<id>:waiting`, `import:<id>:takenBack` and its bare list, the lock `inventory-kept:<key>` | `packages/catalog/web/src/Draft.atoms.ts` | the same file |
| the waiting rows' text: `StoredSide`, `StoredLine`, `OlderClosed`, every `kind` | `packages/catalog/web/src/internal/storedWaiting.ts` | `packages/catalog/web/test/StoredWaiting.test.ts` |
| `notices:<tab>`, the notices' text, the tags `TakenUp` and `Removed` with every field | `packages/catalog/web/src/Notices.atoms.ts`, `internal/notices.ts` | `packages/catalog/web/test/StoredNotices.test.ts` |
| `assistant:<table>`, the conversation's text at version 2 (version 1, converted on read, was pinned in `Conversation.test.ts`) | `packages/catalog/web/src/Conversation.state.ts` | `packages/catalog/web/test/StoredConversation.test.ts` |
| sessionStorage `inventory:tab` (plain text), the locks `inventory-tab:<tab>` then `inventory-taking:<tab>`, the storage wrapper adds no prefix and no encoding, the window event `inventory:server-answered` | `packages/client/src/Tab.atoms.ts`, `Storage.browser.ts`, `Connection.atoms.ts` | `packages/client/test/StoredKeys.test.ts` |
| localStorage `signed-in` = `yes`, sessionStorage `signed-out-here` = `yes`, sessionStorage `session-ended` = member, organization and address on two lines with each refusal, localStorage `inventory:signed-in-changed` = a UUID v4, heard as a storage event of that key and no other | `packages/access/web/src/Session.atoms.ts` | `packages/access/web/test/Session.storedKeys.test.ts`, and from a whole page `apps/inventory/test/web/sessionStoredKeys.test.ts` |
| localStorage `theme`, the bare words, an unknown word read as light | `packages/foundation/ui-system/ui/src/Theme.tsx` | `packages/foundation/ui-system/ui/test/Theme.test.ts` |
| the script that runs before React and the kit's `Theme` agree on the key and on every word | `apps/inventory/public/theme-init.js` | `apps/inventory/test/web/themeInit.test.ts` |
| the window event `inventory:leaving-app` | `packages/foundation/ui-system/ui/src/Route.atoms.ts` | `packages/foundation/ui-system/ui/test/Route.test.ts` |

## Where the dry run's table was wrong

[Research 08](../../../explorations/module-taxonomy/research/08-the-twelve-decisions-against-the-laws.md), section 7,
listed 14 literals. Read again:

- Three stored keys it did not list: `signed-in`, `signed-out-here` and `session-ended`, all in `Session.atoms.ts`.
- `inventory:signed-in-changed` is a localStorage key whose storage event other tabs hear, not a channel.
- `inventory:leaving-app` and `inventory:server-answered` are window events, not stored.
- The stored conversation is at version 2; version 1 is the older form, converted when read.
- `import:<id>:takenBack` holds a bare list of text, with no schema of its own name.
- The older test pinned the IndexedDB store's name and not the database's.

## What no test reaches

- **The sidebar's cookie when written**: `sidebar_state=<bool>; path=/; max-age=604800`, in the vendored
  `ui/src/components/sidebar.tsx`. Its read is pinned in `ui/test/ContentWidth.test.ts`. The goal moves no vendored
  file, so nothing of this goal changes it.
- **One guard of `session-ended`**: an empty member line. A page asks only with a member whose key is never empty,
  so removing the guard changes nothing a person can see. The test's case stays, and is true either way.
- **Pressing Continue on a restored upload**, which reads the chosen file back from IndexedDB. The app's tests have
  no DOM to press in. The key the step restores from and the IndexedDB names are pinned.
- **The order of the tab's two lock asks** was asserted, and not proved by a change, since swapping them is more
  than a one-character change.

A step that moves `UploadStep.screen.tsx`, `Session.atoms.ts` or `Tab.atoms.ts` runs these tests before and after,
and changes none of them but an import line.
