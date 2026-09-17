# Tasks 001 — Sessão ao vivo + Incentivo (P0–P4)

- **Versão:** 0.2.0
- **Data:** 2026-09-11
- **Plan base:** 001 v0.1.0 · **Constituição:** v2.2.0
- **Cobertura:** **P0 (Fundação)** e **P1 (Minha sessão, sem realtime)** concluídos e validados
  em Android real. Esta versão adiciona **P2 (Presença + sessão do amigo), P3 (Incentivos) e
  P4 (Resiliência + acabamento)** — realtime via Supabase, arquitetura já desenhada em
  `plan.md §3`.

**Convenções**

- `T###` id da tarefa. `[P]` = pode rodar em paralelo (arquivos independentes).
- `🔒` = **tarefa manual do Diego** (envolve criar conta/senha/dispositivo — o agente não faz).
- Cada tarefa traz **Feito quando** (critério de aceite). Ordem = dependências, salvo `[P]`.
- Regra sagrada (§2): tudo em free tier; nenhum serviço pago sem aprovação explícita.

---

## P0 — Fundação

### Setup do app

- [x] **T001** Inicializar app Expo (template TypeScript) + Expo Router; criar a estrutura de
      pastas do plan §7 (`app/`, `src/features`, `src/lib`, `src/theme`, `assets/`).
      _Feito quando:_ o app abre no Expo Go / dev build com uma rota inicial vazia.
- [x] **T002** [P] Configurar **TypeScript estrito** (`strict: true`, sem `any` implícito).
      _Feito quando:_ `tsc --noEmit` passa sem erros.
- [x] **T003** [P] ESLint + Prettier + **hooks de git**: pré-commit roda lint/format e
      **gitleaks** (scanner de segredos); pré-push roda os testes. (§8/§9 — guardrails em hooks.)
      _Feito quando:_ um commit com segredo fake é bloqueado; um push com teste falho é bloqueado.
- [x] **T004** Instalar e configurar **NativeWind v4** (tailwind config, babel, metro).
      _Feito quando:_ uma tela smoke usa classes utilitárias e renderiza corretamente.

### Design system (dois temas)

- [x] **T005** [P] Carregar fontes com `expo-font`: **Space Grotesk, Manrope, Anton, Barlow Semi
      Condensed**. _Feito quando:_ as quatro famílias renderizam em uma tela de teste.
- [x] **T006** Camada de **tokens theme-aware**: definir os dois conjuntos — **Impulso/Minimalista**
      e **Ânimo/Esportivo** (cores, tipografia, espaçamento, raios, sombras, ícones). _Depende de T004._
      _Feito quando:_ os tokens de ambos os temas existem num único ponto, sem cor hard-coded por tela.
- [x] **T007** `ThemeProvider` + hook `useTheme` + **persistência** da escolha e **troca em
      runtime**. _Depende de T006._ _Feito quando:_ alternar tema muda cor+tipografia+ícones ao vivo.
- [x] **T008** Componente reutilizável de **sombra "dura"** (tema Esportivo) consistente em
      iOS/Android (View de borda deslocada). _Feito quando:_ a sombra fica idêntica nas duas plataformas.

### Backend (Supabase, free tier)

- [x] **T009** 🔒 Criar **projeto Supabase (free)** e a conta; anotar URL e anon key.
      _Feito quando:_ o projeto existe no plano Free.
- [x] **T010** Configurar cliente `supabase-js` em `src/lib/supabase`, lendo URL/anon key de
      **variáveis de ambiente** (`.env` fora do git; segredos via EAS). _Depende de T009._
      _Feito quando:_ o app conecta e faz uma query trivial.
- [x] **T011** [P] Migração SQL: tabelas **`profiles`, `friendships`, `sessions`, `incentives`**
      e bucket de Storage `voice-incentives/` (plan §4). _Feito quando:_ a migração aplica limpa.
- [x] **T012** Políticas **RLS**: só amigos leem/assinam sessões e incentivos; `incentives` só
      aceita insert em **sessão ativa** entre amigos. _Depende de T011._
      _Feito quando:_ testes de RLS (amigo vê / estranho não vê / insert em sessão encerrada falha) passam.
- [x] **T013** **Auth por e-mail** mínima (signup/login) para ter usuário de teste (a UI de
      onboarding é outra spec). _Depende de T010._ _Feito quando:_ dá para logar e obter a sessão.

