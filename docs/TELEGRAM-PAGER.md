# Telegram pager — the founder's gang-up flag

_Added 2026-09-26. Decision: the gang-up stays the founder's for now. The Front
Desk runs the rest of the quote cycle on its own and pages him on Telegram the
moment a draft needs his hands._

## What fires

| event | Telegram header | what he does |
|---|---|---|
| full spec arrives → quotation queued on `hold` | `GANG-UP NEEDED — draft #N` | gang it up in Illustrator, approve or edit the draft in the console |
| a numbered reply lands on `review` (send failed, window closed) | `NEEDS YOUR TAP — draft #N` | approve in the console |
| client asks for a person | `CLIENT WANTS A PERSON — draft #N` | take over the thread in Messenger (bot is quiet on it for 24h) |

The message carries the client's last line, the same SPEC / LAYOUT / PAPER /
COST / BAND briefing the console shows, why it was held, and the held reply text.
Long briefings are split into numbered parts (Telegram caps a message at 4096
characters). Plain text, no Markdown — a `<window>` in a spec line survives.

Without both secrets the Worker still queues the draft and logs
`telegram flag skipped: pager not configured`. Nothing else changes.

## One-time setup (5 minutes, from your phone + PowerShell)

1. **Make the bot.** In Telegram, open **@BotFather** → `/newbot` → name it
   (e.g. `GumaPrint Front Desk`) → username ending in `bot`. BotFather replies
   with the **bot token** (`123456789:AAH…`). Treat it like a password: it goes
   into the terminal only, never into chat or a file that gets committed.
2. **Open the chat.** Tap the bot's link, press **Start**, send it any message
   (`hi`). A bot cannot message you until you have messaged it.
3. **Get your chat id.** PowerShell (paste the token when prompted; the window
   holds it, so close it when done):

   ```powershell
   $tok = Read-Host "bot token"
   (curl.exe -s "https://api.telegram.org/bot$tok/getUpdates" | ConvertFrom-Json).result.message.chat | Select-Object id, first_name, username
   ```

   The `id` (a number, possibly negative for a group) is `TELEGRAM_CHAT_ID`.
4. **Upload both secrets** the same way the Meta ones went in — temp JSON +
   bulk, never the clipboard prompt:

   ```powershell
   cd "D:\All Apps\GumaPrint\apps\frontdesk-worker"
   $chat = Read-Host "chat id"
   $f = Join-Path $env:TEMP "tg-$([guid]::NewGuid().ToString('N')).json"
   @{ TELEGRAM_BOT_TOKEN = $tok; TELEGRAM_CHAT_ID = "$chat" } | ConvertTo-Json | Set-Content -Path $f -Encoding ascii
   npx wrangler secret bulk $f
   Remove-Item $f
   Remove-Variable tok, chat
   ```
5. **Deploy and check.** `npx wrangler deploy`, then open
   https://frontdesk.guma.one/ — `"telegram": true`.
6. **Prove it.** Send a full spec from the customer account (e.g.
   `clamshell box 6.3x6.2x2.25 2000 pcs`). Your phone should buzz with
   `GANG-UP NEEDED — draft #…` within a few seconds of the Messenger intake reply.

## Security notes

- The bot token is a secret with the same weight as the page token: anyone
  holding it can read the pager and post as the bot. Rotate via BotFather
  (`/revoke`) if it ever shows up in a screenshot or chat.
- The chat id is not secret on its own, but the health endpoint reports only
  `telegram: true|false`, never either value.
- The pager is one-way today. Replying on Telegram does nothing yet; approvals
  still happen in the admin console. A `/approve N` and `/price N 20` command
  path (Telegram webhook → Worker → Send API) is the natural next step once the
  approval queue moves to Neon.

## Code

- `packages/outs-calculator/src/telegram/notify.ts` — `sendTelegram`, `splitForTelegram`, `formatFlag` (fetch injectable, no Node built-ins, Worker-safe).
- `apps/frontdesk-worker/src/index.ts` — `Env.TELEGRAM_BOT_TOKEN?` / `TELEGRAM_CHAT_ID?`; `flag()` after every `queueDraft`; health reports `telegram`.
- Tests: `packages/outs-calculator/test/telegram.test.ts` (5), `apps/frontdesk-worker/test/worker.test.ts` (+1).
