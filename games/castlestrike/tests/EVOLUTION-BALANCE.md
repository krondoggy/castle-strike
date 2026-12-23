# Frontier balance pass

Reproduce with `node games/castlestrike/tests/evolution-balance.mjs --report`. The simulator uses fixed seeds and two workers. Timings vary by host. Run `--duels` for the hero tables alone.

## Castle battles

156 of 156 battles ended in a castle fall within 40 minutes of lane time. The normal sample includes all 15 faction pairs on both sides in all three formats. Seeds start at 2033 and advance by 17 per pair. Team games use the normal allied draft. Times include interludes. Cutoffs are excluded from victory and duration summaries.

| Format | Finished | West wins | Median wave | Median time | Reached duel | Peak units | Late batches | p50 ms | p95 ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1v1 | 30/30 | 17 | 26.5 | 16m 00s | 22 | 128 | 1731 | 0.193 | 0.494 |
| 2v2 | 30/30 | 20 | 26 | 16m 01s | 25 | 156 | 1579 | 0.192 | 0.485 |
| 3v3 | 30/30 | 18 | 31 | 19m 06s | 26 | 188 | 2341 | 0.227 | 0.695 |

Timings measure Node v24.19.0 on win32 x64. Each batch measures five simulated seconds of lane play after wave 20, divided by 50 ticks. The percentiles exclude interlude batches. Rendering, input latency and mobile frame rates need separate browser checks.

| Captain faction | 1v1 wins | 2v2 wins | 3v3 wins |
| --- | ---: | ---: | ---: |
| Sunward | 6/10 | 5/10 | 5/10 |
| Cinderclan | 6/10 | 5/10 | 3/10 |
| Veilbound | 5/10 | 5/10 | 5/10 |
| Briarwild | 7/10 | 5/10 | 5/10 |
| Stormkin | 3/10 | 4/10 | 6/10 |
| Oathbound | 3/10 | 6/10 | 6/10 |

Each ladder opponent faced a normal captain six times, cycling all six local challenges and rotating the friendly faction per rank. Small samples can reverse neighboring ranks.

| Opponent | Wins in 6 | Cutoffs | Median wave |
| --- | ---: | ---: | ---: |
| Squire | 3 | 0 | 27.5 |
| Knight | 5 | 0 | 24.5 |
| Warlord | 4 | 0 | 19 |
| Tyrant | 6 | 0 | 17.5 |
| Conqueror | 6 | 0 | 20.5 |
| Emperor | 6 | 0 | 18 |

## Duels and objectives in normal battles

125 duels finished. The teams drew in 0 of them. The team that won a decisive duel also won the match in 81 of 125 cases. Several duels can come from one match. Stronger teams may win both contests.

| Reward | Picks |
| --- | ---: |
| banner | 28 |
| treasury | 32 |
| reinforcements | 32 |
| fortification | 17 |
| arcane | 16 |

In 30 matched 1v1 runs with and without objectives, 2 changed winner. Objectives changed mean play time by -18.1 seconds. The change includes how commanders respond to a warning.

| Objective | West claims | East claims | Unclaimed |
| --- | ---: | ---: | ---: |
| shrine | 49 | 41 | 0 |
| camp | 54 | 35 | 0 |
| outpost | 39 | 17 | 0 |
| titan | 14 | 6 | 0 |
| mine | 0 | 0 | 0 |

### Sensitivity to the seed and opponent

An additional 90 normal matches start at seed 3571 with the same increments. Another 36 ladder games shift the opponent by two factions while keeping each challenge’s own seed. The last six columns count wins by each ladder opponent in six games.

| Field seed | West wins | West claims | Squire | Knight | Warlord | Tyrant | Conqueror | Emperor |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 2033 | 55/90 | 156/255 | 3 | 5 | 4 | 6 | 6 | 6 |
| 3571 | 44/90 | 107/259 | 3 | 5 | 4 | 6 | 6 | 5 |

These are reproducible AI outcomes under the sampled conditions. Human win rates, mixed team synergies and the best build for an individual hero need separate testing.

## Controlled hero duels

