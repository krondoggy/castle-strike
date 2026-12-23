# Castle Strike

[Play Castle Strike](https://krondoggy.github.io/castle-strike/) · [Player guide](games/castlestrike/skirmish/README.md)

Choose 1v1, 2v2 or 3v3. Defend four towers and a shared castle. One commander per side marches every 35 seconds, so your army deploys every 35, 70 or 105 seconds. Each new match opens with a short briefing before the clock starts.

In **vs AI → Custom battle**, choose any mix of friendly and enemy factions, including mirror matches. Leave slots on **Auto** for a surprise. The briefing offers three openings. **Manual** starts with one house, 10 population spaces and no workers. **Economy** hires a miner and a woodcutter and recruits one frontliner. **Vanguard** hires a miner and recruits a frontliner and a ranged troop. Both presets use the normal treasury and population limits.

Build more houses to make room for peasants and troops. Frontier is the only public mode. Older links open Frontier and leave previous Skirmish saves untouched.

Under **Battle effects**, **Graphics** defaults to **Auto**. It adjusts 3D resolution and detail to the display and recent frame times. Choose **Performance** for lighter rendering or **High** for more detail. All three modes follow the display refresh rate during play. The game remembers the selection in this browser.

## Invite a friend

[Host a friendly battle](https://krondoggy.github.io/castle-strike/games/castlestrike/skirmish/?play=friends-1#invite) on GitHub Pages. Pick your username, avatar, faction and team size, then create a link and send it privately. Each human commands one camp. AI allies fill the other camps. Both players select **Ready** to start. Keep both tabs open. Reloading ends the session.

The host simulates and validates the match. Friend battles leave your solo save and ranked record untouched. Direct play uses PeerJS Cloud for signaling and a WebRTC data channel between browsers. As with any direct connection, your opponent may learn your network address. If direct play fails, the game can send encrypted orders through the public Mosquitto test broker. Availability of these free services varies by network. The invite fragment is the key to the session. Share it only with your opponent.

## Ranked play

Use Node 22 or newer and run `npm install` followed by `npm run start:arena`. Open [the game](http://127.0.0.1:4173/games/castlestrike/skirmish/) in two independent browser profiles, such as a regular window and a private window. Select **Online**, create a commander in each window, and challenge the other player. Both captains select **Ready** after the briefing. AI commanders fill the remaining team slots. Ranked 1v1, 2v2, 3v3 and vs AI battles each have their own rating. Custom battles and friend invites are unranked.

The Node server runs both the built game and its same-origin `/api/arena` endpoint. It validates orders, advances the simulation in 100 ms ticks and awards Elo by format. Browsers replay accepted orders and show the local captain on the left. The server stores commander profiles, session hashes and ranked records in `~/.castle-strike/arena.json`. Set `ARENA_FILE` to a private, persistent file outside the served directory. Never serve that directory as public content.

For a hosted alpha, build with `npm run build:site`, then start one Node process with `node scripts/serve.mjs --site`. It listens on `127.0.0.1:4173` by default. Configure `HOST` and `PORT` for the host and terminate HTTPS at a reverse proxy that preserves the original Host and sets X-Forwarded-Proto. Keep the same origin and process for both captains. Active battles and invites live in memory and end on restart. Signups are limited to 10 per minute per connecting address, including a shared proxy address. Challenges are limited to six per minute per profile.

This version is for friendly matches. The browser cookie is the only credential and expires after a year. There is no recovery or cross-device login. The replay stream contains both players' inputs, so a modified client can inspect hidden formations. New accounts and arranged wins can distort the rankings.

## Development

Use Node 22 or newer. Run `npm install`, then `npm start`. The local game runs at [localhost:4173](http://localhost:4173/games/castlestrike/skirmish/).

- `npm test` runs simulation, rendering and arena API tests.
- `npm run test:friends` checks two browsers on the static site with local signaling and a simulated relay.
- `npm run test:arena` checks signup, a challenge, shared orders, reconnect, resignation and ratings in two Chrome sessions with a temporary profile store.
- `npm run test:frontier` exercises the offline game on desktop and mobile. `npm run test:skirmish` checks the archived rules in a private test fixture and the offline duel.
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

Each deploy restarts the server, which ends battles in progress. Profiles and ratings stay on the volume.

**Admin page.** Add a repository secret `ARENA_ADMIN_TOKEN` (a long random password, 16 characters or more) and the next arena deploy passes it to Fly. Then open `https://<name>.fly.dev/admin` and sign in with it to list every commander and rename, reset or delete them, or reset a whole leaderboard. Without the secret the page and its API are off. Outside the workflow, `fly secrets set ARENA_ADMIN_TOKEN=...` does the same. `ARENA_CLIENT_IP_HEADER` names the header the proxy uses for the player's address (`Fly-Client-IP` on Fly) so signup limits apply per player; leave it unset when nothing sits in front of the server. **Online play** will take players to that server with their chosen faction and format. Solo play and **Invite a friend** work independently of the ranked server.

Clickstrike, the original campaign and the legacy duel remain in source for offline comparisons and regression tests. Their playable pages and the legacy soundtrack are excluded from the public build.

## License

[MIT](LICENSE). Third-party notices are available under **How to play → Credits**. The legacy music in this repository is for personal use in this project.
