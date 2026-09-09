#!/usr/bin/env bash
# Formata automaticamente arquivos JS/TS/JSON após escrita (constituição §9: guardrail em hook).
# PostToolUse não bloqueia; só executa efeito colateral. Requer: jq, prettier/eslint no projeto.
set -euo pipefail
input="$(cat)"
path="$(printf '%s' "$input" | jq -r '.tool_input.file_path // empty')"
[[ -z "$path" || ! -f "$path" ]] && exit 0
case "$path" in
  *.ts|*.tsx|*.js|*.jsx|*.json)
    npx --no-install prettier --write "$path" >/dev/null 2>&1 || true
    npx --no-install eslint --fix "$path" >/dev/null 2>&1 || true
    ;;
esac
exit 0
