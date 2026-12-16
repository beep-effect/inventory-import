---
type: Decision
title: "The app is a new app, apps/knowledge"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "New app, apps/knowledge"
  - "Inside apps/inventory"
  - "CLI and MCP only"
  - "Obsidian vault first"
recommended: "New app, apps/knowledge"
answer: "New app, apps/knowledge"
---

# The app is a new app, apps/knowledge

I chose; the agent recommended the same.

## Question

I wrote "a proposed slice & app", and the documents propose only a domain package and leave hosts for later. Where does a person review a proposal and read the open-blockers list?

## Answer

In a new app, `apps/knowledge`: its own Worker and deploy, a review queue and a lead's pulse built from `@inventory/ui`. It is phased after the domain and a CLI and MCP surface are proven by tests. The inventory app stays the import product.

## Rationale

Routes inside `apps/inventory` reuse sign-in and the frame at once, and couple the knowledge product to the importer's release and its organizations. CLI and MCP only is fastest and leaves a reviewer and a lead in a terminal. An Obsidian vault first puts the hardest round trip (an edit turned into a proposal) before anything else works.

## How to reverse

A new decision that moves the screens; the domain, its contract and the CLI and MCP surface do not depend on which app draws them.
