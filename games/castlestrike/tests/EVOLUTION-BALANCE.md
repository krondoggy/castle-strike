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
| Baseline | 870 | 49.9% | 20 | 0 |
| Wave 20 | 31320 | 50.3% | 791 | 0 |
| Wave 30 | 31320 | 50.2% | 670 | 0 |

### Score by talent position at wave 30

| Tier | First | Second | Third |
| --- | ---: | ---: | ---: |
| Passive | 50.4% | 49.8% | 49.8% |
| Basic spell | 49.6% | 48.7% | 51.7% |
| Ultimate | 50.0% | 50.0% | – |
| Specialization | 51.0% | 46.8% | 52.3% |
| Legendary | 46.7% | 52.6% | 50.7% |

Choices share a slot across different hero kits. Overall scores can hide a strong individual match-up. The last two columns below split the wave 30 score by ultimate. The first head-to-head checks for human play are Aurelia and Aldric, the extremes in this bot sample.

| Hero | Baseline | Wave 20 | Wave 30 | First ult | Second ult |
| --- | ---: | ---: | ---: | ---: | ---: |
| Aldric | 31.9% | 47.5% | 43.3% | 36.4% | 50.2% |
| Aurelia | 32.8% | 51.0% | 55.2% | 51.7% | 58.6% |
| Cassian | 48.3% | 49.6% | 48.9% | 52.8% | 45.1% |
| Bryn | 41.4% | 51.5% | 55.0% | 47.7% | 62.3% |
| Lucan | 64.7% | 52.6% | 46.4% | 51.6% | 41.1% |
| Korr | 38.8% | 44.9% | 46.6% | 40.7% | 52.5% |
| Varka | 55.2% | 59.5% | 51.6% | 51.6% | 51.6% |
| Drogan | 63.8% | 40.9% | 48.7% | 50.3% | 47.0% |
| Razka | 75.9% | 45.9% | 44.5% | 45.1% | 44.0% |
| Mogran | 79.3% | 53.2% | 48.9% | 43.0% | 54.8% |
| Morvath | 36.2% | 47.2% | 45.3% | 42.8% | 47.9% |
| Nyxara | 44.8% | 55.0% | 53.5% | 55.5% | 51.6% |
| Vargul | 56.0% | 42.7% | 49.3% | 54.8% | 43.7% |
| Vesper | 65.5% | 54.4% | 51.4% | 52.5% | 50.3% |
| Ossian | 51.7% | 42.2% | 46.5% | 48.5% | 44.5% |
| Sylva | 47.4% | 57.1% | 55.1% | 51.1% | 59.1% |
| Faelan | 42.2% | 41.6% | 47.7% | 53.0% | 42.3% |
| Linnet | 55.2% | 55.4% | 53.7% | 50.6% | 56.8% |
| Mira | 48.3% | 51.8% | 53.8% | 57.6% | 50.1% |
| Rowth | 66.4% | 53.1% | 51.7% | 58.9% | 44.6% |
| Tor | 42.2% | 48.7% | 49.4% | 50.8% | 47.9% |
| Astrid | 55.2% | 56.1% | 54.7% | 53.0% | 56.5% |
| Orrin | 37.9% | 49.8% | 48.3% | 39.4% | 57.1% |
| Skadi | 55.2% | 56.1% | 54.8% | 56.8% | 52.7% |
| Fenrik | 53.4% | 43.2% | 44.9% | 49.2% | 40.6% |
| Iselle | 33.6% | 45.4% | 43.9% | 39.4% | 48.5% |
| Sera | 46.6% | 46.6% | 54.8% | 65.2% | 44.3% |
| Cael | 46.6% | 54.0% | 51.9% | 50.8% | 53.0% |
| Ilyra | 38.8% | 55.6% | 54.2% | 48.4% | 60.1% |
| Garron | 44.8% | 47.3% | 46.0% | 51.1% | 40.9% |
