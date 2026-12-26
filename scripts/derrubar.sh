#!/usr/bin/env bash
# Encerra tudo que a subida iniciou. Os dados ficam no volume; com --apagar-dados, somem também.
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ "${1:-}" == "--apagar-dados" ]]; then
  docker compose --profile gates down --remove-orphans --volumes
else
  docker compose --profile gates down --remove-orphans
fi
