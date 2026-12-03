---
type: Decision
title: "A group's rows are not sealed; catalog-27 is closed"
date: 2026-12-03
state: answered
---

**Decision:** move 3's Q17 (research 09, section 3). The library can seal a value under an organization's key
(`Domain.Sealed`, with a vault, a key store and a key wrap). catalog-27 would have sealed what a group act keeps of the
file, its rows and its patch. That goes against my answer to 39, "Keep, delete when an org leaves": there I chose
deleting an organization's objects when it leaves over making them unreadable.

**Answer:** close it. My answer to 39 stands: a group's rows are kept readable and are deleted when the organization
leaves. catalog-27 is closed, not held, and the Sealed, Vault, KeyStore and KeyWrap blocks are listed as having no use
here. Nothing about stored data changes. I chose; the agent recommended the same.

**Why:** sealing is extra-large work that needs a key store and three more decisions of mine (who may shred, which
refusal a value sealed for another organization gets, where the keys are hosted), for a protection I already decided
against.

**Where:** `goals/alchemy-domain-uptake/INVENTORY.md` (catalog-27), `packages/catalog/domain/src/Group/`.
