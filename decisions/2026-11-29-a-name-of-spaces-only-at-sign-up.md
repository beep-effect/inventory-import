---
type: Decision
title: "a name of spaces only at sign-up"
date: 2026-11-29
state: answered
governs:
  - packages/access/web/src/SignIn/values/OrganizationNameRefused.value.ts
---

A product decision of `goals/forms`, step 4 (sign-in and sign-up). Asked by dialog, the recommended option first.

- Question: at sign-up a name, or an organization name, made of spaces only was accepted: the browser's check let it
  through, and the form kept that. Does it stay?
- Options: refuse it; keep as is.
- Answer: "Refuse it". I chose; the agent recommended the same.

A box holding only spaces says the sentence of an empty one ("Give your name.", "Give the organization a name.").
This is a change from the browser's check, on purpose. No stored data changes.
