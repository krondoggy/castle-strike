# Frontier faction balance

The [Six Crowns report](CAMPAIGN-BALANCE.md) covers the current 66-card roster, the AI ladder, full matches, bridge artillery and rendering checks. The original 60 regular troops are measured separately below.

The tuning pass changed combat statistics for 39 of the 60 troops. The six faction scores now span **46.9% to 54.4%**, down from a **36.7% to 71.1%** range. This measures combat in controlled formations. Human win rates, economic strategy and team coordination need separate playtesting.

## Isolated marches

Each version played 540 encounters. The 15 cross-faction pairings each ran on both sides at three Keep tiers, with three formations and two sets of budgets. Each faction faced 180 encounters. A side scores one point if it alone has troops standing, half for a draw and zero for a loss. A timeout with surviving troops on both sides counts as a draw. The baseline recorded 11 draws and the tuned version recorded seven.

| Faction | Before | After | Keep I after | Keep II after | Keep III after |
| --- | ---: | ---: | ---: | ---: | ---: |
| Sunward | 66.4% | 48.3% | 40.0% | 60.0% | 45.0% |
| Cinderclan | 36.9% | 50.3% | 45.0% | 56.7% | 49.2% |
| Veilbound | 36.7% | 48.6% | 48.3% | 40.8% | 56.7% |
| Briarwild | 39.4% | 54.4% | 43.3% | 58.3% | 61.7% |
| Stormkin | 49.4% | 46.9% | 57.5% | 40.0% | 43.3% |
| Oathbound | 71.1% | 51.4% | 65.8% | 44.2% | 44.2% |

Sunward lost some late splash damage and gained stronger opening infantry. Cinderclan gained sturdier Grunts and longer Dartling range. Veilbound gained stronger midgame troops, particularly Sirens and Reapers. Briarwild gained sturdier beasts and stronger siege. Stormkin traded some early ranged durability for a stronger Tor and Storm roc. Oathbound shifted power from opening infantry and bows into Iselle, Seraphs and late attackers. Recruitment costs, resource rates and spell descriptions stay unchanged.

**Watch in playtests.** Oathbound still scores 65.8% at Keep I, down from 98.3%. Its matchup against Stormkin scores 70.8% across tiers. Briarwild scores 69.4% against Oathbound. In a separate 180-encounter run with all heroes Legendary, the range was 40.8% for Oathbound to 60.0% for Veilbound.

All 120 Legendary deployments in the tuned single-wave set triggered their ultimate. Repeating the fixed formations with a second seed gave the same 540 outcomes. To test additional uncertainty, vary formation, tech or army composition. Multiple seeds alone added no independent matchup coverage here.

## Faction formations

In another 540 isolated marches, each commander used **Form up** before deployment. Armies, budgets, traditions and hero choices stayed the same. Five encounters ended in draws. These scores measure both the troop statistics and the positioning each faction gets from its flag.

| Formation | Keep I | Keep II | Keep III | Overall |
| --- | ---: | ---: | ---: | ---: |
| Sunward · Sunwall | 66.7% | 43.3% | 50.0% | 53.3% |
| Cinderclan · Twin Fangs | 38.3% | 62.5% | 50.0% | 50.3% |
| Veilbound · Grave Host | 45.0% | 53.3% | 63.3% | 53.9% |
| Briarwild · Briar Crescent | 63.3% | 57.5% | 43.3% | 54.7% |
| Stormkin · Thunder Screen | 41.7% | 53.3% | 45.0% | 46.7% |
| Oathbound · Vowguard Diamond | 45.0% | 30.0% | 48.3% | 41.1% |

Vowguard Diamond struggled most at Keep II. Splitting the group into two diamonds brought its overall score down to 34.4%, so the formation keeps a single center. Oathbound already scores 65.8% at Keep I in the standard tests. Test hand-placed troops against the diamond before raising base stats. The formations are optional and players can move individual troops after applying one.

## Repeated waves

The first budget set ran another 270 encounters per version with reinforcements for 175 seconds. A destroyed castle takes priority. Otherwise, the side with more total building HP gets the point. Equal remaining HP earns half. **162 of 270 tuned encounters tied**, compared with 123 before. Only one castle fell in each version. The narrower pressure scores partly reflect the increase in ties.

| Faction | Pressure before | Pressure after |
| --- | ---: | ---: |
| Sunward | 58.9% | 46.7% |
| Cinderclan | 37.2% | 43.3% |
| Veilbound | 43.9% | 56.7% |
| Briarwild | 48.3% | 54.4% |
| Stormkin | 42.8% | 42.2% |
| Oathbound | 68.9% | 56.7% |

## Reproduce the comparison

From the project root, run the following commands.

```sh
node games/castlestrike/tests/frontier-balance.mjs --before
node games/castlestrike/tests/frontier-balance.mjs
node games/castlestrike/tests/frontier-balance.mjs --before --repeat --set 1
node games/castlestrike/tests/frontier-balance.mjs --repeat --set 1
node games/castlestrike/tests/frontier-balance.mjs --hero-stage 3
node games/castlestrike/tests/frontier-balance.mjs --presets
```

The simulator uses the production Frontier engine with two fixed commanders. Both sides receive identical gold and lumber caps, with the same allowance for buildings and the protected first hire. Each spends at least 95% of the troop gold budget. Actual lumber use varies with role. All recruits and upgrades go through the normal purchase checks. No extra income is spent. All 60 cards appear across the fixtures.

The simulator jumps to waves 1, 5 and 11. Line, wing and spread formations use different budgets. At Keep III the isolated battles test hero forms I, II and III respectively. The two sets use opposite talent roots. Line and wing formations choose military traditions from Keep II onward. Spread formations keep the base traits. The isolated test removes future reinforcements after launch and stops after 90 seconds at most. The pressure test leaves the formations in place and lets heroes evolve on each march.

`--before` restores the old fields from `frontier-baseline.json` in the test process only. Both versions use the same hero rules. `--out results.json` saves the exact rosters, costs, seeds and outcomes. `--seeds 2` adds a second reproducible combat seed. The default uses one seed per scenario.
