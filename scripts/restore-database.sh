#!/usr/bin/env bash
# Restores an encrypted backup into a database that has the migrations but no data.
# Needs Docker, nothing else. Read docs/operations/restore-backup.md first.
#
#   RESTORE_DB_URL=... scripts/restore-database.sh <backup.tar.age> <age-key-file>
set -euo pipefail

: "${RESTORE_DB_URL:?is not set}"
backup="$(realpath "${1:?usage: restore-database.sh <backup.tar.age> <age-key-file>}")"
key="$(realpath "${2:?usage: restore-database.sh <backup.tar.age> <age-key-file>}")"

docker run --rm --network host --tmpfs /dump:mode=700 \
  -e RESTORE_DB_URL -v "$backup:/backup.tar.age:ro" -v "$key:/key.txt:ro" \
  alpine:3.22 sh -eu -o pipefail -c '
    apk add --no-cache --quiet postgresql17-client age >&2
    cd /dump
    age --decrypt --identity /key.txt /backup.tar.age | tar -x

    # Never mix a backup into existing data.
    used=$(psql "$RESTORE_DB_URL" -v ON_ERROR_STOP=1 -Atc "select (select count(*) from auth.users) + (select count(*) from public.accounts)")
    if [ "$used" != 0 ]; then
      echo "The target database already has data. Nothing was changed." >&2
      exit 1
    fi

    # One transaction: everything is restored, or nothing is. Triggers stay off, so that history,
    # closed months and the audit trail come back exactly as they were.
    {
      echo "begin; set local session_replication_role = replica;"
      pg_restore --data-only --file=- auth.dump
      pg_restore --data-only --schema=public --file=- app.dump
      echo "commit;"
    } | psql "$RESTORE_DB_URL" -v ON_ERROR_STOP=1 --quiet >/dev/null
    echo "Restored."
  '
