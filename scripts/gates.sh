#!/usr/bin/env bash
# Roda os gates em container, com a mesma versão do Node do produto.
set -euo pipefail
cd "$(dirname "$0")/.."
docker compose --profile gates run --rm --build gates
