---
type: History
title: "Older assistant entries keep their words after a reload"
description: "Shortlist row 38, answer 19, checked new assistant entries against the version 1 and version 2 storage fixtures and the Items screen."
---

# Assistant entries

The table assistant constructs an Applied, Refused or Failed entry when a request ends. A new failure requires a reason. The version 2 writer keeps the existing fields and their order. The readers keep older entries, including their original prompts and the changes an Undo action needs.

Both version fixtures retained a refused request with no applied changes and a failed request without a reason. On the Items screen in Chromium, the refused request showed its prompt and its refusal reason. It offered no Undo action. The failed request showed only its prompt, as [Benjamin chose](../decisions/2026-12-03-older-assistant-entries-keep-their-display.md). The new-failure fixture rejected an empty or null reason and read a supplied reason back after saving.