### Infra de testes e build

- [x] **T014** [P] Configurar **Jest + React Native Testing Library**.
      _Feito quando:_ um teste trivial roda com `npm test`.
- [x] **T015** 🔒 Rodar o app num **Android real** (dev build local ou EAS free) — validação
      começa por Android (§2). _Feito quando:_ o app abre num aparelho Android.

---

## P1 — Minha sessão (sem realtime)

> **TDD:** os testes (T016, T018) vêm **antes** da implementação e devem falhar primeiro.

### Núcleo testável primeiro

- [x] **T016** **Testes da máquina de estados** da sessão (plan §5): transições
      Iniciando→Ativa→Pausada→Travada→Encerrando→Encerrada; **"um toque nunca encerra"**; **encerrar só
      com hold completo** (cancela se soltar); **auto-pausa** por limiar; **auto-trava 30s**; **lembrete
      de pausa longa 10min**. _Feito quando:_ a suíte existe e falha (sem implementação ainda).
- [x] **T017** Implementar a **máquina de estados** (reducer tipado) até os testes de T016 passarem.
      `[→ decidir reducer vs Zustand]`. _Depende de T016._ _Feito quando:_ T016 verde.
- [x] **T018** **Testes de métricas** (tempo/distância/ritmo) a partir de amostras de localização
      mockadas, incluindo **buffer local** e **reconciliação** após "queda de rede". _Feito quando:_
      a suíte existe e falha primeiro.
- [x] **T019** Implementar o **serviço de métricas** com `expo-location` + buffer local (o treino
      nunca se perde). _Depende de T018._ _Feito quando:_ T018 verde.

### UI e comportamento da sessão

- [x] **T020** Tela **`sessao/[id]`**: métricas ao vivo + controles **Pausar** e **Travar**,
      nos dois temas. _Depende de T007, T017._ _Feito quando:_ pausar/retomar é 1 toque e reversível.
- [x] **T021** **Anel de "segurar para encerrar"** com `react-native-reanimated` (feedback visual;
      cancela ao soltar antes de fechar) + háptico. _Depende de T020._ _Feito quando:_ encerra só ao
      completar o hold configurado.
- [x] **T022** **Trava de tela**: bloqueia toques, **auto-trava 30s** (configurável), destravar
      **segurando** + háptico. _Depende de T020._ _Feito quando:_ toque comum é ignorado quando travada.
- [x] **T023** **Auto-pausa** (ritmo/movimento ≈ 0 por ~5–8s, retoma ao andar) + **lembrete de
      pausa longa 10min** (pergunta se quer encerrar; nunca encerra sozinho). _Depende de T017, T019._
- [x] **T024** [P] **Configurações mínimas** para os limiares (auto-trava, pausa longa, tempo de
      hold). _Depende de T007._ _Feito quando:_ alterar um limiar muda o comportamento na sessão.
- [x] **T025** **Persistir a sessão** em `sessions` ao encerrar e **transição para `resumo/[id]`**
      (stub do Resumo). _Depende de T017, T011._ _Feito quando:_ encerrar grava a linha e navega.
- [x] **T026** **Início mínima**: escolher modalidade e **Iniciar treino** → `sessao/[id]`
      (só o necessário para iniciar; feed/presença ficam para P2). _Depende de T020._

### Fechamento da fase

- [x] **T027** **Checkpoint humano P1**: rodar em Android real, revisar as travas de segurança na
      prática (pausar/encerrar/travar/auto-pausa) e conferir cobertura de testes do núcleo.

---

## Pré-requisito para P2–P4

- [x] **T028** **Autenticação mínima**: tela de login/cadastro por e-mail (usa
      `signInWithEmail`/`signUpWithEmail` já prontos em `src/lib/supabase/auth.ts`, T013) + gate
      de sessão no `_layout.tsx` raiz (sem sessão → tela de login). Só o essencial para logar —
      o resto do Onboarding (wizard de perfil, avatar, etc.) continua sendo spec própria, mesmo
      espírito da "Início mínima" (T026). _Feito quando:_ dá para logar/cadastrar pelo app e as
      abas só aparecem autenticado.

---

## P2 — Presença + sessão do amigo (realtime)

> Arquitetura de canais já desenhada em `plan.md §3` (`presence:friends`, `session:{id}` com
> eventos `metrics`/`state`/`incentive`). RLS de `sessions`/`friendships` já cobre "amigo vê,
> estranho não vê" desde a T012 — falta só o client-side.

