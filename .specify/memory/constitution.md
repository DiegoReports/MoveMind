# MoveMind — Constituição do Projeto

- **Versão:** 2.2.0
- **Data:** 2026-09-02
- **Status:** Ativa
- **Muda em relação à v2.1.0:**
  - Entra a restrição inegociável **custo zero / free-tier first** (§2).
  - #Bora!: padrão passa a ser **expo-speech (on-device)**; **Chirp 3 HD (Google)** vira
    upgrade de qualidade dentro do free tier (com cartão + teto de quota).
  - Stack aponta os serviços gratuitos concretos; real-time e backend resolvidos para
    **Supabase (free)** no MVP; Apple Developer (US$99/ano) registrado como único custo previsto.
- **Escopo:** Versão de validação — **Modo AO VIVO + Incentivos, sem disputas**.

> Este documento define os princípios **inegociáveis** do MoveMind. Todo `spec.md`,
> `plan.md`, `tasks.md` e toda geração de código por agentes de IA devem respeitá-lo.
> Escolhas específicas de implementação vivem no `plan.md`, não aqui. Bases de referência:
> protótipos "MVP_MoveMind_minimalist" (tema Minimalista) e "MVP_MoveMind_neo" (tema Esportivo).

---

## 1. Identidade e propósito

MoveMind é um app **social de fitness** para pequenos grupos de amigos, baseado em
**treino ao vivo em tempo real** e no **incentivo mútuo por voz**.

Esta é a **versão de validação**: o objetivo é validar os fundamentos mais difíceis e mais
diferenciadores — **tempo real + incentivo por voz** — antes de construir a competição.

Loop central: **treinar → dar e receber incentivo ao vivo → manter a sequência.** Competição
fica **fora** desta versão. Aqui, o incentivo por voz não é "o diferencial": é o app inteiro.

