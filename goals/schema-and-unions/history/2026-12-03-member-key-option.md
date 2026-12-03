---
type: History
title: "The page's member key as an Option"
description: Four census lines moved together (client 2, app-inventory 41 and 42, access-host 2) - the page's member key is an Option of a branded MemberKey in memory, with every stored and sent text unchanged.
from: goals/schema-and-unions
---

# The page's member key as an Option, 2026-12-03

Benjamin chose this move (decision 2026-12-03-move-the-18-first). The page's member key was a string where `""`
meant nobody; it is now `O.Option<MemberKey>` in memory, and every reader decides nobody with `O.match` (or
`O.contains` against a key), never by testing the text.

## Where the schema lives

`MemberKey`, `MemberKeyOrEmpty` and `sameMemberKey` are in `@inventory/kernel/Member`, beside `Member`, with
`Member.key` making a member's key. The census proposed access-contract, beside `pageMemberHeader`, but
`@inventory/client` holds no contract (docs/architecture.md, Layout) and would have needed a new dependency and a
lock-file change. The key names who acts and four packages read it, so it passes the kernel's test.

## What stays the same

- The text: `MemberKeyOrEmpty` encodes none as `""` and a member as `id/organizationId`. `SavedPress.member` and
  the assistant's `AskedFrom.member` keep it as their encoded side; the tab's `session-ended` line writes the same
  text (its tests in access-web and apps/inventory read the stored text unchanged).
- The header: sent only when the page has a member, with the key's text.
- The server's verdict: `verdictOf` decodes a sent header as a `MemberKey` and compares it with `Member.key`; a text
  that does not decode (empty, spaced, a bare id) is refused as another member's, as the raw comparison refused it.
- Change notifications: `memberKey` compares with `sameMemberKey` (`Atom.withEquality`), so a subscriber hears a
  change only when the key changes, as it did when the string was compared with `Object.is`.
- `takeEnded`: an ending kept for nobody still leads nowhere, whoever signs in (`O.exists` on the member's key,
  not `sameMemberKey`, which holds two nobodies as the same).
