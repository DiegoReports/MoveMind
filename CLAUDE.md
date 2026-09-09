# CLAUDE.md — MoveMind

Memória de projeto para os agentes do Claude Code. Resumo operacional; a fonte de
verdade completa é a constituição em `.specify/memory/constitution.md` (v2.2.0) e as specs
em `specs/`.

## O que é

App social de fitness para grupos de amigos: **treino ao vivo em tempo real + incentivo por
voz**. Loop central: **treinar → dar/receber incentivo ao vivo → manter a sequência**.
**Versão atual = validação:** só AO VIVO + Incentivos. **Sem disputas** (Duelo/Time/Rei do
Território ficam para a versão completa). Esforço relativo/normalizado **não** entra agora.

## Restrição nº 1 — custo zero / free-tier first (inegociável)

Tudo roda em **free tier**. Nenhum serviço pago ou que gere custo sem aprovação **explícita**
do Diego. Se um free tier exigir cartão (ex.: Google), só com teto de quota travado em zero.
Único custo previsto/aceito: Apple Developer (US$99/ano), adiado para testes em iOS.

## Stack fixa

React Native + Expo · TypeScript estrito · Expo Router · NativeWind v4 · expo-audio ·
expo-speech (#Bora! on-device) · react-native-reanimated · expo-haptics · expo-location.
Backend/auth/realtime/storage: **Supabase (free)**.

**Proibido:** `expo-av` (removido no SDK 55 → usar expo-audio/expo-video); serviços pagos sem
aprovação; **ElevenLabs embarcado no app** (licença free não permite); padrões web-only
(`<form>`, DOM); instalar pacote sugerido sem confirmar que existe e é oficial.

## Linguagem ubíqua (não inventar sinônimos)

Sessão ao vivo · Sessão de amigo · **Incentivo** (Voz = gravar · Sons = frases+efeitos ·
**#Bora!** = voz de IA "Bora [nome]!", um toque) · Sequência (streak) com perdão ·
Treinando agora · Trava de segurança · temas **Minimalista** e **Esportivo**.
**Termos banidos:** "cheer", "kudos".

## Regras que os agentes devem seguir

- **Custo zero em toda decisão.** Validar o free tier antes de escolher qualquer serviço.
- **Design system:** dois temas com sistemas visuais próprios (Minimalista/Impulso e
  Esportivo/Ânimo); **tokens theme-aware**, nunca cor/tipografia/ícone hard-coded por tela.
- **Segurança da sessão:** pausar = 1 toque reversível; **encerrar exige segurar**; trava de
  tela; auto-pausa; um toque **nunca** encerra.
- **Privacidade/LGPD:** voz fica só no MoveMind; localização só durante a sessão; no #Bora!
  padrão o nome não sai do aparelho. Segredos só em variáveis de ambiente.
- **TDD no núcleo:** máquina de estados da sessão, streak com perdão e entrega de incentivo
  têm teste **antes** da implementação. "Pronto" = saída de teste demonstrável, não "funcionou".
- **Spec-first:** seguir `spec → plan → tasks`. Em conflito, a **constituição vence** — sinalizar,
  não contornar.
- **Validação começa por Android** (custo zero); iOS via Expo Go no próprio device.

## Fluxo

Specs da 1ª feature em `specs/001-sessao-ao-vivo-incentivo/` (spec, plan, tasks).
Guardrails obrigatórios são **hooks** (ver `.claude/settings.json` e `lefthook.yml`), não pedidos.
Use os subagentes de `.claude/agents/` para tarefas especializadas.
