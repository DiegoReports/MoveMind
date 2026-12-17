# MoveMind

Sua primeira caminhada já é um treino. O MoveMind é um app para quem quer começar a se movimentar ou retomar o hábito com o apoio de amigos. Na caminhada do bairro, na primeira corrida ou no pedal de fim de semana, você pode receber aquele “bora!” de quem está torcendo por você enquanto treina.

O app foi pensado para pequenos grupos de amigos. Cada pessoa escolhe quando e como treinar, e quem estiver por perto ou do outro lado da cidade pode acompanhar a sessão e mandar um incentivo na hora. A primeira versão está em testes, com validação começando pelo Android.

## Como funciona

1. **Comece no seu ritmo.** Na aba **Início**, escolha sua modalidade e toque em **Iniciar treino**.
2. **Veja quem está treinando.** Adicione seus amigos e abra **Treinando agora** para acompanhar o treino de quem já começou.
3. **Mande um incentivo.** Na sessão do seu amigo, grave uma mensagem de voz, escolha um som ou toque em **#Bora!** para mandar um “Bora!” com o nome da pessoa.

## Telas do MoveMind

### Início e incentivos

Imagens do protótipo oficial no tema Neo, com dados ilustrativos. No **Início**, você escolhe o treino e vê quem está treinando. Na sessão de um amigo, pode gravar sua voz, escolher um som ou mandar um **#Bora!**.

| Início                                                                                                                                                          | Sessão de um amigo                                                                                                                                  | Sons de incentivo                                                                                                                      |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| <img src="assets/images/readme/prototipo-inicio-neo.png" alt="Protótipo do Início com modalidades, amigos treinando, sequência e treinos recentes" width="230"> | <img src="assets/images/readme/prototipo-incentivos-neo.png" alt="Protótipo da sessão de um amigo com os botões Gravar, Sons e #Bora!" width="230"> | <img src="assets/images/readme/prototipo-sons-neo.png" alt="Protótipo da seleção de sons com frases e efeitos de torcida" width="230"> |

### Registro manual

Capturas da versão de testes no Android. O registro manual permite anotar um treino que já aconteceu, como uma caminhada em que você esqueceu de abrir o app.

| Tema Minimalist                                                                                                                      | Tema Neo                                                                                                               |
| ------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| <img src="assets/images/readme/atividade-manual-minimalist.png" alt="Formulário de atividade manual no tema Minimalist" width="260"> | <img src="assets/images/readme/atividade-manual-neo.png" alt="Formulário de atividade manual no tema Neo" width="260"> |

## Andamento do projeto

### Tarefas concluídas na `main`

- Cadastro e login por e-mail, amizades e troca entre os temas Minimalista e Esportivo.
- Início de treino com tempo, distância e ritmo, além do acompanhamento de amigos pelo **Treinando agora**.
- Envio e recebimento de incentivos durante o treino, com **voz, Sons e #Bora!**.

### Tarefas em andamento

- Validar em aparelho o histórico, o resumo e a edição de atividades. Conferir se o registro manual é sincronizado quando a conexão volta.
- Validar os fluxos de primeiro acesso e perfil, o feed de amigos e a sequência de treinos com perdão para um dia de pausa.
- Repetir em dois Androids os cenários de sessão ao vivo, incentivos e reconexão após perda de sinal.

### Tarefas futuras

- Validar o MVP no iPhone, incluindo o treino com a tela bloqueada e o recebimento de incentivos.
- Explorar disputas individuais, em equipe e por território em uma fase posterior do produto.

Os detalhes do treino ao vivo e dos incentivos estão no [plano de tarefas do MVP](specs/001-sessao-ao-vivo-incentivo/tasks.md).

## Stack de tecnologia

| Área                      | Tecnologias                                                     |
| ------------------------- | --------------------------------------------------------------- |
| Aplicativo                | React Native, Expo, Expo Router e TypeScript                    |
| Interface                 | NativeWind, Tailwind CSS e React Native Reanimated              |
| Conta, dados e tempo real | Supabase Auth, PostgreSQL, Supabase Realtime e Storage          |
| Localização e áudio       | Expo Location, Expo Audio e Expo Speech                         |
| Testes e qualidade        | Jest, React Native Testing Library, ESLint, Prettier e Lefthook |

A `main` usa o Expo SDK 57. A versão em validação usa o SDK 58 e inclui MapLibre para mapas e SQLite com SQLCipher para armazenamento local.

## Para quem desenvolve

1. Na raiz do repositório, instale as dependências com `npm ci`.
2. Crie um `.env` a partir de [`.env.example`](.env.example). Preencha `EXPO_PUBLIC_SUPABASE_URL` e `EXPO_PUBLIC_SUPABASE_ANON_KEY` com a URL e a chave pública de um projeto de desenvolvimento com as [migrações do repositório](supabase/migrations/) aplicadas.
3. Execute `npm start` para abrir o Expo. Use `npm run android` para abrir no Android ou `npm run ios` para abrir no simulador iOS em um Mac.

Para as verificações locais, use `npm test` e `npm run lint`.

## Autoria

Desenvolvimento por [Diego Gonçalves](https://www.linkedin.com/in/dh-goncalves/).
