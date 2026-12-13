# KingmakerTools

A companion web app for groups playing the Pathfinder Second Edition *Kingmaker*
Adventure Path. It keeps track of the campaign logistics between sessions, so
your virtual tabletop (Foundry, Roll20 or plain paper) can stay focused on the
encounters.

It is built for players first. One person hosts it, and the whole party shares
it from their browser, on desktop or phone.

<img src="https://github.com/user-attachments/assets/a41177d2-62df-471b-9ebf-7315c798cf6a" alt="Dashboard with the in-game date, party wealth, objectives and companions">
<img src="https://github.com/user-attachments/assets/22f57fa9-866e-4d03-9e4a-70f7ca0f5053" alt="Party page showing companions out on quests">
<img src="https://github.com/user-attachments/assets/7bed8459-261e-449f-9cab-d3f3d59ecddf" alt="Kingdom founding wizard">

## What it does

- **Party:** characters and NPC companions, including who is away on a quest,
  stationed somewhere, injured or missing.
- **Inventory:** shared party loot by default, with items assigned to characters
  when needed. Bulk, encumbrance, coins and invested items follow the PF2e rules.
- **Campsite:** a drag-and-drop camp layout.
- **Kingdom:** the full kingdom building system, with a founding wizard, a hex map,
  settlement grids, structures and a step-by-step kingdom turn tracker. Supports
  both the official rules and the Vance & Kerenshara rule changes.
- **Log and calendar:** a campaign log and a Golarion calendar that the rest of
  the app keeps in sync with.

## Running it

### Desktop app (easiest)

Download the installer for your system from the
[latest release](https://github.com/prof958/KingmakerTools/releases/latest):
`.exe` for Windows, `.dmg` for macOS, `.AppImage` or `.deb` for Linux. It runs
everything on your computer, with no Docker or database to set up, and updates
itself when a new version is released.

To let your party join from their browsers, open **File → Host for party**,
turn on **Share on my network** and set a party password. The window shows the
address to send them. Your own window stays signed in.

Your campaign is saved in the app's data folder (**File → Open data folder**).
It is separate from any Docker install.

The installers aren't code-signed yet, so Windows SmartScreen asks you to
confirm (More info → Run anyway), and on macOS you right-click the app and
choose Open the first time.

### Docker

You need [Docker Desktop](https://www.docker.com/products/docker-desktop/)
(Windows or Mac) or Docker Engine (Linux).

1. Download `docker-compose.yml` from the
   [latest release](https://github.com/prof958/KingmakerTools/releases/latest)
   and put it in an empty folder.
2. Open it and change `APP_PASSWORD`. Everyone in your party logs in with this
   password.
3. In that folder, run:

   ```bash
   docker compose up -d
   ```

4. Open <http://localhost:3000>.

Party members on the same network can connect at `http://<host's IP>:3000`.
For friends elsewhere, run it on a small server (VPS) or share it with a tool
like Tailscale. If you put it behind HTTPS, set `SECURE_COOKIES: "true"` in the
compose file.

Your data is kept in Docker volumes, so it survives restarts and updates.

| Task | Command |
|---|---|
| Update to the latest version | `docker compose pull && docker compose up -d` |
| Stop | `docker compose down` |
| Back up the database | `docker compose exec db pg_dump -U kingmakertools kingmakertools > backup.sql` |

## Development

Requires Node.js 22 and Docker (for the local database).

```bash
cp .env.example .env
npm install
npm run dev:setup   # starts a local Postgres container and applies migrations
npm run dev
```

Open <http://localhost:3000> and log in with `kingmaker`.

To run the desktop app from source (uses its own embedded database, not the
Docker one):

```bash
npm install --prefix desktop
npm run desktop:build   # builds the server for the desktop app
npm run desktop:start   # opens it in Electron
npm run desktop:dist    # or: build an installer for this OS into desktop/dist
```

| Command | What it does |
|---|---|
| `npm test` | Run the tests |
| `npm run db:studio` | Browse the local database |
| `npm run db:seed` | Load the starter item catalog |
| `npm run db:reset` | Wipe the local database and start over |
| `npm run db:down` | Stop the local database, keeping its data |

The local database runs from `docker-compose.dev.yml` on its own Docker volume,
bound to localhost only. It is separate from any deployed instance.

Built with Next.js, React, Prisma, PostgreSQL and Tailwind CSS.

### Releasing

Bump `version` in `package.json`, then push a tag:

```bash
git tag v0.2.0 && git push origin v0.2.0
```

GitHub Actions runs the tests, publishes the `ghcr.io/prof958/kingmakertools`
image and creates a release with `docker-compose.yml` attached. It then builds
the desktop installers on Windows, macOS and Linux runners and attaches them,
with the `latest*.yml` files the installed apps check for updates.

## Rulebook data

Kingdom activities, structures and map art are extracted from the *Kingmaker
Player's Guide* (a free download from Paizo) and the fan-made *Vance &
Kerenshara's 2e Kingdom Building Rule Changes*. The PDFs are not included here.
To regenerate the data, place them in `docs/` as `Kingmaker+Players+Guide.pdf`
and `Vance and Kerenshara's 2e Kingdom Building Rule Changes.pdf`, then run the
matching `scripts/extract-kingdom-*.py` script (requires `pymupdf`).

KingmakerTools is an unofficial fan project and is not affiliated with or
endorsed by Paizo Inc.

## More screenshots

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/inventory.png" alt="Inventory"><br><b>Inventory.</b> Shared loot with bulk, value and owner.</td>
    <td width="50%"><img src="docs/screenshots/kingdom-map.png" alt="Kingdom map"><br><b>Kingdom map.</b> Reconnoiter and claim hexes on the Stolen Lands map.</td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/kingdom-settlement.png" alt="Settlement"><br><b>Settlements.</b> Build structures on the urban grid.</td>
    <td><img src="docs/screenshots/kingdom.png" alt="Kingdom overview"><br><b>Kingdom overview.</b> Resources, abilities and ruin.</td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/kingdom-turn.png" alt="Kingdom turn"><br><b>Kingdom turn.</b> Every step of the turn, in order.</td>
    <td><img src="docs/screenshots/campsite.png" alt="Campsite"><br><b>Campsite.</b> Lay out the camp and plan the watch.</td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/log.png" alt="Log"><br><b>Log.</b> Session notes plus an automatic record of changes.</td>
    <td align="center"><img src="docs/screenshots/mobile-dashboard.png" alt="The dashboard on a phone" width="200"><br><b>On a phone.</b> The dashboard on mobile.</td>
  </tr>
</table>
