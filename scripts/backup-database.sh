#!/usr/bin/env bash
# Makes an encrypted backup of a hosted database. Needs Docker, nothing else.
#
#   BACKUP_DB_URL=... BACKUP_AGE_RECIPIENT=age1... scripts/backup-database.sh <output-file.tar.age>
#
# The plain dump only ever exists in the container's memory. How to restore: docs/operations/restore-backup.md
set -euo pipefail

: "${BACKUP_DB_URL:?is not set}" "${BACKUP_AGE_RECIPIENT:?is not set}"
output="${1:?usage: backup-database.sh <output-file.tar.age>}"

mkdir -p "$(dirname "$output")"
partial="$output.partial"
trap 'rm -f "$partial"' EXIT

# --network host: also reaches a local database. pg_dump must be at least as new as the server (17).
docker run --rm --network host --tmpfs /dump:mode=700 \
  -e BACKUP_DB_URL -e BACKUP_AGE_RECIPIENT \
  alpine:3.22 sh -eu -o pipefail -c '
    apk add --no-cache --quiet postgresql17-client age >&2
    cd /dump

    # Our own tables, the list of applied migrations, and the schema of calo-app, which shares the
    # production project. pg_dump skips a schema that does not exist, as long as another one matches.
    pg_dump "$BACKUP_DB_URL" --format=custom --schema=public --schema=supabase_migrations --schema=calo --file=app.dump
    # The sign-in user: every row of ours points to it. Supabase owns these tables, so data only.
    pg_dump "$BACKUP_DB_URL" --format=custom --data-only --table=auth.users --table=auth.identities --file=auth.dump

    # A dump that cannot be read back is not a backup.
    pg_restore --list app.dump >app.list
    pg_restore --list auth.dump | grep -q "TABLE DATA auth users"
    if grep -q " SCHEMA - calo " app.list; then echo "With the schema calo" >&2; else echo "Without the schema calo: the database does not have it" >&2; fi

    tar -c app.dump auth.dump | age --encrypt --recipient "$BACKUP_AGE_RECIPIENT"
  ' >"$partial"

head -c 21 "$partial" | grep -q '^age-encryption.org/v1' || { echo "The backup is not encrypted" >&2; exit 1; }
mv "$partial" "$output"
echo "Encrypted backup written to $output"
