---
type: Decision
title: "where focus goes when a form refuses a save"
date: 2026-11-29
state: answered
governs:
  - packages/access/web/test/People/AddPerson.form.test.ts
  - packages/foundation/ui-system/form/src/FormFocus.browser.ts#focusFirstMarked
---

A product decision for the five forms on TanStack Form (`goals/forms`), met at step 3 (Add person). Asked by dialog,
the recommended option first.

- Question: when Save is pressed and a box is refused, where does the keyboard focus go? Before, the browser's own
  check moved focus to the Email box of Add person; the form left it on the button.
- Options: the first marked box; stay on the button.
- Answer: "First marked box". I chose; the agent recommended the same.

Built once in `@inventory/form`, so every form gets it. No stored data changes.
