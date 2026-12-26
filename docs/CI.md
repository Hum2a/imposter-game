# Checks before merging

Every pull request runs `.github/workflows/ci.yml`. One result, **`build`**, passes only when all of these do:

| Job | Checks |
|---|---|
| `checks` | Unit tests, icons and logos against their drawing, lint, types, build, speed on a phone |
| `e2e` (three parts) | Whole games in real browsers, and accessibility (axe) |
| `looks` | Every screen against its picture ([LOOKS.md](./LOOKS.md)) |
| `description` | The pull request says what changed and how to try it. New pictures need a word about the look, and a new logo, font or main colour needs Humza's yes ([DESIGN_QA.md](./DESIGN_QA.md)). Not asked of Dependabot. |

`flaky` runs too, but holds nothing up.

Node's version is in `.nvmrc`. Every job installs through `.github/actions/setup`, which keeps packages and Chromium between runs.

## A test that fails now and then

CI tries a failed test once more. If it then passes, the pull request gets a warning that names the test. Do not ignore it:

1. **Fix it.** Usually it looks before the page is ready: wait for text or a state, not for time.
2. **Cannot fix it now?** Open a ticket and put the tag and the ticket in the title: `test('chat scrolls @flaky PRJ-1234', …)`. It then runs in the `flaky` job only. A unit test refuses the tag without a ticket.
3. Take the tag off when the ticket is done.

## Merge rules

These are for people and agents alike:

- Everything reaches `master` through a pull request with a green `build`, squashed into one commit.
- Nobody force-pushes or deletes `master`.
- `.github/CODEOWNERS` lists what Humza should be asked about: the server, sign-in, the database, deploys and the look.
- One pull request per ticket. Merge your own, then delete the branch.

### Switching them on

`.github/rulesets/master.json` makes GitHub enforce this. Humza decided on 26 December 2026 to **leave it off**. The rules above are followed by agreement. To switch it on after all:

```bash
gh api -X POST repos/Hum2a/imposter-game/rulesets --input .github/rulesets/master.json
```

It asks for no approvals: the agents work under Humza's own login, and nobody can approve their own pull request. For the same reason it lets nobody around it, not even the owner.

### In an emergency

If it is on: Settings → Rules → Rulesets → `master` → **Disabled**. Do what is needed, then set it back to **Active**. If only the website is broken, going back in Cloudflare is quicker and needs none of this ([DEPLOY.md](./DEPLOY.md)).
