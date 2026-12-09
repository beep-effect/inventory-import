---
type: Capture
title: Capture
description: Benjamin's words on running only the checks a change needs, locally and in CI, verbatim.
---

# Capture

Benjamin, 2026-12-05:

> In `~/YeeBois/projects/beep-effect` we've configured our local checks (`yeet verify`, `yeet publish`) as well as our
> CI/CD jobs to only run those checks which are applicable to a given change such that based on a kind of change the
> only checks which are ran are those which actually are relevant.
>
> The goal with this being to:
>
> - speed up CI
> - not waste compute
> - increase Time To Certainty
>
> I don't think we are doing a good enough job at this in this repo & I want to ensure that we have an optimized
> system that allows us to do similar or ideally even better.
>
> create a new exploration packet to explore what we should do about this.
>
> use /grill-with-docs To align with me, ask clarifying questions and lock in decisions.

"Increase Time To Certainty" is read here as shortening it: the time from a push to knowing whether the change is
good.
