---
type: Decision
title: Re-pin the defaults verdicts after renaming their origin key
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - Rename and re-pin
  - Keep the original bytes
recommended: Rename and re-pin
answer: Rename and re-pin
reversal: Restore the original field and hash by a new decision that gives this Reference a permanent exception.
---

Question: the [defaults verdicts](../../../goals/defaults-at-boundaries/VERDICTS.md) are the only hash-frozen file among the 351 origin changes. May the command rename the Reference's `from` key to `about`?

Answer: “Rename and re-pin (Recommended) — authorize the one key change, then enforce the new hash after the sweep.” I chose; the agent recommended the same.

Rationale: the target stays `explorations/ideal-architecture`, and every verdict stays byte-for-byte the same. The original SHA-256 is `1fd163f79a7f6c9f72bc6abd083f0736af87b4727f04bb5225b1495b5da1d133`. With just the key renamed, it is `9f7686b16a8a0ead754a93a34f2730bd1b328b38d0d20ba341cdf64d9387c567`. After the sweep only the latter hash is valid. The other option would leave this Reference as an exception to the goal-only origin field.
