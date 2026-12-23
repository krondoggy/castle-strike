# Frontier tactics and faction balance

Run `node games/castlestrike/tests/battle-plan-balance.mjs --report` from the project root to refresh these results. Use `--smoke` for eight test games or `--ladder` for the fixed ladder comparison.

**252 of 252 battles** ended in a castle fall within 40 minutes of lane time. Both versions finished 126 of 126 paired fixtures. The tables show **baseline → battle plans**. Each pair used the same seed, starting factions, team size, difficulty and normal economy. The baseline switched off the new tactics, auras, synergies and associated AI planning. Both versions used hero talents, duels and objectives.

## Match length and outcomes

Normal difficulty covered all 15 captain matchups on both sides of the lane in every format. Seeds began at 2033 and increased by 17 per matchup. Team games included the normal allied draft. Duration includes interludes. Median time is shown in minutes and seconds. Winner and duration comparisons exclude unfinished games.

| Format | West wins | Winner changed | Median wave | Median duration | Games reaching a duel |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1v1 | 17/30 → 16/30 | 3/30 | 26.5 → 23 | 16:00 → 13:53 | 22 → 18 |
| 2v2 | 20/30 → 17/30 | 3/30 | 26 → 23.5 | 16:01 → 14:24 | 25 → 19 |
| 3v3 | 18/30 → 16/30 | 6/30 | 31 → 26.5 | 19:06 → 16:13 | 26 → 23 |

The winner changed in 12 of 90 completed regular pairs. The median change in matched duration was -69 seconds. The share of troops with a specific order was 67.3% across 32,517 regular deployments with battle plans.

| Order | Troop deployments | Share |
| --- | ---: | ---: |
| Hold the line | 9123 | 28.1% |
| Flank | 2536 | 7.8% |
| Escort | 1823 | 5.6% |
| Aggressive | 5418 | 16.7% |
| Siege focus | 2969 | 9.1% |
| Standard | 10648 | 32.7% |

## Siege pacing

Automatic damage scaling against structures started at 475 seconds in the baseline. New matches start scaling after the wave 20 duel (700 seconds of lane time). Gate health is unchanged. The table shows median time to the first breach on either side, sampled every five seconds of lane time. The last two columns count matches out of 30 with a breach before wave 20.

| Format | Outer breach | Inner breach | Early outer breach | Early inner breach |
| --- | ---: | ---: | ---: | ---: |
| 1v1 | 9:43 → 8:38 | 14:04 → 10:43 | 22 → 24 | 9 → 16 |
| 2v2 | 10:00 → 9:38 | 12:57 → 11:55 | 22 → 23 | 10 → 14 |
| 3v3 | 10:08 → 10:08 | 13:32 → 13:03 | 23 → 21 | 5 → 11 |

## Captain faction results

Each faction led ten games per format under each rule set. These results include the contribution of allies in 2v2 and 3v3. The final column gives the overall shift in percentage points.

| Faction | 1v1 wins | 2v2 wins | 3v3 wins | Win rate | Change (pp) |
| --- | ---: | ---: | ---: | ---: | ---: |
| Sunward | 6/10 → 7/10 | 5/10 → 5/10 | 5/10 → 8/10 | 53.3% → 66.7% | +13.3 |
| Cinderclan | 6/10 → 4/10 | 5/10 → 5/10 | 3/10 → 2/10 | 46.7% → 36.7% | -10 |
| Veilbound | 5/10 → 4/10 | 5/10 → 4/10 | 5/10 → 4/10 | 50.0% → 40.0% | -10 |
| Briarwild | 7/10 → 7/10 | 5/10 → 5/10 | 5/10 → 5/10 | 56.7% → 56.7% | 0 |
| Stormkin | 3/10 → 5/10 | 4/10 → 6/10 | 6/10 → 5/10 | 43.3% → 53.3% | +10 |
| Oathbound | 3/10 → 3/10 | 6/10 → 5/10 | 6/10 → 6/10 | 50.0% → 46.7% | -3.3 |

