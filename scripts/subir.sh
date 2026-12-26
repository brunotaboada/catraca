#!/usr/bin/env bash
# Sobe o produto e só volta quando ele estiver respondendo, com a seed carregada.
set -euo pipefail
cd "$(dirname "$0")/.."
docker compose up --detach --build --wait app
echo "Catraca no ar em http://localhost:${CATRACA_PORTA_LOCAL:-4100}"
