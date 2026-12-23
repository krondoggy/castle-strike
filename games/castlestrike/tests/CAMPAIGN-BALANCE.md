# The Six Crowns · Castle Strike

The updated game finished **120 of 120** normal AI duels and **12 of 12** sampled team battles before the 30-minute test limit. Median duel time was **19m 05s**. The longest duel lasted **27m 40s**. The limit stops the test harness only. In play a castle must fall.

## Match pacing

The original 30-duel benchmark produced 17 victories and 13 unfinished games. The same fixtures with new commanders and engines produced 28 victories. The final build finished all 30. The median elapsed time in that set, counting an unfinished game as 30 minutes, fell from 26m 38s to 18m 53s.

In the initial team sample, two of six 2v2 matches and three of six 3v3 matches were still going at the cutoff. Bridge artillery now rewards map control after minute 20. Each uncontested payday hits one tower for 20% of maximum health, then the castle for 8% once the towers are gone. The final 3v3 sample ended between 21m 50s and 26m 40s. All six engines appeared in each of those battles.

## Faction performance

| Faction | Regular formations | With legendary siege | Whole duels | Wins |
| --- | ---: | ---: | ---: | ---: |
| Sunward | 48.3% | 53.3% | 55% | 22/40 |
| Cinderclan | 50.3% | 57.5% | 45% | 18/40 |
| Veilbound | 48.6% | 49.2% | 60% | 24/40 |
| Briarwild | 54.4% | 46.7% | 52.5% | 21/40 |
| Stormkin | 46.9% | 50% | 42.5% | 17/40 |
| Oathbound | 51.4% | 43.3% | 45% | 18/40 |

The 540 regular trials cover three Keep tiers. The 180 siege trials add one engine to each side's existing Keep III formation with the same additional budget. Ties count half. The two columns cover different tiers, so subtracting them would give a misleading estimate of an engine's value. The [formation methodology](FRONTIER-BALANCE.md) describes the budgets and hero choices.

For the 120 complete duels, every pair of factions played on both sides with four starting seeds to rotate commander personalities. Each commander hired workers, upgraded the Keep, chose a formation, paid for troops and researched upgrades using the live simulation. Engines appeared in 104 duels and cast 3,828 specials. Peak lane population was 221.

The biggest opening correction was Cinderclan. Finishing a second flanking pair before hiring a Firecaller raised its score from 31.25% to 45% across the four sets. Stormkin now fields a Shaman earlier, and Oathbound clusters around its short-range shields. Veilbound won 24 of 40 duels. Stormkin lost six of eight against Briarwild. Those are useful matchups to watch in human playtests. These small deterministic samples cannot establish player win rates.

## Ladder pressure

Each rival faced a normal AI playing each of the six factions. The local ladder uses the exact scenarios offered in the menu. A separate 36-duel run matched factions on both sides and held seeds constant across ranks. Gold is mean rival income earned by 5m 50s in the local climb. The first two ranks receive no income bonus.

| Opponent | Local wins | Mean gold | Same-faction wins | Gold bonus |
| --- | ---: | ---: | ---: | ---: |
| Squire | 4/6 | 1,048 | 3/6 | 0% |
| Knight | 5/6 | 1,271 | 5/6 | 0% |
| Warlord | 5/6 | 1,461 | 6/6 | 10% |
| Tyrant | 6/6 | 1,863 | 6/6 | 20% |
| Conqueror | 6/6 | 2,273 | 6/6 | 30% |
| Emperor | 6/6 | 3,057 | 6/6 | 40% |

## Rendering and replay

The renderer batches the six engines in 54 draws. The full models total 18,416 triangles, falling to 11,592 at compact detail and 9,604 at distance. Combat tracks active Titans and Archons directly so ordinary casualties do not scan the whole army for passive effects. A rematch test retained zero previous match states.

The same 96-unit formation included all six engines at the bridge in daylight, in the storm and again at a breached castle. Daylight and storm used the same number of WebGL draws and triangles. Weather also draws on a separate canvas. The measurements below use Chrome with SwiftShader, five timed frames per scene after three warm-ups, and a synchronous GPU readback. Device names describe simulated layouts. Actual MacBook and phone frame rates still need hardware measurements.

| Viewport | Day draws | Storm draws | Storm triangles | Breach draws | Median storm frame |
| --- | ---: | ---: | ---: | ---: | ---: |
| Phone 390 × 844 | 191 | 191 | 291,942 | 177 | 89.9 ms |
| Laptop 1440 × 900 | 206 | 206 | 276,250 | 176 | 147.0 ms |
| Desktop 1920 × 1080 | 214 | 214 | 299,066 | 176 | 166.5 ms |

The final 924 simulations comprise 720 controlled formation trials and 204 complete matches. All 481 automated tests passed. Browser checks covered both ladder and custom play, match recovery, ranked and friend games, all six engine previews, and reduced-motion rendering.

## Reproduce

From the project root, run the following in PowerShell. Browser checks require Chrome and Playwright. Set `PLAYWRIGHT_MODULE` to the Playwright entry file if it is installed outside the repository.

```powershell
npm.cmd test
npm.cmd run test:frontier-balance
npm.cmd run test:frontier-balance -- --legends
foreach ($seed in 187..190) { npm.cmd run test:campaign-balance -- --seed $seed }
npm.cmd run test:campaign-balance -- --size 2 --parts 5 --part 0
npm.cmd run test:campaign-balance -- --size 3 --parts 5 --part 0
npm.cmd run test:campaign-balance -- --local
npm.cmd run test:campaign-balance -- --ladder
npm.cmd run test:campaign
npm.cmd run test:daylight
$env:PERF_FRAMES="5"
npm.cmd run test:frontier-performance
```
