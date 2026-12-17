# MoveMind

Sua primeira caminhada já é um treino. O MoveMind é um app para quem quer começar a se movimentar ou retomar o hábito com o apoio de amigos. Na caminhada do bairro, na primeira corrida ou no pedal de fim de semana, você pode receber aquele “bora!” de quem está torcendo por você enquanto treina.

## Como funciona

1. **Comece no seu ritmo.** Na aba **Início**, escolha sua modalidade e toque em **Iniciar treino**.
2. **Veja quem está treinando.** Adicione seus amigos e abra **Treinando agora** para acompanhar o treino de quem já começou.
3. **Mande um incentivo.** Na sessão do seu amigo, grave uma mensagem de voz, escolha um som ou toque em **#Bora!** para mandar um “Bora!” com o nome da pessoa.

## Uma prévia da versão em teste

As capturas do Android mostram o registro manual. Ele está em validação para você poder anotar um treino que já fez, como uma caminhada em que esqueceu de abrir o app.

| Tema Minimalist                                                                                                                      | Tema Neo                                                                                                               |
| ------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| <img src="assets/images/readme/atividade-manual-minimalist.png" alt="Formulário de atividade manual no tema Minimalist" width="260"> | <img src="assets/images/readme/atividade-manual-neo.png" alt="Formulário de atividade manual no tema Neo" width="260"> |

## Para quem desenvolve

O projeto usa Expo, React Native, TypeScript e Supabase.

1. Na raiz do repositório, instale as dependências com `npm ci`.
2. Crie um `.env` a partir de [`.env.example`](.env.example). Preencha `EXPO_PUBLIC_SUPABASE_URL` e `EXPO_PUBLIC_SUPABASE_ANON_KEY` com a URL e a chave pública de um projeto de desenvolvimento com as [migrações do repositório](supabase/migrations/) aplicadas.
3. Execute `npm start` para abrir o Expo. Use `npm run android` para abrir no Android ou `npm run ios` para abrir no simulador iOS em um Mac.

Para as verificações locais, use `npm test` e `npm run lint`.