63,510 normal 1v1 duels cover all 30 heroes against all 29 other heroes, both sides. Every fight uses bridge cover and fire vents. Baseline uses no talents. At waves 20 and 30 each hero fights 2,088 times using nine balanced talent patterns with every combination of the two ultimates. Draws score half.

| Setup | Duels | West score | Draws | Both alive at time |
| --- | ---: | ---: | ---: | ---: |
| Baseline | 870 | 50.6% | 10 | 0 |
| Wave 20 | 31320 | 50.0% | 642 | 0 |
| Wave 30 | 31320 | 50.1% | 653 | 1 |

### Score by talent position at wave 30

| Tier | First | Second | Third |
| --- | ---: | ---: | ---: |
| Passive | 47.8% | 49.5% | 52.7% |
| Basic spell | 48.0% | 49.2% | 52.8% |
| Ultimate | 51.3% | 48.7% | – |
| Specialization | 51.6% | 50.0% | 48.4% |
| Legendary | 44.7% | 54.0% | 51.3% |

Choices share a slot across different hero kits. Overall scores can hide a strong individual match-up. The last two columns below split the wave 30 score by ultimate. The first head-to-head checks for human play are Aldric and Sylva, the extremes in this bot sample.

| Hero | Baseline | Wave 20 | Wave 30 | First ult | Second ult |
| --- | ---: | ---: | ---: | ---: | ---: |
| Aldric | 36.2% | 46.6% | 57.7% | 56.6% | 58.8% |
| Aurelia | 55.2% | 52.1% | 47.7% | 45.5% | 49.9% |
| Cassian | 48.3% | 46.3% | 49.8% | 50.7% | 48.9% |
| Bryn | 55.2% | 45.5% | 48.4% | 45.6% | 51.2% |
| Lucan | 63.8% | 51.0% | 48.0% | 59.0% | 37.0% |
| Korr | 48.3% | 51.5% | 45.8% | 44.5% | 47.1% |
| Varka | 53.4% | 53.4% | 47.4% | 43.5% | 51.2% |
| Drogan | 47.4% | 51.5% | 51.1% | 57.7% | 44.6% |
| Razka | 34.5% | 49.3% | 51.2% | 47.3% | 55.0% |
| Mogran | 48.3% | 44.4% | 54.3% | 51.4% | 57.1% |
| Morvath | 32.8% | 48.2% | 51.9% | 49.0% | 54.9% |
| Nyxara | 50.0% | 49.5% | 50.0% | 46.0% | 54.1% |
| Vargul | 69.0% | 52.2% | 55.1% | 58.7% | 51.5% |
| Vesper | 58.6% | 50.3% | 45.3% | 47.6% | 42.9% |
| Ossian | 36.2% | 52.4% | 50.0% | 57.9% | 42.0% |
| Sylva | 51.7% | 61.4% | 40.5% | 41.5% | 39.6% |
| Faelan | 43.1% | 45.0% | 53.3% | 60.6% | 46.0% |
| Linnet | 51.7% | 48.1% | 43.3% | 38.4% | 48.2% |
| Mira | 81.0% | 54.5% | 49.5% | 62.7% | 36.4% |
| Rowth | 37.9% | 44.0% | 51.9% | 54.6% | 49.2% |
| Tor | 37.9% | 50.3% | 49.1% | 48.3% | 49.9% |
| Astrid | 67.2% | 49.5% | 51.3% | 60.9% | 41.8% |
| Orrin | 17.2% | 40.5% | 49.4% | 39.2% | 59.6% |
| Skadi | 69.0% | 53.9% | 46.7% | 48.4% | 45.0% |
| Fenrik | 48.3% | 52.0% | 53.5% | 57.0% | 50.0% |
| Iselle | 34.5% | 51.6% | 50.6% | 47.8% | 53.5% |
| Sera | 59.5% | 48.2% | 52.3% | 59.6% | 45.0% |
| Cael | 43.1% | 52.7% | 48.2% | 51.0% | 45.4% |
| Ilyra | 74.1% | 54.6% | 53.1% | 53.3% | 52.9% |
| Garron | 46.6% | 49.6% | 53.4% | 55.2% | 51.6% |

