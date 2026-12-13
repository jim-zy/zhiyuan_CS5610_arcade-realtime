# zhiyuan_CS5610_arcade-realtime

The WebSocket service for Liar's Dice in Zhiyuan Zhao's Arcade (CS5610, Project 4).
It keeps each room's game in memory, checks every message against the rules, and sends each player only what they may see.

TypeScript, Hono and `ws`. Game rules and message types come from [`@peacestay/arcade-core`](https://www.npmjs.com/package/@peacestay/arcade-core).

## Run locally

```bash
npm install
cp .env.example .env    # fill in the values
npm run dev             # build and start
```

The API must be running too. `npm run typecheck` runs `tsc --noEmit`.

## Environment variables

| Name | Meaning |
|---|---|
| `PORT` | port to listen on (`4000` locally) |
| `API_URL` | the API's address |
| `TICKET_SECRET` | same as the API's; checks tickets |
| `SERVICE_SECRET` | same as the API's; sent to `/api/internal/*` |

## Messages

Every message is JSON: `{ type, payload }`.

| Direction | type | payload |
|---|---|---|
| browser → server | `auth` | `{ ticket }`, must be the first message |
| browser → server | `start` | `{}`, needs 3+ connected players |
| browser → server | `bid` | `{ quantity, face }` |
| browser → server | `challenge` | `{}` |
| server → browser | `lobby` | `{ roomId, players: [{ id, username, connected }] }` |
| server → browser | `state` | `PlayerView`: your own dice, only the dice count of others |
| server → browser | `error` | `{ message }`, sent only to the sender |

## How it works

- The browser gets a 30 second ticket from the API (through SvelteKit) and sends it first. This service checks its signature.
- When a game starts or ends, it tells the API with the service secret, and retries if the API is asleep.
- A player who leaves a game has 60 seconds to come back with their dice; after that they are out, so the game never waits forever.
- Rooms live in memory: a restart ends live games, but finished games are already saved by the API.
