---
type: Decision
title: "Actors stay the domain host's objects and no cluster yet"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "The domain host's objects, no cluster yet"
  - "One entity per organization on Effect's adapter"
recommended: "The domain host's objects, no cluster yet"
answer: "The domain host's objects, no cluster yet"
---

# Actors stay the domain host's objects and no cluster yet

I chose; the agent recommended the same.

## Question

For an app builder: what is the first actor, and what carries it? My list had asked why this repository does not
use `effect/cluster`.

Checked on 2026-12-09 in Effect's source at `5a7df87056`
([report 01](../research/01-the-runtime-lane-by-lane-and-checked.md), section 1): the classic cluster locks its
shards through PostgreSQL or MySQL and runs a fleet of runners, so it cannot run on Workers. Effect's Cloudflare
adapter, on npm since 2026-12-06, is experimental, says its live deployment is not verified, and leaves five
`Sharding` methods unsupported or not implemented. The domain library already puts each model instance in its own
Durable Object and names Effect Cluster as a host a model can move to.

## Answer

Actors stay what they are: one Durable Object for each model instance, through the domain library.
`effect/cluster` is not adopted until its Cloudflare adapter has a verified deployment. The model keeps its way
onto a cluster.

## Rationale

Adopting the adapter now for one narrow use, an entity for each organization that holds its rate-limit counter,
would give early experience of cluster on a package that may break in patch releases.

## How to reverse

A new decision that adopts the adapter for a named use, once its deployment is verified.
