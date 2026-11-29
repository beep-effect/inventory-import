---
type: Decision
title: "How the seeded organization's catalogue items arrive in the new model"
date: 2026-11-29
state: answered
---

**Decision:** How the seeded organization's catalogue items arrive in the new model

**Options (recommended first):** A seed sends each item as a create through the server after the migrations; no seeded items at move 3

**Who decided:** I chose; the agent recommended the same, 2026-11-29: "Seed sends CreateItem"

**Evidence:** a row put straight into the item table has no item behind it, so a later import would not find it "Already there"; the other organization stays empty and still proves tenancy
