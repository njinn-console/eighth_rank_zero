# Eighth Rank // Zero

A cyberpunk 3D chess game for mobile and desktop browsers. Green and purple hacker hardware fight for the eighth rank.

## Quick start (Windows, macOS, Linux)

1. Extract the ZIP into a new folder.
2. Install **Node.js 24** (https://nodejs.org/). No npm packages are required.
3. Open a terminal in the folder that contains `server.mjs`.
4. Run:

   ```text
   node server.mjs
   ```

5. Open **http://localhost:8000** in your browser. Use Login → New player? Create account to register a handle and password. For testing two people, use a separate browser profile or an incognito window so each has its own session.
6. Stop the server with Ctrl+C. To resume later, run the same command from the same folder.

The first start automatically creates `data/eighth-rank.sqlite`. Do not delete this database: it holds your players, friendships, invitations, current online matches, and completed win/loss/draw records. The game uses standard browser JS/CSS/canvas; the original chess rules and AI are written in Python and bundled to browser/server JavaScript.

## How to play

- **Arena**: play against the AI or pass the device between two local players. Practice games auto-save in that browser on that device. A brand-new operation clears the previous practice save.
- **Login**: create an account with a unique 3–20 character handle and at least 12-character password. Passwords are salted and hashed (never stored as plaintext).
- **Network**: friend search uses hacker handles. Both players accept a friendship, then one sends a challenge and the other accepts. Alternatively, two players choose Find match at roughly the same time. If nobody else is searching, wait or cancel.
- Online matches are saved after each legal move. If you close the browser or restart the server, sign in again and use **Network → Resume match**.
- **Stats**: completed online matches count toward wins, losses, draws and win rate. AI and local practice are unranked.
- Login is required for online play. Anyone can play solo without registering.

## Publish online (self-hosted)

You can deploy your own independent copy, with its own accounts and records. Static-only hosts cannot run the multiplayer backend. Use an always-on server (a small VPS or a container service with a persistent disk). The supplied Docker Compose setup is for a single Linux VPS; it uses Caddy for HTTPS.

### Option A — Docker Compose with HTTPS (recommended)

You need a cloud VM with a public IP, Docker Engine with the Compose plugin installed, and a domain or subdomain under your control.

1. Upload and extract this ZIP on the VM. In your DNS settings, point an A record for your game domain (for example, `chess.example.com`) to the VM's public IPv4 address. Add an AAAA record only if IPv6 is correctly configured.
2. Allow incoming TCP 80 and 443 at the VM's firewall/cloud firewall. Do **not** expose port 8000 directly. Restrict management access to your own administrator connection.
3. In the extracted folder, create `.env` from `.env.example`. Edit DOMAIN to your actual domain (no scheme or path).

   ```sh
   cp .env.example .env
   # edit .env: DOMAIN=chess.yourdomain.com
   docker compose up -d --build
   docker compose logs -f app caddy
   ```

4. Once DNS and HTTPS are working, open `https://chess.yourdomain.com`. Share that exact link with friends. Everyone can create an independent login and play.
5. Restart the app with `docker compose restart app`. To update the game, replace the source/build files and run `docker compose up -d --build` again.

Compose keeps the SQLite database in the persistent **game-data** volume. Do not run `docker compose down -v`: that deletes saved games and stats. Caddy handles TLS for the domain; the app is reachable only through the proxy.

### Option B — another Node-capable host

Deploy the extracted files to a host that supports Node.js 24 and persistent storage. Start command:

```sh
node server.mjs
```

Set these environment variables to match your host:

| Variable | Example | Why |
|---|---|---|
| HOST | 0.0.0.0 | Bind to the hosting environment. |
| PORT | 8000 | Use the host's assigned application port. |
| PUBLIC_URL | https://chess.yourdomain.com | Required for public binding; must be your actual HTTPS origin. |
| DB_PATH | /persistent/eighth-rank.sqlite | Must be on a durable writable volume. |
| TRUST_PROXY | 1 | Set only behind a trusted reverse proxy that controls forwarded client IPs. |

Configure the host's HTTPS reverse proxy to route the public domain to PORT. Restrict direct access to the app port. Run **one app instance** against the SQLite database. Do not deploy to ephemeral filesystem storage or multiple independent replicas; players would lose records or be unable to match across replicas.

## Backups and operation

- Back up the database regularly using SQLite's online backup tooling, or stop the app first and copy the SQLite file plus any accompanying WAL/SHM files together. Test restoring a copy.
- With Compose, stop the app before a filesystem-volume backup. Example from the project folder, with the service stopped: `docker compose stop app`; copy or export the named volume with your server's backup facility; then `docker compose start app`. Never delete the volume.
- The game has basic login rate limiting, password hashing, session expiry, same-origin requests, and server-validated chess moves. This is a small self-hostable game, not a fully managed identity product: it does not include email verification, password recovery, moderation/reporting, or sophisticated anti-abuse tooling. Before a broad public launch, plan operational monitoring, abuse controls, password recovery, and tested backups.
- HTTPS is required for public hosting. Do not expose the development HTTP port directly to the internet.
- 

## Source and customization

| File | Purpose |
|---|---|
| chess_engine.py | Original chess legality and AI (Python). |
| build.py | Python compiler/bundler. |
| web/ | Browser source, 3D canvas pieces, loading animation and responsive UI. |
| worker/runtime.js | Shared match, friend, challenge and stats API using SQLite-style bindings. |
| server.mjs | Standalone Node HTTP server, SQLite persistence and local registration/session authentication. |
| drizzle/0000_network.sql | Schema for online accounts' player profiles and game network. |
| dist/server/index.js | Prebuilt browser assets and game API (generated). |
| tests.mjs, test-db.mjs | Tests for game-network endpoints. |
| test-portable.mjs | Standalone sign-in, authenticated match and persistence integration test. |
| Dockerfile, compose.yaml, Caddyfile | Self-hosting configuration. |

To edit the chess engine or browser interface, install Python 3.10+ and rebuild:

```sh
python build.py
node tests.mjs
node test-portable.mjs
node server.mjs
```

On Windows, use `py -3 build.py` if the `python` command is unavailable. The supplied prebuilt bundle means you can run the game without installing Python first. Changes to the source require rebuilding. Keep the database separate from source code and don't commit it to a public repository.
