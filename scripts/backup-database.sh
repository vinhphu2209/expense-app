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

    # Our own tables and the list of applied migrations.
    pg_dump "$BACKUP_DB_URL" --format=custom --schema=public --schema=supabase_migrations --file=app.dump
    # The sign-in user: every row of ours points to it. Supabase owns these tables, so data only.
    pg_dump "$BACKUP_DB_URL" --format=custom --data-only --table=auth.users --table=auth.identities --file=auth.dump

    # A dump that cannot be read back is not a backup.
    pg_restore --list app.dump >/dev/null
    pg_restore --list auth.dump | grep -q "TABLE DATA auth users"

    tar -c app.dump auth.dump | age --encrypt --recipient "$BACKUP_AGE_RECIPIENT"
  ' >"$partial"

head -c 21 "$partial" | grep -q '^age-encryption.org/v1' || { echo "The backup is not encrypted" >&2; exit 1; }
mv "$partial" "$output"
echo "Encrypted backup written to $output"