## Battlefield objectives

The 90 regular pairings produced 255 → 238 completed objectives and 125 → 96 duels. West won 55 → 49 matches. Longer battles can create additional opportunities.

| Objective | Events | West captures | East captures | Unclaimed |
| --- | ---: | ---: | ---: | ---: |
| Ancient Shrine | 90 → 90 | 49 → 50 | 41 → 40 | 0 → 0 |
| Mercenary Camp | 89 → 88 | 54 → 54 | 35 → 34 | 0 → 0 |
| Siege Outpost | 56 → 46 | 39 → 24 | 17 → 22 | 0 → 0 |
| Ancient Titan | 20 → 12 | 14 → 8 | 6 → 4 | 0 → 0 |
| Abandoned Mine | 0 → 2 | 0 → 0 | 0 → 2 | 0 → 0 |

## AI ladder

Each rank faced one normal captain from each faction in 1v1. Opposing factions rotate with rank and use the matching campaign seed. Each control uses the same opponent and rank bonuses.

| Opponent | Opponent wins | Winner changed | Median duration | Games reaching a duel |
| --- | ---: | ---: | ---: | ---: |
| Squire | 3/6 → 4/6 | 1 | 16:58 → 15:00 | 4 → 3 |
| Knight | 5/6 → 4/6 | 1 | 15:08 → 14:01 | 4 → 4 |
| Warlord | 4/6 → 3/6 | 1 | 11:39 → 13:39 | 2 → 5 |
| Tyrant | 6/6 → 6/6 | 0 | 10:36 → 11:51 | 2 → 3 |
| Conqueror | 6/6 → 6/6 | 0 | 12:25 → 13:05 | 3 → 3 |
| Emperor | 6/6 → 6/6 | 0 | 10:59 → 11:11 | 2 → 3 |

## Fixed ladder comparison

These 72 additional games use the new rules. Each opponent plays the same twelve 1v1 fixtures against a normal AI captain. Each captain faction faces two rivals. The matchups, seeds and AI personalities stay fixed while the opponent rank changes. Twelve games per rank give a first comparison.

| Opponent | Opponent wins | Games reaching a duel | Median wave |
| --- | ---: | ---: | ---: |
| Squire | 6/12 | 10 | 25 |
| Knight | 7/12 | 8 | 23.5 |
| Warlord | 7/12 | 10 | 22.5 |
| Tyrant | 9/12 | 7 | 21 |
| Conqueror | 10/12 | 5 | 18 |
| Emperor | 11/12 | 5 | 19 |

## Simulation cost

Two Node v24.19.0 workers on win32 x64 ran both versions of each fixture, alternating the order between fixtures. Each timing sample covers 50 uninterrupted lane ticks after wave 20. Values are wall-clock milliseconds per tick averaged over that batch. Each game runs at 10 simulation ticks per second. Rendering and input latency require separate device checks. Host load and differences in match length or army size affect these measurements.

| Format | Peak units | Late batches | p50 ms | p95 ms | p95 change |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1v1 | 128 → 212 | 1731 → 1202 | 0.357 → 0.394 | 0.912 → 1.687 | +85.1% |
| 2v2 | 156 → 123 | 1579 → 1248 | 0.317 → 0.345 | 0.780 → 0.778 | -0.3% |
| 3v3 | 188 → 185 | 2341 → 1813 | 0.384 → 0.406 | 1.167 → 1.215 | +4.1% |

## Follow-up checks

- Check early siege pushes across additional seeds. Games with a duel changed from 73 to 60 of 90.
- Replay Sunward (+13.3 percentage points) and Cinderclan (-10 percentage points) across more seeds. Ten games per format make individual matchups especially influential.
- Compare neighboring ranks across more matchups to separate the effects of scouting and gold bonuses.
- Profile Cinderclan vs Stormkin (1v1, seed 2152) on physical phones and laptops. This matchup reached 212 units with battle plans. The simulation timings cover combat and AI only.