- [x] **T029** **Testes do serviço de presença** (TDD): entrar/sair do canal de presença ao
      iniciar/encerrar sessão; lista de "quem está treinando agora" a partir de eventos
      mockados. _Depende de T017._
- [x] **T030** Implementar `src/features/presence/` (Supabase Realtime Presence) + ligar em
      `use-live-session.ts` (`track()` ao entrar em `ativa`, `untrack()` ao encerrar/desmontar).
      **Decisão de arquitetura a fechar aqui:** canal único `presence:friends` exige Realtime
      Authorization (RLS em `realtime.messages`) para não vazar presença a quem não é amigo;
      alternativa mais simples e recomendada (custo-zero/complexidade baixa): um canal por
      amizade (`presence:user:{friendId}`), já que o cliente sabe quem são os amigos via
      `friendships`. _Depende de T029._ _Feito quando:_ T029 verde.
- [x] **T031** [P] **Tela de Amigos mínima** (`(tabs)/amigos.tsx`, hoje stub): listar amizades
      aceitas, pedir amizade por e-mail, aceitar pedido. Sem dependência de T029/T030 — roda em
      paralelo. _Depende de T028._ _Feito quando:_ dá para pedir/aceitar amizade e ver a lista.
- [x] **T032** [P] **"Treinando agora"** na Início (`(tabs)/index.tsx`) — lista de amigos ativos
      (nome + modalidade), toque leva para `amigo/[id]`. _Depende de T030._ _Feito quando:_
      amigos aceitos com presença ativa aparecem com nome/modalidade; toque navega para
      `amigo/[id]`; sem presença ativa mostra estado vazio.
- [x] **T033** **Broadcast de `metrics`/`state`** no canal `session:{sessionId}` de dentro de
      `use-live-session.ts` (a cada atualização de métricas e a cada mudança de status).
      Intervalo de broadcast é decisão de task (equilibrar latência × cota do free tier —
      sugestão: mesmo intervalo do GPS, 1–2s). _Depende de T030 (mesmo arquivo)._ _Feito
      quando:_ canal assina assim que a sessão tem `id`, transmite status/métricas atuais ao
      assinar e a cada mudança (inclusive fora de "ativa", para quem assiste ver todas as
      transições), best-effort (não derruba a sessão em erro), `stop()` no unmount.
- [x] **T034** Tela **`amigo/[id].tsx`** (hoje stub): assina o canal da sessão ativa do amigo,
      mostra nome/modalidade/métricas ao vivo (spec C11), reflete quando ele encerra. _Depende
      de T033, T031._ _Feito quando:_ `useFriendSession` descobre a sessão do amigo via presença
      (T030) e assina o canal dela (T033); a tela mostra nome/modalidade/duração/distância/ritmo
      ao vivo e o rótulo de estado reflete toda transição, inclusive "Encerrada".
- [x] **T035** 🔒 **Checkpoint humano P2**: 2 contas reais em 2 aparelhos (ou 1 aparelho + 2
      sessões alternando login), amizade aceita, A treina, B vê "treinando agora" e entra na
      sessão de A vendo as métricas ao vivo.

---

## P3 — Incentivos

> Os 3 tipos (spec §3/constitution §3): **Voz** (gravar ≤10s), **Sons** (Frases + Efeitos
> empacotados) e **#Bora!** (voz de IA on-device, 1 toque). Tabela `incentives` + RLS ("só
> insere em sessão ativa entre amigos") já prontas desde T011/T012.

- [x] **T036** **Testes do serviço de incentivos** (TDD): monta payload por tipo; janela de
      frescor (~5s, descarta incentivo mais velho — plan §2.1); fila/ordenação por timestamp
      quando chegam quase juntos; insert em `incentives` + broadcast andam juntos. _Depende de
      T017._
- [x] **T037** [P] `src/features/incentives/incentive-service.ts` — `sendIncentive({sessionId,
recipientId, type, payload})`: insert em `incentives` (RLS já valida sessão ativa +
      amizade) + broadcast no canal `session:{sessionId}` evento `incentive`. Módulo isolado —
      pode ser construído em paralelo com P2 inteiro. _Depende de T036._
- [x] **T038** Hook de recepção — assina evento `incentive` na própria sessão, aplica frescor,
      enfileira por timestamp, expõe a fila para a UI consumir. _Depende de T037, T033 (mesmo
      arquivo `use-live-session.ts`)._
