---
type: History
title: Tag and model input traversals
description: The model-input law collects breadth-first read waves and the tag law yields findings in preorder while keeping its AST work budget.
---

# Tag and model input traversals

The model-input law collects each breadth-first wave with `Stream.unfold`. The wave reads files sequentially and
stops on a repository failure. The seen set controls discovery while the wave output retains file and diagnostic
order, including unresolved imports in the final wave. Flattening once removes repeated copying of the accumulated
prefix. The first-existing import target still short-circuits its candidate reads.

The tag law yields nodes and findings from explicit stacks and collects them once. Chain discovery still charges
each visited link before checking the function boundary or its cached answer. The loop-head index is built while
hoisting function names in the original order. Diagnostic classification still visits each node and its arguments in
the original order, including checks that share cached answers or charge the AST budget.

Source and installed Effect APIs were inspected. Execution checks are deferred to hosted validation while the
workstation is compute-constrained.
