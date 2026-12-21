---
type: Decision
title: "Keep an editor’s offline draft read-only after a downgrade and ask before resuming"
date: 2026-12-21
state: answered
chose: benjamin
asked: dialog
options:
  - "Keep the draft read-only and ask before sharing those three edits if edit permission returns. This preserves the work without silently sending an old draft."
  - "Keep it read-only and resume automatic sharing if the same membership regains edit permission. This matches ordinary reconnect behavior but may send an old draft later."
recommended: "Keep the draft read-only and ask before sharing those three edits if edit permission returns. This preserves the work without silently sending an old draft."
answer: "Keep the draft read-only and ask before sharing those three edits if edit permission returns. This preserves the work without silently sending an old draft."
decides: explorations/local-first-import
---

# Keep an editor’s offline draft read-only after a downgrade and ask before resuming

## Question

What if the same member is changed from editor to viewer with one offline draft and three unsent edits? Viewers can still read inventory, and the existing app retains refused review edits. Uploads and edits must stop while the member is a viewer.

## Answer

I chose to keep the draft read-only and ask before sharing the three edits if the same membership regains edit permission. The agent recommended the same.

## Rationale

A viewer can read inventory but cannot submit imports. Stop uploads, edits and retries immediately when the change is known. Keep the one draft and its three unsent edits visible only within current read permission and [the offline window](2026-12-21-offline-permission-window.md). Preserve a pause across reloads and other tabs. An automatic send on restoring editor rights could unexpectedly share old work.

When the same member regains edit permission, ask before resuming the affected draft. Apply the normal [reconnect check](2026-12-21-offline-draft-sharing.md) and require explicit Confirm. [Removal](2026-12-21-offline-membership-removal.md) and [sign-out](2026-12-03-sign-out-erases-what-the-browser-kept-and-asks-if-something-is-unsent.md) still clear data under their own rules.

## Reverse

A new decision could resume automatically on a verified restoration for the same member. Change the pause test and explain the new behavior before downgrading the next editor.