- [x] **T039** [P] **#Bora!** — botão de 1 toque em `amigo/[id].tsx` → `sendIncentive({type:
'bora'})`; recepção: `expo-speech.speak("Bora " + meuNomeDeTorcida + "!")` (nome do
      PRÓPRIO perfil, nunca trafega) + háptico. _Feito quando:_ chega e toca com o nome certo.
- [x] **T040** [P] **Sons** — seleção de Frase/Efeito em `amigo/[id].tsx` → `sendIncentive({type:
'som', soundId})`; recepção toca o asset local por id (`expo-audio`). 🔒 **Depende dos
      assets de som reais + licença de uso comercial (Diego fornece — plan §10.7)** — pode ir
      com 1–2 sons placeholder livres enquanto isso não chega, para não travar o resto.
      _Feito com 4 dos 6 assets recebidos (`Aplausos`, `Assobio`, `haja-coracao`,
      `que-isso-moreno`); `seven-nation-army.mp3`/`we-are-the-champions-copia.mp3` ficam de fora
      do catálogo até confirmação de licença de uso comercial (riffs/faixas de terceiros)._
- [x] **T041** [P] **Voz** — "Gravar" (≤10s, `expo-audio`) em `amigo/[id].tsx`, trata permissão
      de microfone negada sem travar as outras formas (spec C14), upload para o bucket
      `voice-incentives` (já existe) → `sendIncentive({type:'voz', url})`; recepção baixa e toca.
- [x] **T042** **UI de recepção** em `sessao/[id].tsx` — destaque ("@fulano mandou incentivo"),
      contador "N nesta sessão", feed da sessão. _Depende de T038._
- [ ] **T043** 🔒 **Checkpoint humano P3**: os 3 tipos de incentivo entre 2 aparelhos reais; tela
      travada recebendo em áudio (spec C10); permissão de microfone negada não trava #Bora!/Sons.
      _Achado na 1ª tentativa de campo (2 aparelhos Android + iPad): 3 bugs bloquearam o
      checkpoint, todos corrigidos — (1) auto-pausa disparava sozinha em poucos segundos mesmo
      andando/correndo: as primeiras amostras de GPS de uma sessão real costumam vir sem
      `speed` confiável, e o timer de auto-pausa não dava nenhuma margem pro GPS "esquentar"
      (fix: janela de aquecimento de `DEFAULT_AUTO_PAUSA_WARMUP_MS`, `use-live-session.ts`); (2)
      ritmo absurdo logo no início ("157997:33 /km"): jitter de GPS gerava uma distância
      positiva mas ínfima, dividindo quase por zero (fix: piso `MIN_DISTANCE_METERS_FOR_PACE`,
      `metrics-calculator.ts`); (3) crash "cannot add \`presence\` callbacks... after
      \`subscribe()\`" ao abrir a tela de um amigo já listado em "Treinando agora" — a Início e
      `amigo/[id]` assinavam o mesmo canal de presença ao mesmo tempo (a Início não desmonta
      quando `amigo/[id]` é empilhada por cima) e `supabase.channel()` deduplica por tópico,
      devolvendo o mesmo canal já `joined` pro segundo assinante (fix: registro compartilhado
      por tópico em `presence-service.ts`, com o mesmo padrão aplicado por precaução em
      `session-broadcast-service.ts`, onde o mesmo cenário não crashava mas causava starvation
      silenciosa de `metrics`/`state`). Reexecutar o checklist de campo do zero antes de marcar
      este item como feito._

---

## P4 — Resiliência + acabamento

- [x] **T044** **Buffer/reconciliação ao reconectar** (rede caiu e voltou) — presença e canal de
      sessão se reinscrevem; ressincroniza estado que pode ter sido perdido (ex.: reler
      `sessions.state` via query normal ao voltar). _Depende de T030, T033, T038._
      _Achado durante a implementação: a correção incluiu tornar `sessions.state` "vivo" durante
      o treino (`upsertLiveSessionState`, chamado a cada mudança de status), pré-requisito não
      previsto — sem ele, a RLS/Realtime Authorization do canal `session:{id}` e a RLS de
      incentivos rejeitavam toda transmissão de métricas/estado e todo incentivo contra o
      Supabase real (a única escrita em `sessions` era ao ENCERRAR), mesmo com os testes
      mockados passando._
- [x] **T045** [P] **Casos de borda**: amigo encerra enquanto sou espectador; incentivo em
      trânsito para sessão já encerrada (RLS já bloqueia o insert — garantir que o client não
      trava esperando); fan-out de vários torcedores ao mesmo tempo (Realtime já suporta
      nativamente — só validar).
- [ ] **T046** 🔒 **Checkpoint humano P4**: 2+ aparelhos Android reais, modo avião ligando/
      desligando durante o treino — métricas não se perdem, UI se recupera com elegância.
      iPhone real (mais adiante, constitution §2.5) para validar #Bora!/áudio em modo
      silencioso do iOS.
- [x] **T047** **Corrige tela do amigo travada em "Conectando…"** — achado ao tentar T043 com
      Android (atleta) + Expo web (observador, só havia 1 aparelho disponível): a tela do amigo
      saía de "Esperando X começar a treinar" (presença funciona) mas travava indefinidamente
      antes do primeiro evento `state`/`metrics` do canal `session:{id}`, sem nenhum erro — nem
      resolvia saindo e reentrando na tela. Causa: negação de RLS em Realtime Authorization é
      100% silenciosa (canal fica `SUBSCRIBED` normalmente, só a mensagem nunca chega), e havia
      uma corrida sem retry entre `upsertLiveSessionState` (garante a linha em `sessions` que a
      RLS exige) e o primeiro `sendState`/`sendMetrics` — se desse errado, ninguém tentava de
      novo pro resto da sessão. Fix: (1) o broadcast do atleta espera a primeira tentativa de
      `upsertLiveSessionState` terminar antes de assinar o canal; (2) o erro desse upsert agora
      aparece na tela do PRÓPRIO atleta (`sessionRowError`, antes descartado em silêncio); (3)
      `watchSessionBroadcast` ganhou um status de assinatura (`onSubscribed`) exposto como
      `channelError` em `useFriendSession`, mostrado na tela do amigo; (4) uma dica de "demorando
      mais que o esperado" (`isTakingTooLong`) cobre o caso em que o canal assina normalmente mas
      a RLS nega em silêncio — o caso mais provável aqui, já que reentrar na tela não resolveu.
      _Não é garantia de correção total — sem acesso ao painel do Supabase não deu pra confirmar
      100% a causa raiz (pode envolver amizade/RLS não descartável por código); o objetivo desta
      rodada foi fechar a corrida conhecida e parar de falhar em silêncio, pra que o PRÓXIMO
      teste de campo seja conclusivo. Deixado de fora por decisão consciente: ligar
      `broadcast: { ack: true }` no canal do atleta pra `channel.send()` reportar falha de
      verdade — funciona, mas adiciona um round-trip de rede a cada amostra de GPS e só dá pra
      validar contra o Supabase real, não com teste automatizado (próximo passo se T047 não for
      suficiente)._

---

## Notas

- **Custo zero:** nenhuma tarefa exige serviço pago. As únicas etapas com cadastro (T009) e
  dispositivo (T015) são manuais suas e permanecem no free tier. Supabase Realtime (P2–P4)
  continua dentro do free tier (200 conexões, 2M msgs/mês) — vigiar a cota do intervalo de
  broadcast de métricas (T033).
- **Assets externos:** os sons de incentivo (T040) precisam de arquivos com licença de uso
  comercial — fornecidos/aprovados pelo Diego, não gerados pelo agente.
- **Ordem geral:** T001→T004 (base) · T005–T008 (tema) · T009–T013 (Supabase) · T014–T015 (infra)
  · P1 em TDD (T016→T027) · T028 (auth mínima) · P2–P4 (T029–T046).
- **Paralelização em P2–P4:** T028 (auth) e T031 (Amigos) são isoladas, rodam em paralelo com
  tudo. T029→T030→T033→T038 convergem em `use-live-session.ts` — sequenciais entre si; depois de
  T030, T032 e T034 rodam em paralelo (arquivos diferentes). T037 (serviço de incentivos) é
  módulo isolado, dá para construir em paralelo com P2 inteiro. Dentro de P3, T039/T040/T041
  (#Bora!/Sons/Voz) são módulos independentes entre si — só a integração final em
  `amigo/[id].tsx`/`sessao/[id].tsx` precisa ser coordenada. T044–T046 (P4) ficam por último.
