# Tick Court

**Should a shot fired at tick 92 count?** If a target opens at 80 for twelve ticks, its last valid tick is 91. An inclusive upper bound gives one player an extra chance.

Tick Court is a Knolo V5 knowledge pack for agents debugging browser games. Each search returns a small input trace, a broken result, an expected result, a repair, a control experiment and a limit on when the rule applies. Each trace also runs as plain JavaScript. No browser, model or hosted service is needed.

| Search with `knolo_search` | What the replay catches |
| --- | --- |
| `deadline last frame` | The thirteenth tick counts as a hit |
| `simultaneous input order` | Event order awards a tie to one player |
| `focus stuck key` | A key released in another window keeps moving the runner |
| `pause resume jump` | A four-second gap turns 32 ms of play into 4,016 ms |
| `canvas pointer offset` | A center click lands at (240, 135) instead of (480, 270) |
| `framerate fractional drift` | Six frames totaling 50 ms advance zero ticks at 60 Hz |

## Try it

Use Node.js 22 or newer. Tested on Windows with Node 24 and pnpm 11. The first command works without installing packages.

```sh
node --test test.mjs
pnpm install --ignore-scripts --frozen-lockfile
node kit.mjs verify
node kit.mjs ask "pause resume jump"
node kit.mjs demo
```

- **test** checks all six faulty implementations against explicit expectations. Controls include 256 deterministic frame schedules, translated time windows and fractional display sizes.
- **verify** checks both saved CLI outputs, mounts the distributed image over stdio, runs six queries, checks their first hits and compares the first query's object ID and result root to the receipt. It also checks that each case in the V5 bytes matches the replay source.
- **ask** returns the leading excerpt from the verified image. Try any query above.
- **demo** rebuilds from [six synthetic cases](cases.mjs) and [the replay engine](replay.mjs), exports with Knolo Box, queries the local MCP server and exports, verifies and cites a fresh receipt. It uses a temporary home and leaves the shipped files untouched. Fresh receipt IDs and timestamps will vary.

## Use the trace in a bug report

For `deadline last frame`, the four attempts at 79, 80, 91 and 92 give `[false,true,true,true]` in the faulty model. The expected result is `[false,true,true,false]`. Feed the same attempts to your handler and shift all five timestamps by the same amount. If your design allows extra time, include it in the duration first.

```js
import { scenario, replay } from './replay.mjs'
const { trace, expected } = scenario('finish')
console.log(replay('finish', trace, true), expected)
```

These are small models of game rules. Device latency, browser event delivery and the behavior of any particular game require separate testing.

## Pinned artifact

[Image](proof/skills.v5) · [Receipt](proof/sample.receipt.json) · [Verify output](proof/verify.txt) · [Cite output](proof/cite.txt)

```text
sha256     bf1ece70dca93253f51e26c4d8954eb57fdf0b7c636137e26b6fe4dd5c12cb14
stateRoot  sha256-5afbaa3134b62b4488e6662e37c126512a6ef3c0dbc1a4ee2a31e7e53719f586
```

```sh
pnpm exec knolo receipt verify proof/sample.receipt.json --pack proof/skills.v5
pnpm exec knolo receipt cite proof/sample.receipt.json --pack proof/skills.v5
```

The receipt checks the integrity of one recorded query, `deadline last frame`. The tests independently exercise the game logic. For integration, see Knolo's [mount guide](https://github.com/HiveForensics-AI/knolo-core/blob/main/docs/guides/pack-share-mount.md) and [receipt guide](https://github.com/HiveForensics-AI/knolo-core/blob/main/docs/guides/receipt-bundle.md).

## License and provenance

[Apache-2.0](LICENSE) covers the original code, traces, documentation and pack. OpenAI Codex generated the material and ran automated checks at the entrant's direction. All examples use synthetic events. No player logs, private conversations or prior projects were imported.
