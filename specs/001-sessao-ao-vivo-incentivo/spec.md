# Spec 001 — Sessão ao vivo + Incentivo

- **Versão:** 0.1.0 (rascunho)
- **Data:** 2026-09-02
- **Status:** Em revisão
- **Constituição base:** v2.2.0
- **Telas de referência (protótipo):** Sessão ao vivo (minha), Sessão de um amigo, Sons de incentivo

> Esta spec descreve **o quê** e **o porquê** em termos de comportamento. Decisões de **como**
> (provedor de tempo real, latência-alvo, formatos de áudio, etc.) vivem no `plan.md`.
> Pontos a decidir estão marcados como `[DECISÃO EM ABERTO → plan.md]`.

---

## 1. Intenção (por quê)

O loop central do MoveMind é **treinar → dar e receber incentivo ao vivo → manter a sequência**.
Esta feature entrega esse loop: a pessoa treina numa **sessão ao vivo**, os amigos veem esse
treino em tempo real e enviam **incentivo** (voz, som ou #Bora!), e a pessoa recebe esse apoio
no meio do treino. É a fatia mais diferenciadora e de maior risco técnico do produto — por isso
é a primeira a ser validada, sem competição.

**Valor validado:** as pessoas treinam mais/melhor quando sentem a torcida dos amigos "na hora"?

---

## 2. Atores

- **Atleta** — quem está treinando; dono da sessão ao vivo.
- **Torcedor** — amigo que assiste à sessão do atleta e envia incentivo.

A mesma pessoa alterna entre os dois papéis em momentos diferentes.

---

## 3. Escopo

**Nesta spec:**

- Conduzir a própria sessão ao vivo (máquina de estados + segurança).
- Receber incentivo dentro da própria sessão.
- Ver a sessão de um amigo e enviar incentivo (voz, som, #Bora!) em tempo real.
- Presença ao vivo ("treinando agora") como porta de entrada para a sessão do amigo.

**Fora desta spec (outras specs):**

- Tela de Resumo pós-treino (só referenciamos a transição para ela).
- Regras da Sequência/streak com perdão (a conclusão da sessão alimenta o streak, mas as
  regras do streak são spec própria).
- Onboarding, Atividades, Atividade manual, Adicionar amigos, Configurações, Apps conectados.
- Qualquer disputa (versão completa).

---

## 4. Linguagem (além do glossário da constituição)

- **Estado da sessão** — situação atual da sessão do atleta (ver §5).
- **Anel de encerramento** — controle que fecha ao segurar, confirmando o encerramento.
- **Tipo de incentivo** — `voz` (gravação), `som` (frase ou efeito) ou `#Bora!` (voz de IA "Bora [nome]!").

---

## 5. Máquina de estados da sessão do atleta

Estados: **Iniciando → Ativa → Pausada → Travada → Encerrando → Encerrada.**

Regras inegociáveis (constituição §4.6):

- **Pausar é um toque e sempre reversível.** Um toque **nunca** encerra.
- **Encerrar exige segurar** o anel até ele fechar (padrão 2s; configurável 1s/2s/3s).
- **Travar tela** protege contra toque acidental; **destravar também é segurando**.
- **Auto-pausa:** pausa ao parar de se mover e retoma ao voltar a andar; um toque também pausa.
- Após pausa longa, o app **pergunta** se quer encerrar (não encerra sozinho).

`[DECISÃO EM ABERTO → plan.md]`: tempo padrão de auto-trava (protótipo sugere ~30s), limiar de
"pausa longa" (protótipo sugere ~10 min), e o que conta como "parado" para a auto-pausa.

---

## 6. Cenários (Dado / Quando / Então)

### 6.1 Iniciar e conduzir a própria sessão

**C1 — Iniciar treino**
Dado que estou na Início e escolhi uma modalidade (ex.: Corrida)
Quando toco em "Iniciar treino"
Então a sessão entra em **Ativa** e passo a ver tempo, distância e ritmo atualizando ao vivo.

**C2 — Pausar com um toque (reversível)**
Dado que minha sessão está **Ativa**
Quando toco em "Pausar"
Então a sessão vai para **Pausada**, as métricas param, e um novo toque **retoma** para Ativa.

**C3 — Um toque nunca encerra**
Dado que minha sessão está Ativa ou Pausada
Quando dou um toque simples em qualquer controle
Então a sessão **não é encerrada** em hipótese alguma.

**C4 — Encerrar segurando**
Dado que quero encerrar
Quando **seguro** o anel de encerramento até ele fechar (duração configurada)
Então a sessão vai para **Encerrada** e sou levado ao Resumo.
E se eu soltar antes de fechar, a sessão **permanece** no estado anterior.

**C5 — Travar e destravar a tela**
Dado que estou treinando
Quando a tela trava (por ação minha ou automaticamente após o tempo configurado)
Então toques comuns são ignorados
E só destravo **segurando** o controle de destravar.

**C6 — Auto-pausa**
Dado que minha sessão está Ativa
Quando eu paro de me mover
Então a sessão entra em **Pausada** automaticamente
E retoma para Ativa quando volto a me mover.

**C7 — Lembrete de pausa longa**
Dado que minha sessão está Pausada há bastante tempo
Quando o limiar de pausa longa é atingido
Então o app **pergunta** se quero encerrar — nunca encerra por conta própria.

### 6.2 Receber incentivo na própria sessão

**C8 — Só vejo o que recebo**
Dado que estou na minha sessão ao vivo
Então vejo **apenas os incentivos recebidos** — não envio incentivo de dentro da minha sessão.

**C9 — Incentivo chega em tempo real**
Dado que um amigo envia um incentivo para mim durante meu treino
Quando o incentivo chega
Então ele aparece **em destaque** (ex.: "@marina mandou incentivo") e é **reproduzido**:

- se for **voz**, toca a gravação do amigo;
- se for **som**, toca o efeito/frase escolhido;
- se for **#Bora!**, toca a voz de IA dizendo **"Bora [meu nome]!"**.
  E o **contador** "N nesta sessão" incrementa, e o incentivo entra no feed da sessão.

**C10 — Incentivo com a tela travada / celular no bolso**
Dado que minha tela está travada durante o treino
Quando recebo um incentivo
Então ele **é reproduzido em áudio** mesmo com a tela travada.
`[DECISÃO EM ABERTO → plan.md]`: comportamento em modo silencioso do iOS (o áudio on-device
pode não tocar em silent mode) — definir fallback (vibração/háptica?).

### 6.3 Ver a sessão de um amigo e enviar incentivo

**C11 — Entrar na sessão de um amigo ativo**
Dado que um amigo está "treinando agora"
Quando entro na sessão dele pela Início
Então vejo o nome, a modalidade e as **métricas dele ao vivo** (tempo, distância, ritmo).

**C12 — Enviar #Bora! (um toque)**
Dado que estou na sessão de um amigo
Quando toco em "#Bora!"
Então um incentivo de **voz de IA "Bora [nome do amigo]!"** é enviado e chega **na hora** na
sessão dele, e vejo "Você mandou #Bora! agora" no feed daquela sessão.

**C13 — Enviar um som**
Dado que estou na sessão de um amigo
Quando escolho "Sons" e seleciono uma **frase** ("sabor brasileiro") ou um **efeito** (buzina,
sineta, tambor de torcida, apito de juiz)
Então o som é enviado e reproduzido na sessão do amigo em tempo real.

**C14 — Enviar voz gravada**
Dado que estou na sessão de um amigo e tenho permissão de microfone
Quando toco em "Gravar", falo e envio
Então minha gravação é entregue e reproduzida na sessão do amigo.
E se a permissão de microfone estiver negada, o app **explica e oferece** ativar — sem travar
as outras formas de incentivo.

**C15 — Baixa fricção**
Dado qualquer envio de incentivo
Então nenhuma forma exige um fluxo de vários passos; **#Bora! é sempre um único toque**.

### 6.4 Presença ao vivo

**C16 — Treinando agora**
Dado que amigos estão em sessão neste momento
Quando abro a Início
Então vejo quem está "treinando agora" e consigo entrar na sessão de qualquer um deles.

---

## 7. Requisitos funcionais

- **RF-01** A sessão do atleta segue a máquina de estados da §5, com todas as regras de segurança.
- **RF-02** Encerrar exige segurar o anel; soltar antes de fechar cancela o encerramento.
- **RF-03** Pausar/retomar é um toque; um toque nunca encerra.
- **RF-04** Auto-pausa e auto-trava operam conforme os limiares definidos no plan.
- **RF-05** Na própria sessão, o atleta **só recebe** incentivos (não envia).
- **RF-06** Incentivo recebido é exibido em destaque, adicionado ao feed e contabilizado no contador.
- **RF-07** Incentivo recebido é **reproduzido em áudio** conforme o tipo (voz/som/#Bora!).
- **RF-08** O #Bora! reproduz voz de IA dizendo "Bora [nome do destinatário]!".
- **RF-09** Na sessão de um amigo, o torcedor vê as métricas ao vivo do amigo.
- **RF-10** O torcedor pode enviar incentivo por voz, som ou #Bora!, entregue em tempo real.
- **RF-11** #Bora! é um único toque; som é uma seleção; voz é gravar e enviar.
- **RF-12** A Início mostra a presença "treinando agora" e permite entrar na sessão de um amigo ativo.
- **RF-13** Concluir uma sessão gera a transição para o Resumo (detalhado em outra spec) e conta
  para a sequência (regras em outra spec).

---

## 8. Requisitos não-funcionais (referência à constituição)

- **RNF-01 (Tempo real)** O incentivo deve chegar "na hora". `[DECISÃO EM ABERTO → plan.md]`:
  latência-alvo aceitável (ex.: ≤ N segundos).
- **RNF-02 (Segurança)** Todas as travas da §5; contato de emergência disponível durante a sessão.
- **RNF-03 (Privacidade)** Gravações de voz ficam só no MoveMind; localização ao vivo é
  compartilhada com amigos **apenas durante a sessão**; no #Bora! padrão (on-device) o nome não
  sai do aparelho.
- **RNF-04 (Resiliência)** A sessão degrada com elegância em rede instável; o treino do atleta
  **nunca é perdido** por falha de rede.
- **RNF-05 (Custo zero)** Toda a feature opera dentro do free tier (constituição §2).
- **RNF-06 (Acessibilidade)** Alvos de toque adequados e rótulos de acessibilidade em ambos os temas.

---

## 9. Casos de borda

- Rede cai no meio da sessão: métricas do atleta continuam localmente; incentivos podem chegar
  atrasados. `[DECISÃO EM ABERTO → plan.md]`: bufferizar/reordenar/expirar incentivos atrasados.
- O amigo **encerra** enquanto estou na sessão dele: a tela reflete o encerramento; incentivos
  em trânsito para uma sessão já encerrada `[DECISÃO EM ABERTO → plan.md]`: descartar vs virar
  notificação.
- Vários amigos assistindo à mesma sessão ao mesmo tempo (fan-out de incentivos).
- Nome com caracteres especiais/acentos ou uso de apelido no #Bora!.
  `[DECISÃO EM ABERTO → plan.md]`: usar nome ou apelido, e como pré-gerar/cachear por nome.
- Dois incentivos chegando quase simultaneamente: ordem de reprodução e enfileiramento de áudio.
- Permissão de microfone negada: voz indisponível, demais formas seguem funcionando.
- Modo silencioso do dispositivo durante a reprodução do incentivo (ver C10).

---

## 10. Entidades-chave (conceitual, sem esquema)

- **Sessão ao vivo** — dono (atleta), modalidade, estado, métricas (tempo/distância/ritmo),
  marcações de início/pausa.
- **Incentivo** — remetente, destinatário, sessão, tipo (voz/som/#Bora!), conteúdo, momento.
- **Presença** — amigo, em-sessão (sim/não), modalidade atual.

---

## 11. Perguntas em aberto (para o plan.md)

1. Latência-alvo do incentivo ("na hora" = quantos segundos?).
2. Limiares: auto-trava (~30s?), pausa longa (~10 min?), definição de "parado" para auto-pausa.
3. Duração máxima da gravação de voz.
4. #Bora!: pré-gerar ao adicionar o amigo vs on-demand no primeiro uso; nome vs apelido.
5. Reprodução em modo silencioso (iOS) e com tela travada — fallback háptico?
6. Incentivo enviado a uma sessão já encerrada: descartar ou notificar.
7. Comportamento de rede instável: buffer, reordenação e expiração de incentivos.

---

## 12. Checklist de revisão

- [ ] Todos os cenários são testáveis (Dado/Quando/Então observável).
- [ ] Nenhum detalhe de implementação vazou para a spec.
- [ ] As regras de segurança da sessão estão completas e sem ambiguidade.
- [ ] Os três tipos de incentivo estão cobertos no envio e na recepção.
- [ ] Privacidade e custo zero respeitados (constituição §2, §8).
- [ ] Perguntas em aberto suficientes para destravar o plan.md.
