#!/usr/bin/env bash
# Backing up the database and putting it back (docs/BACKUPS.md). Needs Docker and psql.
#   backup.sh dump    <db url> <folder>   writes the folder
#   backup.sh restore <db url> <folder>   into a new, empty Supabase database
#   backup.sh check   <db url> <folder>   is that database the same as the backup?
#   backup.sh fresh   <folder>            starts an empty Supabase database on this computer, at $LOCAL_DB
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
LOCAL_DB=postgresql://postgres:postgres@127.0.0.1:54322/postgres
supabase() { npx --yes supabase@2.122.1 "$@"; }
print() { PGOPTIONS='-c search_path=' psql "$1" -X -v ON_ERROR_STOP=1 -f "$here/fingerprint.sql"; }
# Hosted Supabase marks every column with "pg_attver", for itself. No other database accepts it, and it is not ours.
ours() { sed -E "/^ALTER TABLE .* ALTER COLUMN .* SET \(\"?pg_attver\"?='?[0-9]+'?\);\$/d" "$1"; }

case ${1:-} in
  dump)
    mkdir -p "$3"
    print "$2" > "$3/fingerprint.txt"
    # Roles are left out: the game has none of its own, and Supabase's may not be changed.
    supabase db dump --db-url "$2" -f "$3/schema.sql"
    supabase db dump --db-url "$2" -f "$3/data.sql" --use-copy --data-only --schema public,auth
    # Which migrations have run. Without it the next deploy would run them all again.
    supabase db dump --db-url "$2" -f "$3/history-schema.sql" --schema supabase_migrations
    supabase db dump --db-url "$2" -f "$3/history-data.sql" --use-copy --data-only --schema supabase_migrations
    ;;
  restore)
    # A new project hands out more rights than ours: take those away first, and the backup brings its own.
    psql "$2" -X -q -v ON_ERROR_STOP=1 --single-transaction \
      -c 'alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated, service_role' \
      -c 'alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated, service_role' \
      -c 'alter default privileges for role postgres in schema public revoke all on functions from anon, authenticated, service_role' \
      -f <(ours "$3/schema.sql") -f <(ours "$3/history-schema.sql") \
      -c 'set session_replication_role = replica' \
      -f "$3/data.sql" -f "$3/history-data.sql" > /dev/null
    ;;
  check)
    print "$2" > "$3/restored.txt"
    # The names of what differs, never what is in it: this can end up in a public log.
    if diff <(grep -v '^rows ' "$3/fingerprint.txt") <(grep -v '^rows ' "$3/restored.txt"); then
      echo "Tables, rules, rights and functions: the same ($(grep -vc '^rows ' "$3/restored.txt") checked)."
    else
      echo 'The restored database is not the same.' >&2
      exit 1
    fi
    changed=$(diff <(grep '^rows ' "$3/fingerprint.txt") <(grep '^rows ' "$3/restored.txt") | sed -n 's/^[<>] rows \([^ ]*\) .*/\1/p' | sort -u)
    if [ -z "$changed" ]; then
      echo "Contents: the same in $(grep -c '^rows ' "$3/restored.txt") tables."
    else
      echo "Contents differ in: $(echo $changed)"
      # On a live database somebody may have played between the count and the copy.
      [ "${MAY_CHANGE:-}" = 1 ] || exit 1
    fi
    ;;
  fresh)
    mkdir -p "$2"
    (cd "$2" && { [ -d supabase ] || supabase init --force > /dev/null; } && supabase stop --no-backup > /dev/null 2>&1 || true)
    # Hosted Supabase updates its sign-in service, and its tables, before this tool does. AUTH_VERSION asks for the same one.
    if [ -n "${AUTH_VERSION:-}" ]; then
      mkdir -p "$2/supabase/.temp"
      printf '%s' "$AUTH_VERSION" > "$2/supabase/.temp/gotrue-version"
    fi
    (cd "$2" && supabase db start)
    ;;
  *)
    sed -n '2,7p' "$0" >&2
    exit 2
    ;;
esac
