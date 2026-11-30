# Security

## What the project handles

**The scene** (`src/`) reads your player name and wallet address from the Decentraland client. It also reads your avatar look, so the daily champion can be shown on the desktop. It holds no keys and asks for no signatures or payments.

**The board server** (`server/`) runs on Railway. When you start and finish a fight, the scene posts your name, address, run time and avatar look to it. It keeps the daily board of fastest clears. Nothing else is collected.

## Known limits

The board server does not watch the fight. It times a run from start to finish and rejects impossibly fast clears, but it cannot prove that a run was played fairly. Board times are trust based, so treat them as a game score, not a verified record.

## Secrets

This repo contains no secrets, keys or tokens. The board server needs none, and the only address in the code is the public URL of the board.

## Reporting an issue

Open a GitHub issue on this repo, or DM @dollar782 on X. For anything sensitive, use the DM and leave details out of the public issue.
