# 001: The server decides everything, the page only asks

## Why

In a game about a secret, one look into the browser's tools must not end the round.

## What we do

The table on the server deals the words, counts the votes and picks the winner. Each player is sent only what they may know. `tests/role-leaks.test.ts` plays rounds and looks for secrets in every message.

## What it costs

Every press waits for the server. The page may show your own press at once, never its result.

## When to look again

Never for roles, words and votes.
