# Castle Strike

[Play Castle Strike on GitHub Pages](https://krondoggy.github.io/castle-strike/games/castlestrike/skirmish/). Defend one tower and one castle. Each commander has their own formation and treasury. **Full map** shows the friendly camps. Enemy formations stay hidden until their troops march.

## Direct Strike rules

Every new battle, offline and online, uses these rules. They follow the pace and prices of the Warcraft 3 map Direct Strike, with Castle Strike's own factions, art and code. The numbers are in `direct.js` and `muster.direct` marks a battle that uses them.

| Rule | Value |
| --- | --- |
| Starting gold | 280 |
| Income | 50 gold every 10 seconds, one coin at a time |
| Gold mines | Up to 4 at 150, 200, 250 and 300 gold. Each adds 5 gold every 10 seconds. 90 seconds between mines |
| Bridge | 5 gold every 10 seconds for each commander. Cross midfield and defeat all enemy crossers to claim it. Each fighter counts until death. During a contest the previous holder keeps earning the bonus |
| Keep | Keep II costs 250 gold and Keep III costs 400. Each takes 45 seconds |
| Troops | Bought once, march with every wave. Each copy fights for 130 seconds |
| Refund | Full price until the troop has marched, then 75% |
| Heroes | Up to three different heroes per commander at 500, 450 and 400 gold. The second needs Keep II and the third Keep III. A new hero takes 30 seconds to arrive. Each stays until it falls and returns with your next march. Heroes stop at level 10. Stronger enemies give more experience, melee heroes learn 10% faster and nearby heroes split it |
| Defenses | One 2,400 HP tower and one 8,000 HP castle per side, both with 10 m range. The tower fires every 0.3 seconds and the castle every 0.5 seconds |
| Tower bounty | 150 gold and 75 crystals to every enemy commander |
| Crystals | 100 at 2:00, then 100 a minute for every commander. They only pay for mercenaries |
| Siege guns | From 30 minutes, only to end a stalemate |

### Troops, counters and upgrades

New games use `muster.fieldV2`. Each formation starts behind its own castle. The castles are 124 m apart, with towers 68 m apart. Most units move at 3.84 m/s. Ground troops steer around both buildings before they reform. A front-rank Sun Guard takes about 19 seconds to cross midfield on an empty road. Artillery has 11.4 m of reach, enough to fire from beyond tower range. See `src/field-rules.js` and `src/direct-units.js` for movement, health, attacks and prices.

**Scout advice** starts with what your current Keep can train. A clear counter has a measured margin above 15 percentage points in remaining health at comparable gold. A close fight falls within 15 points either way. A fallback trails by more than 15 points. If a higher Keep unlocks a winning matchup, the scout shows which troop to unlock. The guide estimates matchups against heroes, mercenaries and legendary units from combat types.

Run `node scripts/measure-counters.mjs` after a balance change. It tests 54 regular troops at 1,200 and 2,400 gold, swaps sides and writes `field-odds.js`. Each trial stops on elimination, the first intervention by a defense or the time limit. Unit composition, placement, upgrades and reinforcements can change a battle. Older recordings and saves still use `odds.js`, their original timing and the original defenses.

| Attack | Light | Medium | Heavy | Fortified | Hero | Unarmored |
| --- | --- | --- | --- | --- | --- | --- |
| Normal | 100% | 150% | 100% | 70% | 100% | 100% |
| Piercing | 200% | 75% | 100% | 35% | 50% | 150% |
| Magic | 125% | 75% | 200% | 35% | 50% | 100% |
| Siege | 100% | 50% | 100% | 150% | 50% | 150% |
| Hero | 100% | 100% | 100% | 50% | 100% | 100% |
| Chaos | 100% | 100% | 100% | 100% | 100% | 100% |

Each troop unlocks at Keep I, II or III and has one upgrade of its own, bought once under **Upgrades → Unit upgrades** for every copy. It starts with the next march. The Armory opens at Keep I, and each Keep level allows two more ranks per path. Never tune these numbers after release without a new match flag, because saves and replays run the battle again.

### Mercenaries

Twelve mercenaries from four camps are open to every faction (key **C**). They cost gold and crystals, unlock at Keep I, II and III, and each kind has a limit per commander. They march with every wave like other troops, but take no ranks, traditions or upgrades. Stats, traits and specials are in `src/mercenaries.js`, figures in `src/look-free.js`. `node scripts/render-mercs.mjs out.png` paints the portrait sheet from those figures. Convert it to `assets/war-mercs.webp`.

There are no peasants, houses, lumber, gates, flank objectives or bridge duels in these battles. The town traditions add to the flat income instead of deliveries (`TOWN_BONUS` in `direct.js`).

All commanders share the same flat income, so the ranked AI tiers differ by how soon they build mines, how fast they decide and extra gold of 10% (Knight) to 50% (Emperor). See `DIRECT_BONUS` and `DIRECT_PLAN` in `ai-tiers.js`.

Sections below that cover walls, flank objectives, castle defenses, the siege workshop, houses, peasants, the wave 5 draft, bridge duels and duel rewards describe battles saved before these rules. They still load and replay under their own rules.

## Starting a match

**VS AI → Local AI ladder** opens The Six Crowns. Only copies of the site without a ranked arena show it. Everywhere else the ranked ladder below takes its place, with the same rivals. Local crowns keep their levels and honors but don't count toward the ranked ladder. Each rank offers six named rivals, one from each faction. Beat any one of them to unlock the next rank. Pick a different rival to try another army or replay the same matchup to improve your best time. Earlier crowns retain credit for their original rivals. Local results, streaks and times stay in this browser. The online ranked ladder tracks its own progress and rating.

| Crown | Default rival | What changes |
| --- | --- | --- |
| Squire | Sunward Tactician | Reacts to visible threats |
| Knight | Cinderclan Aggressor | Remembers the previous march |
| Warlord | Briarwild Guardian | Expands quickly and spreads out against splash damage |
| Tyrant | Stormkin Aggressor | Expands hard and hunts siege units |
| Conqueror | Oathbound Tactician | Builds a huge economy and plans purchases around deliveries |
| Emperor | Veilbound Architect | Grows at full speed and sends artillery toward the weaker towers |

In custom 2v2 or 3v3, tap the wave counter or press **Tab**. Ask each ally to attack, hold the line, counter the opposing army or go after towers. Orders guide their next purchases for one rotation. Choose **Act freely** to cancel early.

### Commander and faction mastery

Open the commander portrait on the main menu to see your record with each faction, change your title and portrait, or choose colors for banners, armor and defenses. These changes are cosmetic. There are five mastery ranks per faction and nine achievements.

After deploying troops, earn 100 XP for a win or 40 for a loss, plus 2 per full minute up to 40 extra. A commander level takes 160 XP. The faction you played earns the same XP toward mastery. Practice, friend invites and watching replays grant no XP.

The first win over each local rival adds 50 XP. Defeat all six in a rank for another 100 XP. Each Emperor has a separate challenge worth 75 XP the first time you complete it. For example, beat the Stormkin Emperor after your legendary siege engine fires its special attack. You can return for a missed challenge after earning the crown.

### Siege and weather

The sun and moon dial beside the wave timer shows the time in the valley. Battles start at 11 AM. One full day takes six minutes of battle time. The clock stops during hero selection and duels and follows the action when you rewind a replay.

Watch the lamps come on at dusk and the mist lift after dawn. Light, wind, rain and lightning leave visibility rules and combat stats unchanged. Craters and ruined defenses mark the fighting. Losing the last tower exposes a castle under siege.

New Frontier battles have a 28-meter crossing. Both sides contest its full length. Each pair of towers guards a wall across the lane. The doors open for all allied commanders, including other factions. The barrier holds enemy troops, flyers and summons until the wall falls. You can hit it along any file. Breaches are permanent.

Each tower covers its half of the standing wall. Both can hit troops attacking the center. Artillery can bombard the wall from beyond ordinary tower fire. Counterbattery lets the towers return fire against siege engines, but a trebuchet at full range stays safe. After a breach, each tower defends only its immediate surroundings.

The outer gate has 2,800 HP and the inner gate has 3,400 HP. Gates take 14% of ordinary attack damage, 320% from siege engines including legends, and 640% from rams. Late-match pressure can double those amounts. Select a castle under attack to jump to the threatened line.

After 20 minutes, the team holding the bridge fires a siege gun every ten seconds. Each shot takes 20% of the nearest gate or tower's maximum health. With all defenses down, each shot takes 8% of the castle's maximum health. Send troops onto the crossing to stop enemy fire. The match ends when a castle falls. Previous saves and replays retain their original defenses.

Upgrade to **Keep III** and select the gold-framed card or press **L**. Each engine costs 720 gold. Place one per commander. A survivor stays in battle and a destroyed engine returns with the next march. The Armory improves engines. Their special attacks are available from the first march.

| Kingdom | Engine | Signature attack |
| --- | --- | --- |
| Sunward | Imperial Colossus | Gatebreaker deals triple damage to defenses and scatters shrapnel |
| Cinderclan | War Mammoth | Earthshaker tramples and stuns a cone of enemies |
| Veilbound | Grave Titan | Gravesplitter gains damage from up to six fallen troops |
| Briarwild | Ancient Worldtree | Elder forest heals allies and roots enemies |
| Stormkin | Tempest Leviathan | Thunderfront strikes groups from the air |
| Oathbound | Celestial Archon | Mass resurrection recalls up to three fallen regulars for 20 seconds |

### Flank objectives

In a new Frontier battle, move troops into the highlighted part of the formation before their march. The top three rows send troops north and the bottom three send them south. The other files keep pushing the lane. Free placements use the center of each unit. Troops already marching keep their assignment even if you edit the next formation.

Look for the first warning at wave 8 in 1v1 and 2v2, or wave 7 in 3v3. Tap or hover over the badge for the reward. Allow about one wave for the trip from the castle. An objective stays open for up to 64 seconds of battle time. Once it ends, the surviving troops resume the push automatically. Direct hero control is still limited to duels.

| Wave | Flank | Objective | Reward |
| ---: | --- | --- | --- |
| 10 | North | Ancient Shrine | 10% more attack damage for troops deployed over the next three waves |
| 15 | South | Abandoned Mine | Each allied commander gets 6 gold every 10 seconds for a minute |
| 25 | North | Siege Outpost | One free faction siege engine for up to 60 seconds |
| 35 | South | Ancient Titan | A Titan fights for your team for up to 65 seconds |

The cycle repeats from wave 45, alternating sides and leaving duel waves clear. For the shrine, outpost and mine, hold the ring uncontested. One troop needs eight seconds to claim a fresh site. Up to four speed the capture. Both sides in the ring freeze progress. Summons can contest but cannot claim a site.

At the Titan, troops automatically fight the neutral defenders, who strike back. Whichever team deals more damage when they fall wins the reward. A tie or timeout awards nothing. Check the battle report for each result. Practice and older saves keep their original rules.

### Castle defenses

Open **Keep → Siege** in a new Frontier battle. When the first allied commander reaches Keep II and again at Keep III, the shared castle gains 1,000 maximum HP and 8 damage per shot. These upgrades preserve existing damage. A commander who buys defenses spends their own gold and lumber. Each purchase covers both lines for the whole team. Fallen defenses stay down.

| Defense | Keep | Gold | Lumber | Effect |
| --- | --- | ---: | ---: | --- |
| Iron plating | II | 220 | 65 | Standing gates gain 35% health and take 15% less damage |
| Wall archers | II | 260 | 45 | Four arrows per standing gate every three seconds, prioritizing siege |
| Counterbattery | III | 320 | 65 | Towers engage siege engines at 19 m and deal 60% more damage to them |
| Tower magic | III | 360 | 85 | Each standing tower uses your team's faction ability every eight seconds |

Sunward chapels heal and shield defenders. Cinderclan cauldrons rain burning pitch. Veilbound ramparts raise Boneguards. Briarwild roots attackers and repairs a gate. Stormkin lightning slows groups. Oathbound towers summon shielded Vigils.

### Siege workshop

At Keep II, select **Siege workshop** to recruit a machine at your faction's regular artillery price. Use the formation dropdown or select an existing machine on the board and choose **Refit** to change its equipment for free. The next march uses the new equipment. Rank, training and service records carry over. Legendary siege units keep their unique weapons.

| Machine | Best position | Role |
| --- | --- | --- |
| Battering ram | Front | Armored melee engine that hits gates twice as hard per damage point as regular artillery |
| Trebuchet | Rear | Bombards walls from 22 m, beyond counterbattery range. Screen it against cavalry |
| Siege tower | Front | Sends two faction infantry through a breach for 18 seconds, once per march |
| Field engineers | Near other machines | Repair the most damaged nearby engine for 85 HP every three seconds and grant two seconds of haste |

The Academy's artillery lessons add 8% attack damage per level to rams and siege towers, or 15 HP per repair to engineers. Trebuchets retain the faction's artillery spells. Formations remember each machine's equipment.

### Custom battles

Open **vs AI → Custom battle** to choose a faction, battle size and difficulty. Choose each ally and rival, or leave their factions on **Auto**. Auto fills the remaining seats without repeating a faction. Pick the same faction on both sides for a mirror match. Hard AI can use your last deployed wave to choose a counter even after the road clears.

Select **New battle** and choose your opening orders. The briefing shows the cost before you commit. **Begin battle** pays for your orders at the usual prices. **Back** leaves your existing save intact. **Continue** resumes in the same browser. Older saves use 3v3.

| Opening | Workers | Formation |
| --- | --- | --- |
| Manual (default) | None | Empty |
| Economy | Miner and woodcutter | One frontliner |
| Vanguard | Miner | A frontliner with a ranged troop behind it |

In Vanguard, Sunward starts with Sunwall protection and Cinderclan pairs its troops on a flank for Pack Hunt. Drag the troops to adjust their positions. Ranked and friend matches use manual orders.

Every new battle opens with a 30-second countdown and short instructions. The battle clock stays at zero and nobody can buy anything until it ends. Against the AI, closing the instructions starts the battle right away. Online, it starts for everyone once all players have closed them or the countdown ends. Practice, replays and battles already under way skip it.

The first wave marches automatically after **35 seconds** of game time, even if your formation is empty. Choose a troop card to open the formation and place it before the countdown ends. Later waves follow every 35 seconds. One commander per side marches each wave.

| Format | AI allies | Your first three marches |
| --- | --- | --- |
| 1v1 | None | 0:35, 1:10, 1:45 |
| 2v2 | Rowan | 0:35, 1:45, 2:55 |
| 3v3 | Rowan and Vale | 0:35, 2:20, 4:05 |

## Online play

Select [Play with friends](https://krondoggy.github.io/castle-strike/games/castlestrike/skirmish/#invite) for an unranked match. Your lobby opens with a link to send. You can switch apps to send it: the lobby stays open for ten minutes while you are away. Your friend opens the link, creates a commander if they don't have one, and takes a seat. Up to six friends fit in a lobby. It grows from 1v1 to 2v2 and 3v3 as they join, and the host can pick a larger size. Everyone picks a faction and a team, and the host starts. Put everyone on one team to fight the AI together. AI commanders play the seats left open.

Reload to reconnect to a battle. If a player is gone for a minute while a teammate is still playing, the AI leads their army until they return. A player who leaves on purpose hands their army over for good, and a side with no players left loses. Afterwards everyone returns to the lobby and can play again.

### Ranked matchmaking

Open **Online** on the [arena server](../../../README.md#ranked-play) and create a commander. Select **Find a match**, choose 1v1, 2v2 or 3v3, and start the search. The arena looks for someone within 100 Elo and widens the range by 5 every second. After a minute it accepts anyone waiting for the same battle size and offers an AI battle instead. Two players who just fought each other wait up to 30 seconds for a different rival. Keep the lobby open while you search. Both players have 45 seconds to confirm **Ready**. If your rival cancels or never confirms, you go back to the search with your waiting time intact.

### Ranked challenges

To fight someone in particular, open **Challenges** in the lobby and keep it open so other commanders can find you. Choose your format, then press **Challenge** beside another commander or enter their name. Challenges expire after 90 seconds. Once your opponent accepts, the arena assigns each side a different random faction.

One human leads each side. The server picks AI allies for larger games. Each captain sees their own forces march from left to right. Both players in a challenge have 90 seconds to confirm **Ready**. Cancelling before the start costs no points. During battle, there is no pause or speed control. Reload to reconnect in the same browser. Resigning or disconnecting for 60 seconds forfeits the match. A simultaneous disconnect or a one-hour stalemate ends the match without awarding points.

Each format starts at 1,000 Elo. Two equally rated players exchange 16 points. Upsets earn more. After a ranked win or loss, the main menu shows the updated leaderboard for that format. The menu shows the top 10 and the lobby shows the top 100. A browser cookie provides access to your commander. Clearing cookies or closing a private browsing session loses access.

The **Ranked AI ladder** has its own rating. Beat the Squire to unlock the Knight, then beat each new opponent to advance. Each tier has six named rivals, one per faction. The arena draws one you have not beaten yet and keeps the ones you have beaten on your commander. The leaderboard sorts by the strongest AI you have beaten, then by rating. Custom battles and friend invites leave all four ratings unchanged.

## Your base

Each commander has a base measuring 96 by 60 meters behind the formation yard. Two mine entrances and a forest sit roughly 50 meters behind the keep. All commanders start with **300 gold, 100 lumber, one house and zero peasants**. Select the keep, either resource site or press **K** to hire a miner or woodcutter. Each costs **75 gold**. The keep reserves 75 of your starting gold until you hire a peasant or have ten troops. You can refund the last hire until that peasant delivers a load or the first wave marches, whichever comes first.

### Kingdoms and traditions

Select **? → Factions & traditions** on the main menu to compare the six Keeps and their bonuses before choosing a faction.

Your faction determines the look of the Keep, Armory, Academy, houses, workers and trade stalls. Watch for a miner's pick or a woodcutter's axe at the work site and a load on the return trip. Construction briefly adds scaffolding around a new building. At Keep II the blacksmith goes to work and the first roads are paved. Keep III extends the stone paths through the market and opens the Academy.

Open **Keep → Traditions** to preview both choices. At **Keep II** each commander can adopt one for the rest of the match at no extra cost. Battle traditions apply to troops on future marches. Economic effects begin when you choose them. The scouts show a rival's choice only after that commander marches again.

| Faction | Battle | Economy |
| --- | --- | --- |
| Sunward | **Dawn Bastion** gives infantry screening a Sunwall ally a 55 HP shield for 41 seconds. | **Guild Charter** adds 1 gold per house to each miner’s load, up to 4. |
| Cinderclan | **Bloodrage** increases Pack Hunt troops’ basic attack damage by 4% per previous attack, up to 20%. | **War Spoils** pays 6 gold and 3 lumber for each of your first 5 troop kills per wave. Summons do not count. |
| Veilbound | **Soul Feast** raises Soul Harvest to 50 HP and extends its range to 8 meters. | **Grave Tithe** adds 1 gold per miner’s load for every 3 permanent troop losses after adoption, up to 5. Summons do not count. |
| Briarwild | **Twin Bloom** heals a second wounded ally within 6 meters for 30 HP. | **Deep Roots** adds 4 lumber per woodcutter’s load. Assign two or more woodcutters to add 2 gold per miner’s load. |
| Stormkin | **Forked Current** arcs to two additional foes within 6 meters for 22 magic damage each. | **Rune Foundry** adds 2 gold per sawmill rank to miner deliveries and 2 lumber per mine rank to woodcutter deliveries. |
| Oathbound | **Sanctuary** grants up to three wounded allies within 7 meters a 70 HP shield for 5 seconds. | **Pilgrim Road** adds 1 to each delivery per hero or Rank III troop in formation, up to 4. Each troop counts once. |

### Houses and population

Each house has **10 places**. Each peasant and each troop in your formation uses one place. For example, three miners, one woodcutter and six troops fill the first house. Later waves, surviving troops, promotions and summons use no extra places.

Select the houses on the map or open **Peasants & houses** at the keep. **Build house +10** costs **100 gold and 50 lumber**. You can own **10 houses for a total of 100 places**. Split those places however you like. You can field 80 troops with 20 peasants, go all the way to 100 troops, or hire 100 peasants. Dismiss troops or peasants to free up places. Dismissing a peasant after the refund window returns no gold. Older Frontier saves receive enough houses for the existing population.

Use **+** and **-** to change jobs, or upgrade the mine and sawmill. Each site shows the amount and arrival time of the next delivery. Select **Keep upgrades** to review new recruits.

The timer, workers and battles keep running while you visit the keep, Armory or Academy. The balances, countdowns and purchase buttons update as deliveries arrive. In solo play, after the opening countdown, use **Space** or **Pause** to stop the clock.

### Funding your army

Each peasant walks out, gathers for three seconds and carries the load home. A round trip takes 19 to 23 seconds. **You can spend a load only after it reaches the keep.** Press **B** to visit the base, then tap a mine or the forest to reassign one peasant for free. Workers finish their current delivery before changing jobs. Select **Formation** to return to your troops.

Your first miner earns about 60 gold per minute. Four trips (about 1 minute and 20 seconds) cover the 75 gold hire. A woodcutter hired first brings back about 33 lumber per minute. The forecast counts deliveries due **before your next march**, including queued job changes. A load arriving exactly as you march is too late to spend on that wave. The forecast excludes the separate bridge bonus of 4 gold every 10 seconds.

Each keep tier unlocks one rank at both the Mine and Sawmill. Buy ranks separately, in order. Each rank adds three to every matching load delivered for the rest of the match, including loads already on the way home.

| Rank | Mine upgrade | Gold per miner trip | Sawmill upgrade | Lumber per cutter trip |
| --- | --- | ---: | --- | ---: |
| Base | No upgrade | 20 | No upgrade | 12 |
| I | 70 gold + 30 lumber | 23 | 50 gold + 25 lumber | 15 |
| II | 180 gold + 100 lumber | 26 | 100 gold + 60 lumber | 18 |
| III | 270 gold + 160 lumber | 29 | 145 gold + 95 lumber | 21 |

Try hiring one miner and placing a Sun Guard and a Skylark. That leaves 15 gold and 100 lumber before deliveries. Troops and siege engines cost only gold and march again for free. Save lumber for houses, Keep upgrades, industry and defenses. Dismissing a troop refunds all its gold before the first wave and 75% rounded down afterward. AI commanders pay for their own workers and upgrades. Existing saves and replays retain their original recruitment costs. Start a new Frontier match to play from zero peasants.

## Formations and bases

Use the **bookmark** in the formation editor to save up to 12 named armies per faction. Each plan remembers placement, orders, siege equipment, promotions and veteran paths. Export a code to share it or import one from another browser.

**Auto-build formation** moves existing troops and spends gold to recruit and promote as funds arrive. It also buys any needed houses and Keep levels using gold and lumber. Manage your workers and upgrades yourself. Manual formation edits pause the queue. Use the bookmark to resume or cancel it.

Choose **Formations** on the main menu to practice against a saved army. Pick the faction you want to lead before opening the library. Both sides start at Keep III with equal budgets. The opponent fields the saved army every wave. If you already have an unfinished solo battle, leaving practice returns you to that save.

Select the **flag** below the board with at least two troops to see your faction’s formation. **Form up** applies the preview to the next march. Troops already fighting keep their orders. Select the flag again to restore your old positions before your next move, dismissal or placement. You can also adjust any troop by hand.

| Faction | Formation | Field advantage |
| --- | --- | --- |
| Sunward | Sunwall | Infantry screen the ranged line to grant launch shields. |
| Cinderclan | Twin Fangs | Flank pairs activate Pack Hunt. |
| Veilbound | Grave Host | A compact host brings wounded troops within range of Soul Harvest. |
| Briarwild | Briar Crescent | The wings curve around healers. |
| Stormkin | Thunder Screen | The staggered screen leaves space for casters. |
| Oathbound | Vowguard Diamond | The center stays close to receive Last Vow shields. |

During combat, look for faction standards on marching troops. The streamer carries the commander’s color. Standards pass to another soldier if the bearer falls. The flames behind siege shots, strike recoil, falling masonry and remnants on the road are visual effects. They do not move troops or block their path.

The [balance report](../tests/FRONTIER-BALANCE.md) compares factions at each Keep tier. From the project root, run `npm run test:frontier-balance` for the standard formations or `npm run test:frontier-balance -- --presets` for the six faction formations.

Your formation table sits behind the shared castle. Drag a troop card onto the table, or choose a card and click or tap any open spot. The 10×10 guide has room for 100 troops. The right edge faces the enemy. Each ring shows the space that troop needs on the march. Rings can touch, even in the same guide square. A red cross means the footprints overlap.

Put a frontliner near the gold edge and a ranged unit behind it. Stagger a second line, leave a gap between squads to limit splash damage, or send a group down one flank. Troops keep their spacing on a clear march, close on nearby enemies, then regroup when the road clears.

Drag a troop or tap it and then tap its destination. Drop it on another troop to swap if both fit. Use the arrow keys for fine adjustments and hold Shift to take larger steps. **Grid** toggles the guides. **Snap** centers new placements and moves in a square. Free placement is the default, and the browser remembers your preference. **Tokens** switches between models and portraits. **Undo** and **Redo** reverse moves, swaps and pre-battle recruitment. Once battle starts, changes affect your next wave. Press **B** for the base and **F** to return to the formation.

Right-click the board, press **Esc** or tap **Cancel** to clear a troop or recruit card. During a drag, you can also release outside the board. Cancelling leaves your formation, treasury and undo history intact.

A green countdown on a recruit card shows how long until deliveries cover its cost before your next march. Tap a card to see what you still need. The estimate excludes bridge income and future purchases. It never spends your resources automatically.

With Vanguard, save the first miner’s deliveries and you can afford a third troop in 60–80 seconds with any faction. In 1v1, consider promoting the frontliner before the second march at 1:10. In 2v2 or 3v3, weigh the extra troop against hiring a woodcutter.

Each commander upgrades their own keep. Select the Armory or Academy to preview its training, see which resources you still need and buy the required keep tiers in order. The building stays open as you upgrade. Select a locked recruit card to see which keep tier unlocks it. Only the team's shared castle counts toward victory.

| Tier | Cost | New recruits | Training |
| --- | --- | --- | --- |
| Keep I | Starting tier | Four core units | Base specials and individual promotions |
| Keep II | 320 gold + 50 lumber | Four advanced units | Armory for damage, health and attack speed |
| Keep III | 540 gold + 100 lumber | Flyer and legendary siege engine | Academy for special upgrades |

### Battle orders

Select a placed recruit and tap **Orders**. Keep that recruit selected or choose **All of this type** to change every matching recruit in your camp. Tap an order to apply it immediately for free. A symbol on the formation marks the assignment. **Standard** clears it.

| Order | What the troop does automatically |
| --- | --- |
| Hold the line | Intercepts threats to nearby ranged allies |
| Flank | Swings around the front to attack the back line |
| Escort | Guards a nearby siege engine or support troop |
| Aggressive | Favors wounded enemies within sight |
| Siege focus | Prioritizes nearby exposed gates, towers and castles |

Orders stay with the recruit through moves and swaps. Troops already marching keep their original assignment. To contest a [flank objective](#flank-objectives), place troops in the highlighted rows. That route takes priority over combat orders.

At the horn, AI commanders choose orders from what they can see on the road. Tougher rivals also study previous marches. If their riders keep reaching your siege engines, place infantry beside the engines and give the infantry **Escort**.

In new Frontier battles, the automatic increase in damage against gates, towers and castles starts after the wave 20 duel. All three can fall earlier. Saved matches from before battle orders keep their original damage timing.

### Faction synergies

These effects trigger automatically alongside your faction trait and Keep II tradition.

| Faction | How to trigger the effect |
| --- | --- |
| Sunward | **Shield wall** reduces ranged attack damage by 10% for allies within 4 m of two Sunward infantry. |
| Cinderclan | **Blood hunt** gives up to three nearby Cinderclan fighters 6% more attack damage for 5 seconds after a kill. A second kill raises it to 12%. |
| Veilbound | **Grave tide** gives your summons 15% more attack damage per kill for 12 seconds, up to three stacks. |
| Briarwild | **Living ground** grows a healing grove when a troop hits an enemy. It heals up to four allies each second for 6 seconds. |
| Stormkin | **Chain lightning** triggers when two Stormkin hit the same foe within 3 seconds. Lightning carries 30% of the second hit to a nearby enemy. |
| Oathbound | **Last testament** gives the three closest allies within 5 m of a fallen Oathbound troop 12% more attack damage for 6 seconds. |

## Veterans

### Hero evolution

When wave 5 marches, the battlefield freezes for up to **20 seconds**. Pick one of your faction’s five heroes. **Duel skills** previews their bridge abilities. Confirm your choice before the timer expires or the first hero listed below joins automatically. The match resumes when all human commanders have chosen or time runs out.

Your hero joins the next march for free, even if the formation is full. At level 1 the hero has basic attacks, passive traits and **one unspent spell point**. Tap the portrait on the left to spend it or save it. Lane movement and casting are automatic. Heroes cast only learned spells.

Each commander has **one hero on the battlefield at a time**. While your hero is alive, your next waves march without another one. A surviving hero keeps its position and wounds, gains talents you chose since its last march and can cast its ultimate again when your wave marches. A fallen hero returns with your next march. Older saves and replays keep their original rules.

Every enemy unit that dies within **14 meters** of your living hero grants 20 XP, or 50 for a legendary siege engine and 60 for a hero. Allied kills count. Summons and buildings give no XP. Two commanders near the same kill each get full credit.

The violet bar under the portrait and the badge above your hero show progress to the next level. Each level grants one spell point, plus health and attack damage. The first level-up takes 80 XP. Level 5 takes 560 total XP and level 11 caps progress at 2,600 XP. A basic spell can reach rank 2 at level 3 and rank 3 at level 5, shortening its base cooldown by 12% per additional rank. The signature spell takes one point and enables Academy combos.

Each of the 30 heroes has a **commander aura** for nearby allied troops in the lane. Cassian’s **Iron Ranks** protects infantry from physical damage, while Mogran’s **Molten Iron** helps infantry and siege engines break gates. Place the hero near the troops you want to strengthen. Only the strongest attacking aura and strongest defensive aura apply to each hit. Auras end when the hero falls.

**Champion**, **Ascendant** and **Legendary** are the visual forms of your first three waves with a hero. At **level 5**, spend one spell point to choose an ultimate. The hero can then cast it once each time your wave marches, normally after three basic attacks with an enemy troop in reach.

Tap your hero card to preview talents while the battle continues. Each choice lasts the match. Only the ultimate costs a spell point. The other four talents are free and apply to future marches and duels.

| Level | Tier | Choose a benefit |
| ---: | --- | --- |
| 2 | Passive | More health, harder hits or faster attacks |
| 3 | Basic spell | Improve one of your three spells |
| 5 | Ultimate | Choose one of two ultimates for both the lane and the duel |
| 7 | Specialization | Vanguard for durability, Skirmisher for reach or Invoker for shorter cooldowns |
| 9 | Legendary | Cast your ultimate sooner, heal when you cast or rally for faster attacks |

Formation practice keeps the untimed hero choice and two-step talent path. Older saves retain their original rules.

The table lists the first ultimate option. Open **Heroes** in the main menu to compare both options for each hero.

| Faction | Default hero and ultimate | Second choice | Third choice | Fourth choice | Fifth choice |
| --- | --- | --- | --- | --- | --- |
| Sunward | Aldric · Dawn Aegis | Aurelia · Sunfall | Cassian · Anvil Break | Bryn · Banner of Dawn | Lucan · Solar Communion |
| Cinderclan | Korr · Cinder Wheel | Varka · Pyre Dance | Drogan · Shield March | Razka · Twin Moons | Mogran · Caldera |
| Veilbound | Morvath · Reaping Hour | Nyxara · White Silence | Vargul · Blood Hunt | Vesper · Choir of Dread | Ossian · Grave Splitter |
| Briarwild | Sylva · Thornwake | Faelan · Forest Bastion | Linnet · Nightshade Rain | Mira · Bloom Tide | Rowth · Bearquake |
| Stormkin | Tor · Skyfall | Astrid · Thunder Run | Orrin · Rune Circle | Skadi · Winter Spear | Fenrik · Thunder Hunt |
| Oathbound | Iselle · Choir of Mercy | Sera · Final Challenge | Cael · Second Sunrise | Ilyra · Total Eclipse | Garron · Judgment Bell |

### Bridge duels

At **wave 20**, then every **10 waves**, the regular battle pauses. Heralds announce it in three steps: a rumor two waves ahead, a royal decree with both sides' champions one wave ahead, and a last call ten seconds before. The scrolls never block a click, and a press on the battlefield folds them away. Through the preceding wave a ring and a countdown mark the place on the bridge. The teams face off for three seconds before combat begins. A one-on-one duel uses a close ring of **28 × 20 meters**, where the champions start 16 meters apart. Team duels use the full bridge, **52 × 30 meters**, with teams 32 meters apart and 7 meters between teammates. Basic attacks start automatically in range. Each has a visible windup of half a second, and it misses a target that steps away in time. Each hero enters at full health with a passive trait, three manual basic spells, a dash and a parry. Bring a learned ultimate to use it in the duel. AI commanders fight alongside human players.

To try any of the 30 heroes, choose a faction in the main menu and open **Heroes**. Select any combination of talents, then press **Practice duel**. Your AI opponent comes from another faction and uses the same unlocked tiers. Leave with **End practice** or **Esc**. Your saved battle and rank stay intact.

- Move with **WASD**, arrow keys, a click or a tap. Hold and drag on the bridge to steer.
- Aim with the mouse and press **Q**, **E** or **F** to cast. A learned ultimate on **R** warms up for four seconds. **Space** dashes toward your aim. Hover a spell or the passive to see its effect.
- Watch the ring that closes on your hero when an enemy attacks. Press **C** or the right mouse button (WASD controls) as it turns white to **parry**. A parry stops basic attacks and projectile spells, staggers a close attacker and readies a stronger counterattack. It lasts about half a second and recharges in 6 seconds. Ground spells and ultimates cannot be parried, so dash or walk out of them. The first moments of a dash avoid every hit.
- Choose each cast carefully. Basic spells recharge in about 6 to 15 seconds, ultimates in about 30 and dash in 7. After any spell your hero needs 0.6 seconds before the next. Dash and parry still work during that time. A key pressed just before a spell is ready casts it as soon as it can. Talents can shorten the recharge times.
- Select **WASD ⇄** to use **Q W E R** for spells and move with clicks or arrow keys. The game remembers your preference.
- On touch, drag a skill onto a target and release, or tap the skill and then its target. Self-casts take one tap.
- Take cover behind pillars to block basic attacks and projectiles. Break them with spells or aim a ground effect behind them. Leave glowing vents before they erupt to avoid a slow and armor break.
- Hit a slowed, rooted or stunned target with a spell for 12% extra damage. Allies can finish the combo. Each target can take this bonus once every 1.8 seconds. Repeated roots and stuns within 2.5 seconds last half as long.

Eliminate the other team to win. At the time limit the higher combined percentage of remaining health wins. Equal scores draw. Use **Watch wave** in the battle report to revisit the duel. Formation practice skips scheduled duels.

### Duel rewards

As the lane resumes, the winning team has **15 seconds** to choose one reward. The first choice counts for the whole team. If time runs out, your team gets the **War Banner**. Draws and practice duels award nothing.

| Reward | Team benefit |
| --- | --- |
| War Banner | Troops gain 8% attack damage on each commander's next march |
| Royal Treasury | Every commander receives 50 gold and 20 lumber |
| Reinforcements | Two elite guards join the push for up to 70 seconds |
| Fortification | Repair up to 8% of each surviving gate and tower and 4% of the castle |
| Arcane Blessing | Heroes on each commander's next march recharge basic spells 25% sooner |

### Promotions

Select a recruit in camp and promote it to Rank II. Choose **Evolve** and pick one of two permanent paths for that individual troop. The price includes the Rank III promotion. For example, a Sun Guard can become a Royal Sentinel with stronger armor and an allied shield, or a Dawnblade with higher attack and a two-target cleave. Other copies can choose independently. Rank II adds metal trim and Rank III adds gold and path colors. The guide shows the selected troop's gear. Older Rank III recruits can choose a path for free.

A solid gold ring shows attack range. Dashed rings show nearby effects. Camp rings use the distances between troops when they deploy. Select **Record** to see the range key, kills, damage, healing and shield hits. A fighter's record covers its current deployment. A recruit in camp keeps its record across marches, moves and promotions. Selling the recruit ends that record. Old saves start collecting history when first resumed.

The shield between the castles shows the current wave. The countdown beside it turns amber with ten seconds left before the next wave. Your own march time appears separately. Press **Tab** or tap the shield or countdown to compare all commanders without stopping the battle. Enemy army value, income and training reflect the last march. Army value includes promotions. Damage counts actual health removed, including damage to structures. Absorbed damage includes both health lost and shield hits. Summons contribute damage but their deaths do not award kills. Towers and castles receive no commander credit.

After the match, **Full battle report** shows the most valuable commander, the strongest troop type under one commander, damage per 100 net gold spent, cumulative damage by wave and the times defenses fell. Scores add damage dealt, health restored and half the damage absorbed.

Expand **Troop breakdown** beneath a commander to compare points, kills, losses, damage, healing and damage absorbed for each troop type.

## Reading the battle

Select an occupied formation square to see the troop's stats for its next march, including promotions, training and formation bonuses. Click a friendly or enemy fighter on the road to track its current health, shields, combat effects and special cooldown. You can also pause with **Space** and inspect the field. Attack and DPS reflect ordinary hits before target armor and matchup bonuses.

Click the stats panel to open the unit guide for that fighter. Select **← Recruits** or press **Esc** to return to the cards. While placing a recruit, **View stats** opens its guide without spending gold.

Choose **Watch battle** to follow the march. Tap or drag along the lane map to jump to a fight. Tap either castle’s health bar to visit that side. When a tower or castle lights up, the same button takes you to the attack. Select a fighter to see its target marked when in reach. Select **Follow** to return to automatic tracking.

The bronze bridge emblem fills blue or red as control shifts. When both sides occupy the bridge, the meter turns gold and freezes. Neither side earns the bridge bonus until the fight is decided. Summons can contest the crossing, but regular troops must capture it. An empty crossing keeps its progress and owner. Fire and smoke mark heavily damaged defenses.

In formation view, choose a recruit and move the pointer to preview placement bonuses. A star marks a bonus at the current position. A shield marks Sunwall protection and orange chevrons show Pack Hunt. Purple hearts show Soul Harvest range at launch. Green hearts indicate Wild Bloom range and gold shields indicate Last Vow range. Battle movement can change that distance. **Repeat** or holding Shift leaves the same troop selected after purchase while you can afford more. Card badges show how many copies you have in formation.

During combat, open **Scout** to review each enemy commander's last wave and next march time. Select a troop to inspect its abilities or tap **Counter** beside it to see a response from your own unlocked roster. Check the cost, then select the recruit to go to the board. You spend gold when you place the troop. Existing saves collect reports starting with the next deployment.

Turn off **Combat text** in Battle effects to hide damage, healing and special names. The full map and reduced motion mode omit this text. **Blood and splatter** controls blood trails and fallen troops. Reduced motion also skips the close-up when a castle falls. At the end of the game, the report counts actual deployments by all commanders and excludes summoned guards.

**Battle music** adjusts the original score independently of combat sounds. Drums and horns swell during heavy fighting and recede when the road clears. Set it to zero for sound effects only. **Master volume** controls both.

### Reports and replays

Open **Full battle report** after the match. **Troop value** ranks each commander's units by impact, impact per 100 gold, damage, healing, damage absorbed or kills. Impact adds damage, healing and half the damage absorbed. Gold includes recruits, promotions and Academy training, less refunds. Lowest return compares types deployed at least twice. A dash marks unavailable data.

In **Waves**, choose a column to see who marched and which defenses fell. Troop count and army value cover the new march. The combat totals include everyone fighting until the next horn. Select **Watch wave** to jump directly to that point.

**Watch replay** starts from the opening. Change cameras, pause, step between waves or drag the timeline. Speed ranges from ½× to 8×. **Last replay** keeps one compatible battle in this browser. Practice leaves it intact. Replays use the original seed and orders, so incomplete histories and some older game versions cannot be played back.

### Graphics and battery use

Open **Battle effects** from the title screen or pause menu. **Auto** adapts battlefield resolution and detail as the match runs. Choose **Performance** for lighter effects and lower resolution, or **High** to favor detail. All three modes follow the display refresh rate during play. Online battles animate between confirmed updates from the host or server. The setting is saved in this browser. Clock speed, troop behavior and the size of the interface stay the same.

## Training unit skills

Every recruited troop has a special in addition to its normal attacks and faction traits. It casts automatically after the first attack, then again when its cooldown ends and it has a target in range. Siege specials can hit buildings. Summoned guards cannot cast.

At Keep III, select a troop in camp and press **G** to train that unit. You can also open the **Academy** to browse the ten troops in your faction. Tap any lesson to watch and hear it before spending gold. In the Unit guide, choose **Base**, **I**, **II** or **III** to compare each move. Closing the guide returns you to the Academy.

Each of the 84 trainable troop types has three distinct lessons. The opening special starts a sequence, then learned attacks and spells fire in order 0.9 seconds apart. Stuns and lost targets delay a move until the unit can fight again. Any unfinished sequence expires when the opening special comes off cooldown. Veteran bonuses, Wild Bloom and Conduction trigger once per opening special.

A Sun Guard opens with Shieldbreaker. Its first lesson adds Shield Hook to slow a foe. The second adds Gilded Mantle to raise a ward or heal an already shielded guard. The third adds Lion’s Reprisal, a cleave that hits harder behind a shield.

Each commander trains independently. Training stays with that troop type for the rest of the match, even if you dismiss the last copy. New training applies on your next march. Fighters already in battle keep the moves they knew at launch. The Scout report shows only the training seen on an opponent’s last march. Open a troop’s Record to see how many times it used each move.

The **Armory** offers six levels each of health, damage and attack speed. Cycle through the portraits to see how the next upgrade would change each troop’s stats.

## Choose an army

In solo play, **Auto** draws a different faction for each commander. You can also choose allied factions yourself, including duplicates. Automatic picks draw from the remaining armies. **Unit guide** shows all 90 cards before play. During a match, tap **Units** to browse them without spending gold. Each portrait has a type icon for Infantry, Ranged, Cavalry, Support, Magic, Siege, Flying or Hero. Select **Weak to** to inspect the suggested counter.

| Faction | What changes in battle | Formation to work toward |
| --- | --- | --- |
| Sunward | Sunwall shields ranged, magic, support and siege troops directly behind infantry. Each shield absorbs up to 70 damage in 41 seconds. | Put a Sun Guard in front of a Skylark and a Pikeguard in the next row. |
| Cinderclan | Pack Hunt grants 15% faster attacks to every member of a top or bottom row with at least two troops. | Put two Ashfangs ahead of a Dartling in one outer row. |
| Veilbound | Soul Harvest heals allies within 6 meters for 32 HP on a permanent death. Summons and the first Boneguard revival do not trigger a heal. | Place a Boneguard ahead of a Soulbinder. The summons buy time for the next wave. |
| Briarwild | Wild Bloom heals the most wounded ally within 6 meters for 30 HP after each opening special. | Place an Oakheart in front of a Druid. The Druid can clear poison while the Oakheart holds enemies in place. |
| Stormkin | Conduction arcs offensive opening specials to one additional enemy within 4 meters of the target for 22 magic damage. | Put a Shaman behind a Crag guard. Aim for the busiest row to hit clustered enemies. |
| Oathbound | Last Vow gives the two most wounded allies within 5 meters of a fallen troop a 50 HP shield for 5 seconds. | Place a Vigil beside a Paladin to keep the front rank alive. |

At Keep II, the tenth card gives every faction a specialist. Sunward gets the Engineer, Cinderclan the Drummer and Veilbound the Reaper. Briarwild gets the Sporecap, Stormkin the Raincaller and Oathbound the Inquisitor.

## Inspect a 3D unit

Open **Unit guide** before a match or **Units** during play. Choose **Idle**, **March**, **Attack**, or **Special** to preview the battlefield model. Select **Special** to hear its sound, then switch portraits to compare moves. Drag across the figure or focus it and use the left and right arrow keys to turn it. During a fight, select a friendly or enemy troop and press **View 3D model** to inspect it with its team colors. The clock keeps running while the guide is open.

**Bridge view** zooms in on the crossing. Use the mouse wheel or the plus and minus controls to adjust the camera.

## First 3v3 solo match

1. Hire a miner. Select a troop card and tap a spot in camp. The enemy approaches from the right.
2. A turquoise shield marks Sunwall protection. Orange chevrons show an active Cinderclan pair. Move or swap troops before the next deployment to change their bonuses.
3. You and Magnus march automatically at 0:30. Rowan and Rook follow at 1:05, then Vale and Ash at 1:40. Your next turn starts at 2:15. Survivors stay on the field. If space runs low, front ranks deploy first.
4. Watch the bridge meter. Controlling the crossing gives every commander on your team four extra gold every ten seconds. At 20 minutes it also fires the siege guns. Waves continue until a castle falls.
5. Use **Edit formation** to change the next wave. Tap a troop and its destination to move or swap, or drag it across camp. Select a troop to promote it twice for an extra 32% of base health and damage per rank. Dismissals refund all spending before launch and 75% afterward. Recruits unlock when you upgrade your keep.
6. A rematch uses the same starting seed and ally picks. Try changing which row carries your strongest troops.

## Controls

| Input | Action |
| --- | --- |
| 1–9 or troop card | Choose a recruit |
| Click or tap in camp | Place, select, move or swap a troop |
| Grid | Show or hide guide lines |
| Tokens | Switch between models and portrait markers |
| Arrow keys | Nudge the selected troop. Shift increases the step size. |
| Ctrl+Z / Ctrl+Y | Undo or redo a formation change |
| B or **Town** | Go to your town |
| F or **Formation** | Go to your formation. Press F again to return to the battle. |
| V or **Battlefield** | Go to the fighting and follow your army |
| M or **Map** | See both castles and all friendly camps. Press again to return to the battle. |
| Your camp banner | Return to your formation |
| R | Open the Scout report |
| Shift while placing | Repeat the selected recruit |
| K | Inspect and upgrade your keep |
| G | Open upgrades for your current tier |
| Space | Pause or resume after the first march |
| Esc, right-click the board or tap Cancel | Clear selection or cancel a drag |
| Click or tap a fighter in battle | Show live health and attack |
| Wheel, pinch or zoom buttons | Change view |
| Right-drag or swipe | Pan |
| Center button | Restore the default view |
| ? | Open the field guide |

## Launch and test

- Use Node 22 or newer. Run `npm install` and `npm start` from the repository root. Visit [the local game](http://localhost:4173/games/castlestrike/skirmish/).
- Run `npm run build:castle` to create `dist/Castle-Strike.html` and `dist/Castle-Strike-Frontier.html`. Each contains the same offline Frontier game, artwork, audio and credits.
- A solo game saves after orders, during battle and when you leave. Finishing a match clears the Frontier save.
- Run `npm run test:mastery` for the commander profile and `npm run test:chronicle` for both sides of a battle report, replay controls and practice during a ladder run. Set `CASTLE_WEBGL=1` for the 3D replay check. `npm run test:encounters` simulates all 36 local rivals.
- Run `npm run test:kingdoms` to check the six factions, all three Keep tiers and tradition selection in desktop and phone layouts. Set `CASTLE_SCREENSHOTS=1` to save previews in `test-results`.
- Run `npm run test:heroes` for the timed draft, hero forms, formation preview, talent tiers and practice builds. Run `npm run test:bridge` for mouse, keyboard and touch duels. Set `CASTLE_WEBGL=1` to exercise the 3D arena. The [Frontier balance report](../tests/FRONTIER-BALANCE.md) includes the commands for rerunning all 15 faction pairings.
- `npm test` runs the simulation suite. `npm run test:frontier` checks the offline game in Chrome. `npm run test:site` checks the public build. Install Playwright with `npm install --no-save playwright` or point `PLAYWRIGHT_MODULE` to its entry module. Set `BROWSER_EXECUTABLE` for a specific Chromium executable.
- In Frontier, `armies.js` defines faction traits and troop profiles. The additional troops share data in `src/recruits.js` with the renderer. `cards.js` renders the recruitment cards and unit guide. `lineup.js` handles the rules, AI and recorded commands. `war.js`, `theatre.js` and `score.js` handle input, rendering and audio. The shared engine advances in 100 ms steps. The solo save key is `castle-strike-frontier-v1`. Friendly battles run in the host tab and ranked games run on the Node server. Both leave your solo save intact.
