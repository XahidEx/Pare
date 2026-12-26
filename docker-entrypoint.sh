#!/bin/sh
set -e

PUID="${PUID:-1000}"
PGID="${PGID:-1000}"

mkdir -p /app/data

if [ "$(id -u)" = "0" ]; then
  chown -R "${PUID}:${PGID}" /app/data
  exec gosu "${PUID}:${PGID}" "$@"
fi

exec "$@"
