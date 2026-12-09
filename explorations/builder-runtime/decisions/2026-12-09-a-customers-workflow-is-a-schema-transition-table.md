---
type: Decision
title: "A customer's workflow is a schema transition table"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Our own schema transition table"
  - "XState 6 JSON, catalogue names only"
  - "Leave open until a trial"
recommended: "Our own schema transition table"
answer: "Our own schema transition table"
---

# A customer's workflow is a schema transition table

I chose; the agent recommended the same.

## Question

For an app builder: what form does a workflow that a customer defines and edits take?

Checked against primary sources on 2026-12-09: XState 6 is a beta (6.0.0-beta.12, published 2026-12-08). Its JSON
form leaves out inline actors and runtime schemas, and its own docs say some definitions are not fully portable.
Its CLI can validate, simulate, test and replay a JSON machine without running application code. Effect has no
machine module. The three research lanes agree that a customer's workflow is data with no code in it, checked when
it is saved.

## Answer

States and transitions are data in an Effect Schema. A transition names only guards and actions from a catalogue.
One fixed reducer runs every workflow, and a workflow is checked when it is saved. Hierarchy, parallel states and
delays are ours to add when a workflow needs them.

## Rationale

It follows the schema-first rule, an agent cannot write code into it, and nothing rests on a beta. XState 6's JSON
would bring statechart features and its CLI's checks, at the cost of a beta whose stored snapshots can break across
versions and a JSON form that cannot yet hold every part of a machine. A trial of both forms first would cost one
more round and assume neither meanwhile.

Nothing is built on this until the packet has a brief.

## How to reverse

A new decision that names another form. Until a workflow is stored, nothing has to be migrated.
