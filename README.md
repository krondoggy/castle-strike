# Castle Strike

[Play Castle Strike](https://krondoggy.github.io/castle-strike/) · [Player guide](games/castlestrike/skirmish/README.md)

Choose 1v1, 2v2 or 3v3. One tower and one castle guard each side. The first wave leaves from behind the castle after 35 seconds of game time. One commander per side marches every 35 seconds, so your army deploys every 35, 70 or 105 seconds. A front-rank Sun Guard reaches midfield in about 19 seconds on an open lane.

All factions earn 2 gold every 0.4 seconds, or 300 per minute. Each mine adds 1 gold every 2 seconds. Holding the bridge adds another 1 every 2 seconds. Keep II automatically activates your faction’s battle tradition.

In **vs AI → Custom battle**, choose any mix of friendly and enemy factions, including mirror matches. The briefing offers three openings. **Manual** starts with 280 gold, **Economy** buys a gold mine and a frontline troop, and **Vanguard** buys a frontline and a ranged troop.

Frontier is the only public mode. Older links open Frontier and leave previous Skirmish saves untouched. The full rules are in the [battle guide](games/castlestrike/skirmish/README.md#direct-strike-rules).

Select a placed recruit and open **[Orders](games/castlestrike/skirmish/README.md#battle-orders)** before the next horn. Try **Escort** on infantry beside a ram and **Siege focus** on the ram itself. Your troops carry out the plan automatically. Each faction has a [battlefield synergy](games/castlestrike/skirmish/README.md#faction-synergies), and each hero brings an aura that favors different troops.

Hire up to three heroes for 500, 450 and 400 gold. Heroes fight automatically in the lane. Choose [talents](games/castlestrike/skirmish/README.md#hero-evolution) as the match unfolds. Hero duels are available under **Heroes → Practice duel**.

Under **Battle effects**, **Graphics** defaults to **Auto**. It adjusts 3D resolution and detail to the display and recent frame times. Choose **Performance** for lighter rendering or **High** for more detail. All three modes follow the display refresh rate during play. The game remembers the selection in this browser.

## Invite a friend

[Open a friend lobby](https://krondoggy.github.io/castle-strike/games/castlestrike/skirmish/#invite) and send the link. Each human commands one camp and AI allies fill the others. The lobby and the battle run on the arena server, so anyone can reload without losing the match. A lobby seats up to six friends on two teams. Friend battles leave your solo save and ranked record untouched. Anyone with the link can take an open seat, so share it only with the friends you want to play.

A copy of the site built without `ARENA_URL` connects the two browsers directly instead. It uses PeerJS Cloud for signaling and a WebRTC data channel, and falls back to encrypted orders through the public Mosquitto test broker. `npm run test:friends` covers that path.

## Ranked play

Use Node 22 or newer and run `npm install` followed by `npm run start:arena`. Open [the game](http://127.0.0.1:4173/games/castlestrike/skirmish/) in two independent browser profiles, such as a regular window and a private window. Select **Online**, create a commander in each window, and challenge the other player. Both captains select **Ready** after the briefing. AI commanders fill the remaining team slots. Ranked 1v1, 2v2, 3v3 and vs AI battles each have their own rating. Custom battles and friend invites are unranked.

The Node server runs both the built game and its same-origin `/api/arena` endpoint. It validates orders, advances the simulation in 100 ms ticks and awards Elo by format. Browsers replay accepted orders and show the local captain on the left. The server stores commander profiles, session hashes and ranked records in `~/.castle-strike/arena.json`. Set `ARENA_FILE` to a private, persistent file outside the served directory. Never serve that directory as public content.

For a hosted alpha, build with `npm run build:site`, then start one Node process with `node scripts/serve.mjs --site`. It listens on `127.0.0.1:4173` by default. Configure `HOST` and `PORT` for the host and terminate HTTPS at a reverse proxy that preserves the original Host and sets X-Forwarded-Proto. Keep the same origin and process for both captains. Active battles live in memory. When the server receives SIGINT or SIGTERM it saves them, with friend lobbies and searches, next to `ARENA_FILE`, and the next start continues them. A crash still ends them, and pending challenges are always dropped. Signups are limited to 10 per minute per connecting address, including a shared proxy address. Challenges are limited to six per minute per profile.

This version is for friendly matches. The browser cookie is the only credential and expires after a year. There is no recovery or cross-device login. The replay stream contains both players' inputs, so a modified client can inspect hidden formations. New accounts and arranged wins can distort the rankings.

## Development

Use Node 22 or newer. Run `npm install`, then `npm start`. The local game runs at [localhost:4173](http://localhost:4173/games/castlestrike/skirmish/).

- `npm test` runs simulation, rendering and arena API tests.
- `npm run test:restart` stops and restarts the built server during a battle, with the same code and with an update.
- `npm run test:friends` checks two browsers on the static site with local signaling and a simulated relay.
- `npm run test:arena` checks signup, matchmaking, a friend lobby, a challenge, shared orders, reconnect, resignation and ratings in two Chrome sessions with a temporary profile store.
- `npm run test:frontier` exercises the offline game on desktop and mobile. `npm run test:skirmish` checks the archived rules in a private test fixture and the offline duel.
- `npm run test:direct` plays the opening of a battle under the current rules. The gates, objectives, bridge, rewards, decree and frontier browser suites start battles from the menu and cover rules that new battles no longer use.
- `npm run test:heroes` checks the timed hero draft, practice builds and talent choices. `npm run test:bridge` covers keyboard, mouse and touch controls for bridge duels.
- `npm run test:rewards` checks the post-duel choice on desktop and touch screens. `npm run test:evolution-balance` reproduces the [hero and faction comparisons](games/castlestrike/tests/EVOLUTION-BALANCE.md). Append `-- --smoke` for a quick check or `-- --duels` to run only the hero matchups.
- `npm run test:orders` checks the formation editor, scouting and aura previews. `npm run test:battle-plans` reproduces the [paired battle simulations](games/castlestrike/tests/BATTLE-PLAN-BALANCE.md). Append `-- --smoke` to run eight games or `-- --ladder` to compare all six ranks against the same twelve 1v1 matchups.
- `npm run test:site` builds the public site, checks the old URLs and verifies a Frontier save and resume. Browser tests use Chrome and Playwright. Install Playwright with `npm install --no-save playwright` or set `PLAYWRIGHT_MODULE` to its entry module.
- `npm run test:frontier-performance` compares the base, a 96-unit bridge fight and the full map across phone, laptop and desktop viewports. It uses Chrome with software WebGL. Compare draw calls, triangle counts and median render times on the same machine. Readback timings include synchronization and do not predict device FPS.
- `npm run build:castle` creates standalone HTML files in `dist/` for offline use.

## Publishing

GitHub Pages serves the contents of `dist/site` built by `npm run build:site`. The static build and standalone HTML include all three solo formats. The site root and retired game links forward to the existing Frontier URL, preserving the query string and fragment.

After deploying the Node server, set the GitHub Actions repository variable `ARENA_URL` to its HTTPS origin and rebuild Pages.

### Hosting the ranked arena

The arena is one Node process that serves its own copy of the site plus `/api/arena`. Lobbies and live matches are kept in memory, so run exactly one machine that never sleeps, with a small persistent disk for profiles and ratings. `Dockerfile` and `fly.toml` set this up on [Fly.io](https://fly.io) (one shared 512 MB machine and a 1 GB volume, about $4 a month).

1. Install [flyctl](https://fly.io/docs/flyctl/install/) and run `fly auth login`.
2. Pick a free app name in `fly.toml` (`app = ...`), then create the app and its volume:
   `fly apps create <name>` and `fly volumes create arena_data --size 1 --region iad`.
3. Deploy with `fly deploy`, then make sure only one machine runs: `fly scale count 1`.
4. Open `https://<name>.fly.dev/games/castlestrike/skirmish/` to check the lobby works.
5. Set the repository variable `ARENA_URL` to `https://<name>.fly.dev` (Settings → Secrets and variables → Actions → Variables) and re-run the Pages workflow.

Each deploy restarts the server. Battles pause for a few seconds and then continue. Open pages reload themselves first if the game's code changed. If a new version can't continue an old battle, it ends without a rating change. Profiles and ratings stay on the volume.

**Admin page.** Add a repository secret `ARENA_ADMIN_TOKEN` (a long random password, 16 characters or more) and the next arena deploy passes it to Fly. Then open `https://<name>.fly.dev/admin` and sign in with it to list every commander and rename, reset or delete them, or reset a whole leaderboard. Without the secret the page and its API are off. Outside the workflow, `fly secrets set ARENA_ADMIN_TOKEN=...` does the same. `ARENA_CLIENT_IP_HEADER` names the header the proxy uses for the player's address (`Fly-Client-IP` on Fly) so signup limits apply per player; leave it unset when nothing sits in front of the server. **Online play** will take players to that server with their chosen faction and format. Solo play and **Invite a friend** work independently of the ranked server.

Clickstrike, the original campaign and the legacy duel remain in source for offline comparisons and regression tests. Their playable pages and the legacy soundtrack are excluded from the public build.

## License

[MIT](LICENSE). Third-party notices are available under **How to play → Credits**. The legacy music in this repository is for personal use in this project.
