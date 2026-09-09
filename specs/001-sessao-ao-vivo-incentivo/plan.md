# Plan 001 — Sessão ao vivo + Incentivo

- **Versão:** 0.1.0 (rascunho)
- **Data:** 2026-09-02
- **Status:** Em revisão
- **Spec base:** 001 — Sessão ao vivo + Incentivo (v0.1.0)
- **Constituição base:** v2.2.0

> Este documento define **como** implementar a spec 001. Decisões de granularidade fina ficam
> marcadas como `[→ tasks.md]`. Tudo respeita a §2 da constituição (custo zero / free-tier).

---

## 1. Contexto técnico

- **App:** React Native + Expo (SDK atual), TypeScript estrito, Expo Router.
- **Estilo:** NativeWind v4 com **dois temas** (Impulso/Minimalista, Ânimo/Esportivo) via camada
  de tokens theme-aware.
- **Backend/infra (Supabase free):** Postgres, Auth (e-mail), Realtime (Broadcast + Presence),
  Storage. Sem servidor próprio no MVP.
- **Mídia/dispositivo:** `expo-audio` (gravar/tocar), `expo-speech` (#Bora! on-device),
  `expo-haptics` (vibração), `expo-location` (métricas + localização ao vivo).
- **Estado da sessão:** máquina de estados tipada no cliente. Recomendação: um reducer tipado
  dedicado (ou Zustand se precisar de estado global leve) — `[→ tasks.md]` decidir entre os dois;
  evitar dependência pesada (constituição §5).
- **Alvo:** iOS + Android; validação começa por Android (§2).

---

## 2. Decisões resolvidas (das perguntas em aberto da spec)

1. **Latência do incentivo.** Confirmação do toque (torcedor) por **UI otimista ≤ 200ms**;
   **entrega ponta a ponta alvo ≤ 1s (p95)**; **janela de frescor (TTL) ~5s** — incentivo mais
   velho que isso não é reproduzido.
2. **Limiares (configuráveis em Configurações):** auto-trava **30s**; lembrete de pausa longa
   **10min**; auto-pausa quando **ritmo/movimento ≈ 0 por ~5–8s**, retoma ao voltar a se mover.
3. **Gravação de voz:** máximo **10s**.
4. **#Bora!:** **síntese local on-demand no dispositivo do destinatário** — a rede carrega só o
   evento; o aparelho do atleta fala "Bora [nome de torcida]!" via `expo-speech`. Sem
   pré-geração e sem transferir áudio. Campo **"nome de torcida"** no perfil (padrão = primeiro
   nome) com preview. (Pré-geração + cache por nome só no upgrade Chirp 3 HD.)
5. **Modo silencioso / tela travada:** áudio configurado para **tocar mesmo no mudo durante a
   sessão** + **pulso háptico** a cada incentivo (reforço tátil).
6. **Sessão encerrada:** incentivo enviado a sessão não-ativa é **rejeitado e descartado**.
7. **Rede instável:** métricas do atleta **nunca perdidas** (buffer local + reconciliação ao
   reconectar); incentivos **efêmeros/best-effort** com frescor ~5s e ordenação por timestamp;
   presença por **heartbeat** com timeout curto. Plano B: **Ably** se a perda incomodar.

---

## 3. Arquitetura em tempo real

### 3.1 Canais

- **Presença — `presence:friends`** (por grupo de amigos): cada atleta em sessão faz
  `channel.track({ activity, session_id })`. Alimenta o "treinando agora" da Início. Reconciliação
  por heartbeat do próprio Presence; queda de rede remove o atleta após timeout curto.
- **Sessão — `session:{sessionId}`** (Broadcast, um canal por sessão):
  - evento **`metrics`** — atleta → inscritos (tempo/distância/ritmo, em intervalo, ex.: 1–2s).
  - evento **`state`** — atleta → inscritos (ativo/pausado/encerrado) — reflete na visão do amigo
    e sustenta a regra de "descartar se encerrada".
  - evento **`incentive`** — torcedor → atleta (payload conforme o tipo).

> O Supabase Broadcast é **best-effort (não garante entrega)** e efêmero — coerente com incentivo
> "na hora". Nada de replay tardio.

### 3.2 Fluxo de cada tipo de incentivo

- **#Bora!** → torcedor envia `{ type:'bora' }` (UI confirma na hora). Atleta, ao receber, se
  fresco e sessão ativa: `expo-speech.speak("Bora " + meuNomeDeTorcida + "!")` + háptico. O nome é
  resolvido **localmente** (perfil do próprio atleta) — nunca trafega nem é armazenado.
- **Som** → assets **empacotados no app** (Frases + Efeitos). Torcedor envia `{ type:'som',
soundId }`; o atleta toca o asset local por id. Sem upload; funciona offline.
- **Voz** → torcedor grava ≤10s (`expo-audio`), sobe para o Storage, envia `{ type:'voz', url }`;
  o atleta baixa e toca. Retenção curta (ver §5 privacidade).

### 3.3 Persistência para o Resumo

Entrega e registro são separados: o **remetente** grava o incentivo na tabela `incentives`
(fonte de verdade para o contador/Resumo) **e** faz o Broadcast (caminho rápido de reprodução).
O Resumo lê da tabela ao encerrar. Incentivo a sessão não-ativa é bloqueado por checagem/RLS
(não grava, não toca).

---

## 4. Modelo de dados (Supabase / Postgres)

- **`profiles`** — `id` (→ auth.users), `display_name`, `nome_de_torcida`, `avatar_url`, tema.
- **`friendships`** — `user_id`, `friend_id`, `status` (pendente/aceito). Define quem vê/entra em
  sessões.
- **`sessions`** — `id`, `athlete_id`, `activity_type`, `state`, `started_at`, `ended_at`,
  `distance`, `duration`, `pace`. Persistida para histórico/Resumo.
- **`incentives`** — `id`, `session_id`, `sender_id`, `recipient_id`, `type`
  (`voz`|`som`|`bora`), `payload` (url no Storage p/ voz; `soundId` p/ som; nulo p/ bora),
  `created_at`. Fonte do contador/Resumo.
- **Storage:** bucket `voice-incentives/` para os áudios de 10s (retenção curta).

**RLS (desde o início):** só amigos leem/assinam sessões e incentivos; `incentives` só aceita
insert para sessão **ativa** cujo `recipient` seja amigo do `sender`.

`[→ tasks.md]`: colunas exatas, índices, e políticas RLS detalhadas.

---

## 5. Máquina de estados da sessão (cliente)

Estados: **Iniciando → Ativa → Pausada → Travada → Encerrando → Encerrada** (spec §5).

- **Local-first:** métricas calculadas no dispositivo (a partir de `expo-location`), guardadas em
  buffer local e **broadcast** em intervalo; persistidas em `sessions` ao encerrar. Rede caindo
  **não perde** o treino.
- **Encerrar:** anel de "segurar" com `react-native-reanimated`; solta antes de fechar → cancela.
  Um toque nunca encerra.
- **Auto-pausa:** limiar de ritmo/movimento ≈ 0 por ~5–8s (configurável).
- **Auto-trava:** 30s após início (configurável); destravar segurando.
- **Métricas por modalidade:** MVP foca em atividades por GPS (Corrida/Bike/Trilha/Caminhada);
  Musculação/Natação entram como tempo/manual. `[→ tasks.md]` refinar por modalidade.

**Testes (TDD, constituição §9):** transições de estado (pausar/travar/encerrar-com-hold/
auto-pausa), e a regra "um toque nunca encerra".

---

## 6. Áudio, voz e háptica

- **Sessão de áudio** configurada para **tocar no modo silencioso** e permanecer ativa com a tela
  travada (como avisos de voz de apps de corrida). `[→ tasks.md]` config exata (iOS category /
  Android focus / background audio).
- **#Bora!:** `expo-speech` com voz PT-BR do sistema. Atenção: `expo-speech` não toca em modo
  silencioso do iOS por padrão — por isso a sessão de áudio acima é pré-requisito. `[→ tasks.md]`
  validar em iPhone real.
- **Háptica:** `expo-haptics` dispara um pulso a cada incentivo recebido.
- **Fila de reprodução:** incentivos quase simultâneos são enfileirados por timestamp; itens fora
  da janela de frescor (~5s) são descartados.

---

## 7. Estrutura do projeto (Expo Router)

```
app/
  (tabs)/inicio        # Início + Feed + "treinando agora"
  (tabs)/atividades
  (tabs)/amigos
  (tabs)/perfil
  sessao/[id]          # minha sessão ao vivo
  amigo/[id]           # sessão de um amigo (enviar incentivo)
  resumo/[id]          # transição pós-treino (spec própria)
src/
  features/session/    # máquina de estados, hooks, métricas
  features/incentives/ # envio/recepção, tts (#Bora!), sons, voz, háptica, fila
  features/presence/   # "treinando agora"
  lib/supabase/        # cliente, canais, RLS helpers
  theme/               # tokens dos dois temas (Impulso / Ânimo)
  components/
assets/sounds/         # Frases + Efeitos (empacotados)
```

---

## 8. Fases de entrega (incremental)

- **P0 — Fundação.** Projeto Expo + TS + NativeWind (dois temas + tokens); projeto Supabase
  (free) com Auth (e-mail), schema, RLS. Sem realtime ainda.
- **P1 — Minha sessão (sem realtime).** Máquina de estados completa com segurança
  (pausar/auto-pausa/travar/encerrar-com-hold) → transição para Resumo. **TDD no núcleo.**
- **P2 — Presença + sessão do amigo (realtime).** "Treinando agora"; entrar na sessão do amigo;
  ver métricas ao vivo via Broadcast.
- **P3 — Incentivos.** #Bora! (expo-speech + háptica + áudio em modo silencioso), Sons
  (empacotados), Voz (gravar ≤10s/upload/tocar). Entrega via Broadcast + persistência +
  frescor/descarte.
- **P4 — Resiliência + acabamento.** Buffer/reconciliação de métricas, heartbeat de presença,
  frescor/expiração de incentivos, casos de borda, validação em dispositivo real.

Cada fase termina com **testes + checkpoint humano** (constituição §9/§10).

---

## 9. Alvos não-funcionais

- **Latência:** confirmação ≤200ms; entrega ≤1s p95; frescor ~5s (§2.1).
- **Custo zero:** tudo no free tier; sons empacotados e #Bora! on-device economizam storage e
  mensagens; monitorar limites do Supabase (200 conexões, 2M msgs, 1GB storage).
- **Segurança/privacidade:** travas da sessão; voz só no MoveMind com retenção curta; localização
  e nome de torcida sem sair do necessário; RLS por amizade.
- **Resiliência:** treino nunca perdido; incentivos best-effort com frescor.

---

## 10. Decisões pendentes para o tasks.md

1. Reducer tipado vs Zustand para o estado da sessão.
2. Config exata da sessão de áudio (iOS/Android) para tocar no mudo + tela travada.
3. Cálculo de métricas por modalidade (GPS vs tempo) e suavização de ritmo.
4. Políticas RLS detalhadas e índices.
5. Intervalo de broadcast de métricas (equilíbrio latência × cota de mensagens do free tier).
6. Retenção/expiração dos áudios de voz no Storage.
7. Assets de som definitivos (quais frases/efeitos) e licença dos sons empacotados.
