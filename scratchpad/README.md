# The scratchpad

A place to try an idea against the repository's own packages. Every package is importable by its name; an idea gets
a folder of its own under `experiments/`, from a template whose test already passes, with a `test/` folder for its
tests. `bun run check` and CI cover formatting, TypeScript with the shared Effect profile, lint, and the applicable
repository laws. To run the compiler and Effect checks on their own, use `bun run beep scratch check`.

```sh
bun run beep scratch new my-idea --template probe
bun run beep scratch test my-idea
```

How to use it, what is enforced inside it and how an experiment ends: [docs/scratchpad.md](../docs/scratchpad.md).
What the ended ones taught: [LOG.md](LOG.md).
