# Threat model

What somebody could try against Imposter, what stops them, and what is left. How each guard works is in [SECURITY.md](./SECURITY.md). Reviewed 25 December 2026. Go through it again when a new kind of message, sign-in or stored data is added.

**Worth protecting:** the secret word and roles until the result; people's accounts and email addresses; records and stats that mean something; the game staying up; the keys.

**Who might try:** a player who wants to win, a stranger at a public table, a bored person with a script, somebody after accounts. Not covered: Cloudflare, Supabase or Discord themselves being broken into.

The letters are STRIDE: **S**poofing, **T**ampering, **R**epudiation, **I**nformation leak, **D**enial of service, **E**levation of rights.

## Game server

| | What they try | What stops it | Checked by |
|---|---|---|---|
| S | Take somebody's chair by sending their id | The chair belongs to a secret key in that browser | `table-seats.test`, `abuse.test` |
| S | Join as somebody else's Discord id before they arrive | Only if `JOIN_VERIFY` or join passes are on. **Off today: risk 1** | `authorization.test` |
| T | Send a message only the host may send | One table says who may send what; refusals are logged | `authorization.test` |
| T | Send ids such as `constructor` to damage scores | Refused before anything reads them | `fuzz.test` |
| R | "I never removed that player" | Host actions are listed for the whole table | `table-control.test` |
| I | Read the imposter or the word off the connection | Each player is sent only their own card | `role-leaks.test` |
| D | Broken, huge or endless messages | Shape and size checks, a rate limit, then the connection is closed | `fuzz.test` |
| D | Open thousands of rooms or connections | 120 knocks a minute per address, 20 chairs and 60 connections a table | `abuse.test`, `full-table.test` |
| E | A banned player comes back | Ban on id and browser key. **Cleared browser: risk 3** | `abuse.test` |

## Website

| | What they try | What stops it | Checked by |
|---|---|---|---|
| S | Another website opens a table in somebody's name | Only listed sites may connect, and there are no cookies to borrow | `allowed-origins.test` |
| S | A copy of the site inside another page, to steal clicks | Only Discord may embed it | `security.spec` |
| T | A name or clue that is really a script | React writes text as text; only our own scripts may run | `hostile-text.spec`, `security.spec` |
| T | A picture that is really an address, or a name with hidden characters | Only known pictures; hidden characters are taken out | `plain-text.test` |
| I | Read a sign-in out of the address bar or a log | Room codes and queries are left out of logs and analytics | `room-log.test` |
| D | A broken new version | Old files are kept, and it can be rolled back in a minute | [OUTAGES.md](./OUTAGES.md) |

## Discord sign-in worker

| | What they try | What stops it |
|---|---|---|
| S | Send a fake `/imposter` command | Discord's signature is checked |
| S | Ask from another website, or with a sign-in made for another app | Only our page inside Discord may ask, and Discord is asked whose app it was (`signin.test`) |
| S | Use a sign-in code somebody else got | Codes work once, only for our app and only with its secret, which never leaves the worker |
| I | Read the app secret | It is a Cloudflare secret, never in the page or the repository |

## Database

| | What they try | What stops it | Checked by |
|---|---|---|---|
| S, E | Read or change another person's rows | Row rules on every table, and a list of who may call what | `database-access.test` |
| T | Invent wins | A round only counts as verified with a receipt signed by the game server, once. Live since 26 December 2026 | `verified-rounds.test` |
| I | Look somebody up by email | Emails stay in Supabase's own sign-in table, which the site cannot list | `database-privacy.test` |
| D | Fill the 500 MB | Limits on what one account can add; the daily usage check warns at 80 % | [USAGE.md](./USAGE.md) |

## Ways to cheat

| Cheat | Answer |
|---|---|
| Read the other role or word off the connection | Not sent until the result |
| Vote, guess or give a clue out of turn, twice, or late | The server decides, and its clock counts |
| Change the points in the browser | The browser only shows them |
| Watch from a second tab | People watching get neither word |
| Tell a friend the word, in voice or by message | Cannot be stopped: risk 2 |
| Look the pair up: the word lists are public in this repository | Cannot be stopped for built-in lists: risk 2. A host can type their own words |
| Play as several people to win a vote | Cannot be told apart without accounts: risk 3 |

## What is left

Humza decides whether each one is acceptable. **Not yet accepted.**

| # | Risk | How bad | Why it stays, or what would end it | Accepted |
|---|---|---|---|---|
| 1 | In Discord, a script can sit down under another person's Discord id | Medium: a prank, no access to their account | Ends when join checks are switched on, after one try with real Discord accounts | |
| 2 | Friends can share the word, or look the pair up | Low: they spoil their own game | Part of any party game | |
| 3 | Without accounts, a banned person can come back, and one person can hold several chairs | Medium on public tables | Accounts for everybody would end it, and most players would leave | |
| 4 | A script running in our page could take a saved sign-in from the browser | High if it happened, very unlikely: only our own scripts may run | A site without its own server has nowhere safer to keep it | |
| 5 | A big attack could use up the free daily allowance and close the game until midnight UTC | Medium: an outage, nothing stolen | The paid plan has no such limit | |
| 6 | One person has the keys to everything | High if that account is taken | Two-step sign-in on GitHub, Cloudflare, Supabase, Discord and Namecheap | |
