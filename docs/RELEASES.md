# Releases

The version is in `package.json`. `server/package.json` carries the same one, and nothing else spells it out.

1. `npm run release -- minor` (or `patch`, `major`) writes the new version and its part of `CHANGELOG.md` from the commits since the last tag. Tidy the wording if it needs it.
2. Open a pull request with that and merge it.
3. On the newest `master`: `npm run release -- tag`. GitHub then runs every check on the tag, and makes a release with a list of every package inside.
4. For `major` and `minor`: `npm run soak -- 480` overnight, and add its report to the release ([MEMORY.md](./MEMORY.md)).
5. Put it live: database, then the workers, then the website ([DEPLOY.md](./DEPLOY.md)).

`major` is for a change that ends games people have open, `minor` for something new to play with, `patch` for the rest.

## The page and the server

They go live one after the other, and people keep tabs open for days. So each says which **protocol** it speaks: one whole number, in `src/lib/protocol.ts` and `server/src/protocol.ts`.

| | What happens |
|---|---|
| Same number | Nothing |
| The page is behind | Between rounds it offers the new version. The seat is kept. It asks once per number, because the website can be a few minutes behind the server. |
| The page is older than `OLDEST_CLIENT` | No seat. It says the page is out of date, with a button to load it again. |
| The server is behind | Nothing. New buttons do nothing until the server is updated, so deploy the server first. |

**Raise it** when an old page would show something wrong or get stuck: a new phase, a message or field that now means something else, a field that is gone. **Do not** for a new optional field, message or setting.

**Raise `OLDEST_CLIENT`** only when an old page cannot take part at all. Pages from before protocols count as 0 and are still let in: on 25 December 2026 three copies of the page from 10 December played a round on the new server, from lobby to vote.
