---
type: Decision
title: "The model Worker uses Alchemy’s Better Auth adapter"
date: 2026-11-26
state: answered
chose: benjamin
asked: dialog
options:
  - "Use the adapter only on the model Worker"
  - "Rebuild the site as an Alchemy Worker"
  - "Forward sign-in to the model Worker"
recommended: "Use the adapter only on the model Worker"
answer: "Use the adapter only on the model Worker"
governs:
  - apps/model/src/SignIn.layer.ts
---

Both Workers share options, tables, cookie settings and secret. The site serves authentication requests and owns migrations. The model Worker reads the session.

[Original choice](../DECISIONS.md#2026-11-26--move-2-which-worker-builds-better-auth-on-alchemys-package)
