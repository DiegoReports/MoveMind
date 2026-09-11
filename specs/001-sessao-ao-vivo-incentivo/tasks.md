# Tasks 001 — Sessão ao vivo + Incentivo (P0 + P1)

- **Versão:** 0.1.0 (rascunho)
- **Data:** 2026-09-02
- **Plan base:** 001 v0.1.0 · **Constituição:** v2.2.0
- **Cobertura desta rodada:** **P0 (Fundação)** e **P1 (Minha sessão, sem realtime).**
  P2–P4 (presença, sessão do amigo, incentivos, resiliência) virão em rodadas seguintes.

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

- [ ] **T027** **Checkpoint humano P1**: rodar em Android real, revisar as travas de segurança na
      prática (pausar/encerrar/travar/auto-pausa) e conferir cobertura de testes do núcleo.

---

## Notas

- **Não incluídos aqui (próximas rodadas):** presença "treinando agora", sessão do amigo,
  os três incentivos (#Bora!/Sons/Voz), entrega em tempo real, resiliência de rede — são P2–P4.
- **Custo zero:** nenhuma tarefa exige serviço pago. As únicas etapas com cadastro (T009) e
  dispositivo (T015) são manuais suas e permanecem no free tier.
- **Ordem geral:** T001→T004 (base) · T005–T008 (tema) · T009–T013 (Supabase) · T014–T015 (infra)
  · depois P1 em TDD (T016→T027).
