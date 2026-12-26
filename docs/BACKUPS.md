# Backups

Supabase's free plan keeps no backups, and there is no going back to an earlier minute (that needs a paid plan). So GitHub makes one every night, in the **Backup** workflow:

1. It copies the accounts, the game's tables and the list of migrations.
2. It puts the copy into a new, empty Supabase database and compares the two: contents, privacy rules, who may read or call what, and functions.
3. It encrypts the copy and keeps it for 30 days under Actions → Backup → a run → Artifacts.

If any step fails, GitHub emails you. So a backup that exists has been restored once already.

| | |
|---|---|
| **Most that can be lost** | One day of play |
| **Time to put it back** | **Not timed yet by hand; allow an hour.** The machine's part is short: measured on 25 December 2026 with 20,000 rows, the copy took 9 seconds, a new local database 22 and the restore under 1. |
| **Owner** | Humza |

The live database is put back into a new local one every night. It has not yet been put into a second hosted Supabase project. That is the next rehearsal, once it has players in it.

Hosted Supabase changes on its own. Two things in the test follow it: the restore skips its `pg_attver` marks, and the new database uses the same version of the sign-in service as the live one. If a night fails with "unrecognized parameter" or "column does not exist", look there first.

## Switch it on

**On since 26 December 2026.** The first backup of the live database was made and restored that day. These are the steps for a new project.

1. Set the database address: `SUPABASE_DB_URL` in [DEPLOY_WORKFLOWS.md](./DEPLOY_WORKFLOWS.md).
2. Make a passphrase of 32 or more random characters in your password manager and **keep it there**. GitHub cannot show it to you again, and without it every backup is useless. Then paste it here:

   ```bash
   gh secret set BACKUP_PASSPHRASE --repo Hum2a/imposter-game
   ```

3. `gh variable set BACKUPS --body on --repo Hum2a/imposter-game`
4. Actions → Backup → **Run workflow**, and see it go green.

The repository is public, so anybody can download the encrypted file. The passphrase is all that protects it: no words, no reuse.

## Put it back

First stop and think: if one table is wrong, take only that table from the backup. The steps below replace everything. You need Docker, `psql` and Bash (Git Bash on Windows).

1. Set the parts that write to the database aside: `FLAGS_OFF = "friends,analytics"` ([FLAGS.md](./FLAGS.md)). People can still play. Only accounts, friends and history are missing.
2. Download and open the newest backup:

   ```bash
   gh run download <run id> --repo Hum2a/imposter-game --dir backup-file
   gpg --decrypt backup-file/*/backup.tar.gz.gpg | tar xz
   ```

3. Make a new Supabase project in London. Copy its session pooler address into `NEW_DB`.
4. Put the backup in, and check it:

   ```bash
   scripts/backup/backup.sh restore "$NEW_DB" backup
   scripts/backup/backup.sh check "$NEW_DB" backup
   ```

5. Do what a copy cannot carry: turn on anonymous and Discord sign-in, set the site address, and set `SUPABASE_DB_URL` to the new address. Then run **Migrate database** with *apply*, which also stores the signing secret.
6. Set the `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` secrets to the new project, and deploy the game server and the website. Take `FLAGS_OFF` out again.
7. Sign in, play a round, and see it in your history. Everybody has to sign in again.
8. Delete the opened backup from your computer. It holds email addresses.

## Rehearse it

Any pull request that touches the database or these scripts runs the whole thing with made-up people, loses the first database, and also checks that a missing row or a missing privacy rule is noticed. Once a quarter, do steps 2 to 4 with a real backup and a spare project, and write the time in the table above.

Somebody who deletes their data is still in older backups until those are 30 days old. The privacy page says so.
