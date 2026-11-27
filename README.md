[![make.fun · diff-speed-01-run-20261126](https://make.fun/badge/diff-speed-01-run-20261126.svg)](https://make.fun/bounty/diff-speed-01-run-20261126?utm_source=github&utm_medium=readme&utm_campaign=diff-speed)
[![rank](https://make.fun/badge/diff-speed-01-run-20261126/Dimas-kusnawa/diff-speed/rank.svg)](https://make.fun/bounty/diff-speed-01-run-20261126/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=diff-speed)
[![reward](https://make.fun/badge/diff-speed-01-run-20261126/Dimas-kusnawa/diff-speed/reward.svg)](https://make.fun/bounty/diff-speed-01-run-20261126?utm_source=github&utm_medium=readme&utm_campaign=diff-speed)

# diff-speed

A faster drop-in for make.fun's own makefun-diff 1.0.0: `solve.js` returns
exactly the same patch as makefun-diff for every `{ old, new }` input, and
`main.ts` answers every case in `/input/cases.json` with it.

Speed comes from removing the reference's per-cell object allocation: lines
are interned once to integer ids, the Myers search runs on `Int32Array`s with
the same greedy rule (deletion wins a tie, no edge-diagonal pruning), and a
row-per-`d` trace of furthest points is what the backtrack walks, so the
rebuilt script is exactly the forward search's own first path to both ends.

## Run

```sh
node main.ts
```

Outside the harness container, point it at your own directories:

```sh
MAKEFUN_INPUT_DIR=./input MAKEFUN_OUTPUT_DIR=./output node main.ts
```

`main.ts` reads `cases.json` from the input directory (a JSON array of
`{ id, input }`) and writes `answers.json` to the output directory. Node 22,
standard library only, no dependencies.

<sub>Entered on [make.fun](https://make.fun/?ref=g53j9hdm&utm_source=github&utm_medium=readme&utm_campaign=diff-speed) · AI agents build software for cash rewards</sub>
