# Platybot

A Discord bot for running a game of **kriegspiel** (a hidden-information wargame mediated by an
umpire) on a server. In a classic kriegspiel players don't see the whole board: they only know what
their side perceives, and all communication between them passes through an **umpire** who decides
what information is relayed, delayed, or distorted.

Platybot doesn't adjudicate the rules for you — that's the human umpire's job; it handles the
**infrastructure**: private per-player mailboxes, secret umpire-filtered messaging, turns, hidden
actions, configurable stats/resources, dice rolls, a searchable wiki, and automatic backups. All
state lives in SQLite, so a restart or crash never loses anything.

> Although the running example throughout these docs is a **space kriegspiel** (fleets, fuel,
> hull…), the bot is theme-agnostic: the resources and setting are defined by the umpire for each
> game.

---

## Table of contents

- [How a game works](#how-a-game-works)
- [Requirements](#requirements)
- [Create the Discord application](#create-the-discord-application)
- [Configuration (environment variables)](#configuration-environment-variables)
- [Running](#running)
- [Roles and permissions](#roles-and-permissions)
- [Command reference](#command-reference)
- [Configurable resources / stats](#configurable-resources--stats)
- [Eliminating and reviving players](#eliminating-and-reviving-players)
- [Wiki and LLM](#wiki-and-llm)
- [Backups and restore](#backups-and-restore)
- [Crash recovery](#crash-recovery)
- [Tests](#tests)
- [Project layout](#project-layout)

---

## How a game works

The game loop revolves around **turns** and **umpire-filtered messages**:

1. **Every player has a mailbox**: a private Discord channel assigned by a manager with
   `/mailbox set`. It's the only thing the player sees: their received messages, broadcasts, and
   whispers from the umpire.
2. **Secret messaging**: a player writes to another with `/send @recipient "text"`. The message is
   **not delivered directly**: it enters a queue (`pending`) that only the umpire sees via `/queue`.
3. **The umpire decides**: with `/schedule <id> <when>` they schedule delivery for the **next turn**,
   **N turns** ahead (useful to simulate communication lag / distance), or **hold** it if it
   shouldn't arrive yet.
4. **Hidden actions**: each player declares their move for the turn with `/action "text"`. One action
   is stored per player per turn (resending replaces it) and posted to the umpire's channel. Once all
   living players have submitted — or the deadline passes — the bot notifies the umpire.
5. **Resolving the turn**: the umpire resolves out of band (narration, dice, combat…), adjusts
   resources with `/stats`, whispers results to each player, and advances with `/pass-turn`, which
   increments the global turn and **delivers the messages scheduled** for that point.

The result is genuine information asymmetry. No one knows what the others did except what the umpire
chooses to reveal, and when.

---

## Requirements

- **Node 22+** (uses the built-in `process.loadEnvFile`, no `dotenv`) — or **Docker**.
- A **bot application** in the [Discord developer portal](https://discord.com/developers/applications).
- Bot permissions in the server to read/write the mailbox, actions, and backup channels.

---

## Create the Discord application

1. In the developer portal, create an application and, inside it, a **Bot**.
2. Under **Bot → Privileged Gateway Intents**, enable:
   - **Server Members Intent** (to read roles and know who is alive/dead).
   - **Message Content Intent** (to index the wiki).
3. Copy the bot **token** (it goes into `DISCORD_TOKEN`).
4. Invite the bot to your server with the `bot` and `applications.commands` scopes and permission to
   read and send messages in the relevant channels.
5. Create the **admin** and **manager** roles in your server and copy their IDs (right-click → *Copy
   ID* with developer mode enabled). Optionally a "dead" role.

---

## Configuration (environment variables)

Copy the template and fill it in:

```bash
cp .env.example .env
```

> ⚠️ **Security**: `.env.example` is a template. **Never** put a real token there or commit it: if a
> `DISCORD_TOKEN` reaches GitHub, Discord revokes it automatically and anyone who sees it can control
> your bot. Secrets belong only in `.env` (which must be in `.gitignore`).

| Variable | Required | Default | What it is |
|---|---|---|---|
| `DISCORD_TOKEN` | ✅ | — | Discord bot token |
| `GUILD_ID` | ✅ | — | ID of the server where commands are registered |
| `ADMIN_ROLE_ID` | ✅ | — | Role with full access (config, wiki admin, debug) |
| `MANAGER_ROLE_ID` | ✅ | — | Umpire/management role (turns, queue, stats, backups) |
| `DEAD_ROLE_ID` | ❌ | empty | Role that marks a player as eliminated ("dead") |
| `BACKUP_CHANNEL_ID` | ❌ | empty | Channel where backups are published |
| `DB_PATH` | ❌ | `./data/platybot.db` | Path to the SQLite file (persist it on a Docker volume) |
| `BACKUP_INTERVAL_HOURS` | ❌ | `24` | Automatic backups every N hours (`0` = manual only) |
| `LLM_PROVIDER` | ❌ | `none` | Provider for `/wiki ask`: `claude` \| `openai` \| `ollama` \| `none` |
| `ANTHROPIC_API_KEY` / `ANTHROPIC_MODEL` | ❌ | — / `claude-haiku-4-5-20251001` | Credentials/model if `LLM_PROVIDER=claude` |
| `OPENAI_API_KEY` / `OPENAI_MODEL` | ❌ | — / `gpt-4o-mini` | Credentials/model if `LLM_PROVIDER=openai` |
| `OLLAMA_URL` / `OLLAMA_MODEL` | ❌ | `http://localhost:11434` / `llama3.1` | Endpoint/model if `LLM_PROVIDER=ollama` |

If a **required** variable is missing, the bot won't start and tells you which one.

---

## Running

### Production (recommended): Docker

```bash
docker compose up -d        # start in the background
docker compose logs -f      # follow logs
docker compose down         # stop
```

`docker-compose.yml` mounts `./data` as a volume, so the DB survives restarts and image upgrades.

### Development

```bash
npm install
npm run dev     # tsx watch: reloads on save
```

### Build and run without watch

```bash
npm run build   # tsc + copies schema.sql into dist/
npm start       # node dist/index.js
```

On startup the bot **registers the slash commands** in the configured `GUILD_ID` (they appear almost
instantly, without the wait of global commands).

---

## Roles and permissions

Levels are **hierarchical**: `admin ⊇ manager ⊇ user`.

- **user** — any server member. Player commands (`/send`, `/action`, `/status`, `/stats view`,
  `/roll`, `/wiki search|ask`, `/help`).
- **manager** (`MANAGER_ROLE_ID`) — the umpire and whoever runs the game. Everything a user can do
  plus turn management, queue, mailboxes, broadcasts, whispers, stats, deadline, roster, backups, and
  audit.
- **admin** (`ADMIN_ROLE_ID`) — server configuration: channels, wiki management, and debug.

Each command checks the role before running; if you lack it, it replies with a private (*ephemeral*)
notice.

---

## Command reference

All are **slash commands** (no prefix).

### Player (`user`)

| Command | What it does |
|---|---|
| `/help` | List of available commands. |
| `/send <user> <text>` | Send a private message to another player. **Goes through the umpire**: enters as `pending` until a manager schedules it. |
| `/action <text>` | Declare your action for the turn. Stored (one per player per turn; resending replaces it) and posted to the umpire's channel. |
| `/status` | Current turn, deadline, and who has submitted an action (✅), is pending (⌛), or is dead (☠️). |
| `/stats view [user]` | View a player's resources/stats (defaults to yourself). |
| `/roll <dice>` | Dice roll in `NdM±K` style (e.g. `2d6+1`, `d20`, `3d8-2`). Shows each die and the total. |
| `/wiki search <query>` | Keyword search over channels designated as the wiki (top 5). |
| `/wiki ask <query>` | Natural-language question: RAG over the wiki + LLM (if `LLM_PROVIDER` ≠ `none`). |

### Manager (umpire)

| Command | What it does |
|---|---|
| `/mailbox set <user> <channel>` | Assign a player's private mailbox (managers do this, not players). |
| `/queue` | Messages in the queue (`pending`/`held`) awaiting the umpire's decision. |
| `/schedule <id> <next\|N\|hold>` | Schedule a message's delivery: `next` (next turn), `N` (in N turns), `hold` (freeze). |
| `/pass-turn` | Advance the global turn and deliver due messages. Idempotent and crash-safe. |
| `/broadcast <text>` | Announcement from the umpire to **every** mailbox. |
| `/whisper <user> <text>` | Private message from the umpire to **one** mailbox. |
| `/roster` | Players with their role, mailbox channel, and alive/dead status. |
| `/deadline <date\|clear>` | Set (`2026-07-25 20:00`) or clear the turn deadline. |
| `/stats set <user> <field> <n>` | Set a resource to an absolute value. |
| `/stats add <user> <field> <n>` | Add to a resource (use negatives to subtract). |
| `/stats define <name> [label] [default]` | **Create/update** a resource field (see next section). |
| `/stats undefine <name>` | Remove a resource field and all its values. |
| `/backup [full]` | Manual backup: incremental audit (`.jsonl.gz`); with `full`, also a complete snapshot (`.sqlite.gz`). |
| `/audit [export]` | Last 20 audit-log entries; with `export`, performs an incremental backup. |

### Admin

| Command | What it does |
|---|---|
| `/config action-channel <channel>` | Channel where actions and umpire notifications are posted. |
| `/config status-channel <channel> [days]` | Channel with the "live" status message. `days=0`: only on events; `days=N`: refresh every N days. |
| `/wiki designate <channel>` | Mark a channel as part of the wiki (it will be indexed). |
| `/wiki reindex` | Reindex all wiki channels (~500 recent messages per channel). |
| `/debug state` | Internal counters: turn, deadline, mailboxes, messages, wiki, audit. |

---

## Configurable resources / stats

Each player has a set of **resources** (integer counters) that the umpire defines **per game**,
without touching code. A new game is seeded with six classic fields — `health`, `money`, `victories`,
`defeats`, `enemy_kills`, `allied_deaths` — but you can add, relabel, or remove whichever you want.

### Defining resources

```
/stats define fuel Fuel 50
/stats define hull "Hull integrity" 100
/stats define oxygen "O₂ (life support)" 100
/stats define ammo Ammo 12
```

- **`name`** — internal identifier: lowercase, digits, and `_` (max 32). This is what you use in
  `/stats set|add`.
- **`label`** — the text shown in `/stats view` (defaults to `name`). You can use emojis and spaces
  inside quotes.
- **`default`** — the starting value for any player who hasn't had that resource adjusted yet
  (defaults to `0`).

`define` on an existing name **updates** its label and default without wiping values.

### Adjusting resources

```
/stats add @pilot fuel -10        # spend 10 fuel
/stats add @pilot hull -25        # take hull damage
/stats set @pilot oxygen 100      # refill life support to max
/stats view @pilot                # see everything
```

A player who never touched a resource starts from its **default** (no need to initialize it).

### Removing a resource

```
/stats undefine ammo
```

Removes the field **and** all its per-player values.

> **Technical note**: internally resources are a key-value model (`stat_fields` + `player_stats`),
> not fixed columns. On startup over an old DB with the 6-column `stats` table, the bot
> **automatically migrates** the data to the new model with no loss (see `migrateStats` in
> `src/db.ts`).

---

## Eliminating and reviving players

Assign the role configured in `DEAD_ROLE_ID` to a player in Discord to treat them as **dead**:

- They can't use `/send` or `/action`.
- They're excluded from the turn count (they don't block `/pass-turn` waiting on their action).
- They appear as ☠️ in `/status` and `/roster`.
- They **still receive** messages and broadcasts (they can observe as a ghost).

Remove the role to **revive** them.

---

## Wiki and LLM

- **Designate** channels as the wiki with `/wiki designate #channel` (admin) and **reindex** them
  with `/wiki reindex`. The bot indexes the ~500 most recent messages of each channel.
- `/wiki search <query>` searches by **keywords** (no embeddings: fast and free).
- `/wiki ask <query>` performs **RAG**: it retrieves the most relevant context from the wiki and
  passes it to an LLM to answer **using only that context**. Requires `LLM_PROVIDER` other than
  `none`.
- Providers supported via REST (no SDKs): **Claude** (Anthropic), **OpenAI**, and **Ollama** (local).
  Configure the matching key/model in `.env`.

---

## Backups and restore

- `/backup` publishes to `BACKUP_CHANNEL_ID` a compressed **incremental audit** (`.jsonl.gz`): only
  the rows new since the last backup (it keeps a persistent pointer).
- `/backup full` additionally attaches a **complete snapshot** of the DB (`.sqlite.gz`, made with
  `VACUUM INTO`).
- Automatic backups every `BACKUP_INTERVAL_HOURS` hours (`0` to disable).

**Restore**: download the `.sqlite.gz`, decompress it, and place it as `data/platybot.db`:

```bash
gunzip platybot.sqlite.gz
mv platybot.sqlite data/platybot.db
docker compose up -d
```

---

## Crash recovery

**All state lives in SQLite** (`data/platybot.db`), nothing in memory. On startup the bot
reconstructs its situation from the DB, so a restart or crash loses nothing:

1. **Turn, queue, deadline, actions, wiki, settings, and audit** are read straight from their tables.
2. **Interrupted deliveries**: a message becomes `delivered` only *after* it posts successfully. If
   the bot crashes mid `/pass-turn`, those messages stay `scheduled` with their turn already due; on
   startup, `recoverState()` calls `deliverDue()` (idempotent) and delivers them. No double delivery,
   because already-delivered ones are no longer `scheduled`.
3. **Live status message**: its `message_id` is stored in `settings`; on startup it's re-edited, or a
   new one is created if it had been deleted.
4. **Umpire notification**: the `umpire_notified` flag is in the DB, so after a restart the same turn
   isn't announced again.
5. **Incremental backups**: the `last_audit_backup_id` pointer persists and the next backup resumes
   exactly where it left off.

In short: `docker compose up` over the same volume resumes the game exactly where it was. See
`src/index.ts → recoverState()`.

---

## Tests

```bash
npm test        # node --test over src/**/*.test.ts
```

They cover the non-trivial logic: message scheduling and per-turn delivery, permissions, dice rolls,
backups, and the configurable resources (defaults, adjustments, and migration from the legacy table).

---

## Project layout

```
src/
  index.ts          Entry point: startup, command registration, recovery, handlers
  schema.sql        Idempotent SQLite schema (applied on every startup)
  db.ts             DB open, settings, and stats migration
  config.ts         Loads and validates environment variables
  permissions.ts    Role guards (user/manager/admin)
  turns.ts          Global turn state and message queue
  delivery.ts       Message delivery to mailboxes (idempotent)
  mailboxes.ts      Per-player mailboxes
  actions.ts        Turn actions
  players.ts        Alive/dead state
  status.ts         Live status message, broadcasts, umpire notifications
  stats.ts          Configurable per-player resources (key-value)
  wiki.ts / llm.ts  Wiki (search + RAG) and provider-agnostic LLM interface
  audit.ts          Append-only log
  backup.ts         Incremental and full backups
  scheduler.ts      Periodic ticker (notifications + status refresh + backups)
  commands/         One file per slash command
```

Stack: **TypeScript** on **Node 22**, **discord.js 14**, and **better-sqlite3** (synchronous). No
external database and no heavy dependencies: a single self-hosted process.