Referência de mecânica: Runbuds (sessões sincronizadas ao vivo). MoveMind se diferencia pela
camada de incentivo (voz, sons, #Bora!).

---

## 2. Restrição de custo — custo zero / free-tier first (inegociável)

Todo o MVP roda a **custo zero**. Isso vale para **tudo** que for desenvolvido nesta fase.

1. **Sempre free tier.** Toda decisão de infra/serviço prefere a opção gratuita.
2. **Sem cartão quando houver alternativa equivalente.** Se um free tier exigir cartão
   (ex.: Google Cloud), é obrigatório configurar **teto de orçamento/quota que trave em zero**.
3. **Projetar dentro dos limites gratuitos** (conexões, mensagens, storage, builds, MAUs).
4. **Nenhum custo assumido em silêncio.** Qualquer escolha que gere custo recorrente ou exija
   pagamento é sinalizada explicitamente e aprovada — um agente nunca introduz custo sozinho.
5. **Único custo previsto e aceito:** Apple Developer Program (US$99/ano), necessário apenas
   para distribuir no iOS (TestFlight/App Store). **Adiado** para a fase de testes em iPhone.
   A validação começa no **Android** (sideload de APK = US$0) e no próprio dispositivo via
   Expo Go.

---

## 3. Linguagem ubíqua (glossário de domínio)

Termos canônicos. Agentes **não** inventam sinônimos no código, nas specs ou na UI.

**Em escopo (versão de validação):**

- **Sessão ao vivo** — treino do próprio usuário, sincronizado em tempo real com os amigos.
  Na própria sessão o usuário **só vê** os incentivos recebidos.
- **Sessão de amigo** — visão ao vivo do treino de um amigo, acessada pela tela inicial; é
  **de onde se envia** incentivo.
- **Incentivo** — apoio enviado durante a sessão de um amigo. **Três formas de enviar:**
  - **Voz** — gravação de áudio ao vivo (botão "Gravar").
  - **Sons** — biblioteca com **Frases** (áudios pré-gerados, "sabor brasileiro") e
    **Efeitos sonoros** (buzina, sineta, tambor de torcida, apito de juiz).
  - **#Bora!** — incentivo de **voz por IA**, de **um toque**, que reproduz "**Bora [nome]!**"
    (ex.: "Bora João!"). Não é "cheer" genérico; é sempre voz de IA com o nome.
- **Sequência (streak)** — dias ativos consecutivos, com **perdão** embutido e visível
  (ex.: "6 dias · 1 perdão").
- **Treinando agora** — presença ao vivo: quais amigos estão em sessão neste momento.
- **Feed** — histórico recente de treinos e incentivos dos amigos.
- **Atividade** — modalidade (Corrida, Bike, Musculação, Caminhada, Trilha, Natação, Outra).
- **Atividade manual** — registro manual de um treino não capturado ao vivo.
- **Resumo** — tela pós-treino (métricas + incentivos recebidos).
- **Trava de segurança** — proteções contra toque acidental durante o treino.
- **Tema** — sistema visual trocável: **Minimalista** ou **Esportivo** (ver §6).

**Termos proibidos:** "cheer", "kudos" (usar #Bora! ou "incentivo").

**Reservado para a versão completa (fora de escopo agora):**
Duelo 1v1, Time vs Time, Rei do Território, Território, **esforço relativo / normalizado**.

---

## 4. Princípios de produto (inegociáveis)

1. **Incentivo é o coração do app.** Voz, Sons e #Bora! são cidadãos de primeira classe.
2. **Baixa fricção sempre.** #Bora! é de um toque; Sons é uma seleção; Voz é gravar e enviar.
3. **#Bora! é voz de IA personalizada.** Sempre "Bora [nome]!".
4. **Incentivo é em tempo real, na sessão do amigo.** O valor está em chegar "na hora".
5. **Streak sempre tem perdão, e o perdão é visível.** Nunca zerar no primeiro deslize.
6. **Segurança do usuário em movimento é inegociável.** Durante a sessão:
   - Pausar é **um toque e sempre reversível**; um toque **nunca** encerra.
   - **Encerrar exige segurar** até o anel fechar (padrão 2s; configurável 1s/2s/3s).
   - **Trava de tela** contra toque acidental; destravar também é segurando.
   - Auto-pausa ao parar; lembrete após pausa longa.
   - **Contato de emergência** e **localização ao vivo para amigos apenas durante a sessão.**
7. **Privacidade da voz.** Gravações de voz **ficam só no MoveMind** — nunca enviadas a apps
   de terceiros conectados.
8. **Validar antes de expandir.** Tempo real + incentivo primeiro; disputas depois.

---

## 5. Stack e ferramental (free-tier)

**Stack fixa:**

- **React Native + Expo** (app nativo iOS/Android). SDK/CLI gratuitos.
- **TypeScript** em modo estrito.
- **Expo Router** (navegação file-based). Abas base: Início, Atividades, Amigos, Perfil.
- **NativeWind v4** para estilo (vocabulário Tailwind).
- **expo-audio** (gravação/playback de voz e efeitos). **Nunca `expo-av`** (removido no SDK 55).
- **react-native-reanimated** (anel de "segurar para encerrar", presença ao vivo, incentivos).
- **expo-haptics** (feedback tátil do #Bora! e da trava).
- **expo-location** (localização ao vivo, apenas durante a sessão).

**Serviços de apoio — todos em free tier:**

- **Backend + Auth + Banco + Realtime + Storage: Supabase (free).** Resolve real-time,
  backend, auth e storage num só lugar. Limites do free: 200 conexões simultâneas, 2M
  mensagens/mês, 500MB de banco, 1GB de storage; **o projeto pausa após 7 dias inativo**
  (projetar em torno disso). Configurar RLS desde cedo.
- **TTS do #Bora!: `expo-speech` (on-device) — padrão.** Grátis, offline, sem cartão, e o
  nome não sai do dispositivo. **Upgrade opcional de qualidade (dentro do free tier):**
  **Google Chirp 3 HD** — voz de nuvem expressiva, uso comercial em app permitido, franquia
  grátis de 1M caracteres/mês; **exige cartão + teto de quota travado em zero** (§2).
- **Push: Expo Push (grátis).**
- **Build/distribuição: EAS Free** (15 iOS + 15 Android/mês) ou **build local** (ilimitado).
  Distribuir **Android primeiro** (sideload de APK = US$0); iOS só quando necessário (§2).
- **Integrações de saúde:** HealthKit / Health Connect / Google Fit (APIs on-device,
  gratuitas) + Strava API (free, com rate limit).

**Proibições:**

- **Nenhum serviço pago ou que gere custo** sem aprovação explícita (§2).
- **ElevenLabs não pode ser embarcado no app no free tier** (a licença gratuita não permite
  uso em app); só entraria via plano pago, o que fere o custo zero.
- Não enviar gravações de voz para integrações de terceiros.
- Não introduzir dependência fora desta stack sem justificativa no `plan.md`.
- Não instalar pacote sugerido por IA sem confirmar que existe e é o oficial (anti-slopsquatting).
- Não usar padrões web-only (`<form>`, DOM); usar primitivos RN.

**Alvo de plataforma:** iOS e Android via Expo; validação começa por Android (§2).

---

## 6. Design system — dois temas, dois sistemas visuais

Dois temas **trocáveis a qualquer momento** (onboarding e Configurações → Tema). Cada tema é
um sistema visual completo e próprio: **paleta, tipografia e ícones**. Não há paleta única.

### Tema Minimalista — paleta "Impulso" (padrão do MVP)

- `#1F3A5F` Primária · `#8FA22B` Motivação · `#7C6BB0` Ao vivo · `#F7F8F8` Fundo · `#1B2124` Tinta
- Tipografia: **Space Grotesk** (UI) + **Manrope** (texto); Anton para display.
- Estética: linhas finas, cores discretas, espaço para respirar.

### Tema Esportivo — paleta "Ânimo"

- `#3E6B4E` Musgo · `#E7A93C` Âmbar · `#B4482F` Argila · `#F4EFE4` Papel · `#23201A` Tinta
- Tipografia: **Anton** (display) + **Barlow Semi Condensed** (UI/texto). Ícones próprios.
- Estética: neobrutalismo — traços fortes, sombras duras.

### Regras

- **Tokens primeiro e theme-aware:** cores, espaçamento, raios, bordas, sombras, tipografia e
  **ícones** em duas camadas de tokens (uma por tema); nunca hard-coded por tela.
- **Fonte da verdade visual:** os protótipos são referência de fidelidade; telas reconstruídas
  com primitivos RN e ícones extraídos do export.
- **Sombras "duras" (Esportivo)** não mapeiam 1:1 no nativo — componente reutilizável.
- **Acessibilidade** em ambos os temas é requisito.

---

## 7. Princípios de arquitetura

1. **Tempo real é o núcleo.** Sessão ao vivo, presença, entrega de incentivos e localização
   ao vivo. **Decidido para o MVP: Supabase Realtime (free)** — presença nativa cobre o
   "treinando agora". Plano B registrado: **Ably**, se entrega garantida/replay no reconnect
   virar crítica em rede instável (treino ao ar livre).
2. **Camada de voz isolada** — (a) gravação/entrega/playback de áudio e efeitos; (b) geração
   de voz para o #Bora!: **expo-speech (on-device)** no MVP; **Chirp 3 HD** como upgrade.
3. **Camada de ingestão de saúde** — Strava/Apple Saúde/etc. como módulo separado.
4. **Backend / auth / persistência: Supabase (free)** — auth por e-mail no onboarding.
5. **Máquina de estados da sessão** — iniciar → ativo → pausado (auto/manual) → travado →
   encerrando (hold) → encerrado. Encerrar nunca é acidental.
6. **Resiliência offline/rede instável** — a sessão degrada com elegância; treino nunca é
   perdido por falha de rede.
7. **Modelo de dados:** histórico pessoal (recordes, sequência/perdão) desde o início.
   Normalização de esforço relativo **não** entra nesta versão.

---

## 8. Segurança e privacidade (inegociáveis)

1. **Código gerado por IA é tratado como código de terceiros não-revisado** — ler, testar e
   rodar análise estática antes do merge.
2. **Revisão humana obrigatória** em: autenticação, tempo real, localização, TTS e qualquer
   código que toque dados de usuário.
3. **Segredos nunca no código nem no prompt** — variáveis de ambiente + scanner de segredos
   (ex.: gitleaks) em hook de pré-commit.
4. **Dados sensíveis (LGPD).** Atividade física, **frequência cardíaca**, **localização**,
   **gravações de voz** e **nome usado no TTS** são dados pessoais sensíveis: minimização,
   consentimento explícito, criptografia em trânsito e em repouso, e **política de retenção**
   (especialmente para gravações de voz — também por causa do 1GB de storage grátis).
5. **Voz fica no MoveMind** — nunca compartilhada com integrações de terceiros.
6. **#Bora! / privacidade do nome.** No padrão (**expo-speech on-device**) o nome **não sai do
   aparelho**. No upgrade Chirp 3 HD, o Google por padrão não retém nem treina com o áudio;
   ainda assim, **pré-gerar e cachear** por nome minimiza a exposição.
7. **Localização só durante a sessão.**
8. **Consentimento no momento de uso** — microfone, localização, notificações e saúde pedidos
   com justificativa; conexões revogáveis a qualquer momento.
9. **SAST + SCA** no pipeline antes do merge.

---

## 9. Qualidade e testes

1. **TDD para a lógica de núcleo:**
   - **Sequência com perdão** (contagem, quando perdoa, quando zera).
   - **Máquina de estados da sessão** (pausar/travar/encerrar-com-hold/auto-pausa).
   - **Entrega de incentivo** (Voz/Sons/#Bora! chegam à sessão certa, em tempo real).
   - **#Bora!** (gera/toca "Bora [nome]!" corretamente para o nome do destinatário).
2. **Evidência, não confiança** — "pronto" exige saída de teste demonstrável.
3. **Um agente escreve, outro revisa** (contexto separado) quando possível.
4. **Sem sobras web** (Vite/DOM) arrastadas para o app RN.

---

## 10. Processo de trabalho

1. **Spec-first, leve e evolutiva:** `spec → plan → tasks → implement`.
2. **Incremental:** uma frente por vez. **Primeira spec: Sessão ao vivo + Incentivo.**
3. **Custo zero em cada decisão** (§2) — validar o free tier antes de escolher qualquer serviço.
4. **Separar planejamento de implementação** (plan mode antes de codar).
5. **Guardrails em hooks, não em pedidos** (formatar, testar, checar segredos, bloquear comando
   perigoso). CLAUDE.md e skills são pedidos.
6. **Checkpoints com humano** ao fim de cada fase.
7. **Higiene de contexto:** subagentes para investigação; limpar sessão após correções falhas.

---

## 11. Escopo

**Em escopo (13 telas do protótipo de validação):**
Onboarding, Início + Feed, Sessão ao vivo (minha), Sessão de um amigo, Sons de incentivo,
Resumo, Atividades, Atividade manual, Adicionar amigos, Perfil, Configurações, Sessão ao vivo
e segurança, Apps conectados.

**Fora de escopo (versão completa):**
Disputas (Duelo 1v1, Time vs Time, Rei do Território) e normalização de esforço relativo.

---

## 12. Governança deste documento

- Mudanças exigem **bump de versão** (semver) e registro da data.
- Um princípio inegociável só muda por decisão explícita, nunca implicitamente por um agente.
- Decisões de infra tomadas aqui para o MVP (ex.: Supabase, expo-speech) podem ser revisitadas
  no `plan.md` de cada feature, respeitando sempre a §2 (custo zero).
- Em conflito entre um prompt e esta constitution, **a constitution vence**; o agente sinaliza
  o conflito em vez de contorná-lo em silêncio.
