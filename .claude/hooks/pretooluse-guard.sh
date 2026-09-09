#!/usr/bin/env bash
# Guardrail do Claude Code (constituição §7/§9): bloqueia acesso a segredos e comandos
# destrutivos ANTES de executarem. Exit 2 = bloquear e devolver a mensagem ao Claude.
# Requer: jq.
set -euo pipefail
input="$(cat)"
tool="$(printf '%s' "$input" | jq -r '.tool_name // empty')"
path="$(printf '%s' "$input" | jq -r '.tool_input.file_path // empty')"
cmd="$(printf '%s' "$input" | jq -r '.tool_input.command // empty')"

# 1) Proteger arquivos de segredo (permite .env.example)
if [[ "$tool" =~ ^(Read|Edit|Write)$ && "$path" =~ \.env(\.|$) && ! "$path" =~ \.env\.example ]]; then
  echo "Bloqueado: acesso a arquivo de segredo ($path). Use variáveis de ambiente." >&2
  exit 2
fi

# 2) Bloquear comandos de shell destrutivos
if [[ "$tool" == "Bash" ]]; then
  if printf '%s' "$cmd" | grep -Eq 'rm[[:space:]]+-rf[[:space:]]+/|:\(\)\{|mkfs|dd[[:space:]]+if=|git[[:space:]]+push[[:space:]]+.*--force'; then
    echo "Bloqueado: comando potencialmente destrutivo. Peça confirmação ao humano." >&2
    exit 2
  fi
fi
exit 0
