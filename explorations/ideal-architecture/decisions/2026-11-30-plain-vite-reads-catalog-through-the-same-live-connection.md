---
type: Decision
title: Plain Vite reads Catalog through the same live connection
date: 2026-11-30
state: answered
---

Plain `bun run dev` (Vite alone) refused the Catalog live connection (HTTP 400), so Match stayed disabled; dev:alchemy and the deployed app worked. A prototype that opened the connection still missed a match saved in another request. Polling in plain Vite only and a "dev:alchemy only" notice were offered.

I chose to find the cause and keep one read path: plain Vite reads Catalog through the same live connection as dev:alchemy and the deployed app. The agent recommended the same.

#405 merged polling as a stopgap; I chose to keep it until this fix replaces it (2026-11-30).

The fix that replaces it: `bun run dev` starts Alchemy's stack, so the Catalog is read through the same live
connection as deployed, and the polling is deleted
([2026-11-30-bun-run-dev-starts-alchemys-stack-and-keeps-its-data.md](2026-11-30-bun-run-dev-starts-alchemys-stack-and-keeps-its-data.md)).
