// T031 — Amigos mínima: pedir amizade colando o ID de usuário (busca por e-mail é outra spec,
// ainda não escrita — ver a nota de descoberta em `friendship-service.ts`), aceitar pedidos
// recebidos e ver a lista de amigos aceitos.
import type { ReactNode } from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from 'expo-router';

import { PressableOpacity } from '@/components/pressable-opacity';
import { useAuthSession } from '@/features/auth/use-auth-session';
import {
  acceptFriendship,
  isValidUuid,
  listAcceptedFriendships,
  listPendingIncoming,
  listPendingOutgoing,
  requestFriendship,
} from '@/features/friends/friendship-service';
import type { FriendshipParticipant } from '@/features/friends/friendship-service';
import { borderWidth, textStyle, useTheme } from '@/theme';
import type { Theme } from '@/theme';

function inputStyle(theme: Theme) {
  return [
    textStyle(theme, 'body'),
    {
      minHeight: theme.spacing['5xl'],
      borderRadius: theme.radii.md,
      borderWidth: borderWidth(theme),
      borderColor: theme.colors.border,
      paddingHorizontal: theme.spacing.lg,
      color: theme.colors.ink,
    },
  ];
}

function SectionTitle({ theme, children }: { theme: Theme; children: string }) {
  return (
    <Text style={[textStyle(theme, 'caption'), { color: theme.colors.inkMuted }]}>
      {children.toUpperCase()}
    </Text>
  );
}

/** Uma linha de amigo/pedido. `displayName` vem `null` quando a RLS de `profiles` ainda não
 * libera o perfil do outro lado (pedido pendente — ver `friendship-service.ts`); nesse caso
 * mostra o próprio ID, que é o único jeito de reconhecer quem é até o pedido ser aceito. */
function FriendRow({
  theme,
  participant,
  action,
}: {
  theme: Theme;
  participant: FriendshipParticipant;
  action?: ReactNode;
}) {
  const semNome = !participant.displayName;

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.sm,
        borderRadius: theme.radii.md,
        borderWidth: borderWidth(theme),
        borderColor: theme.colors.border,
        backgroundColor: theme.colors.surface,
        paddingVertical: theme.spacing.sm,
        paddingHorizontal: theme.spacing.md,
      }}
    >
      <View style={{ flex: 1 }}>
        <Text
          selectable={semNome}
          numberOfLines={1}
          ellipsizeMode={semNome ? 'middle' : 'tail'}
          style={[textStyle(theme, 'body'), { color: theme.colors.ink }]}
        >
          {participant.displayName ?? participant.userId}
        </Text>
        {semNome ? (
          <Text style={[textStyle(theme, 'caption'), { color: theme.colors.inkMuted }]}>
            Nome aparece quando o pedido for aceito
          </Text>
        ) : null}
      </View>
      {action}
    </View>
  );
}

export default function AmigosScreen() {
  const { theme } = useTheme();
  const { session } = useAuthSession();
  const userId = session?.user.id;

  const [aceitas, setAceitas] = useState<FriendshipParticipant[]>([]);
  const [recebidos, setRecebidos] = useState<FriendshipParticipant[]>([]);
  const [enviados, setEnviados] = useState<FriendshipParticipant[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [atualizando, setAtualizando] = useState(false);
  const [erroLista, setErroLista] = useState<string | null>(null);

  const [novoId, setNovoId] = useState('');
  const [erroFormulario, setErroFormulario] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [aceitandoId, setAceitandoId] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    if (!userId) return;
    setErroLista(null);
    try {
      const [listaAceitas, listaRecebidos, listaEnviados] = await Promise.all([
        listAcceptedFriendships(userId),
        listPendingIncoming(userId),
        listPendingOutgoing(userId),
      ]);
      setAceitas(listaAceitas);
      setRecebidos(listaRecebidos);
      setEnviados(listaEnviados);
    } catch (erro) {
      setErroLista(erro instanceof Error ? erro.message : String(erro));
    }
  }, [userId]);

  useEffect(() => {
    let cancelado = false;
    // Falso positivo do lint: ele traça que `carregar` (local) faz setState e marca a chamada
    // em si, mas o setState real só roda dentro do `.finally`, protegido por `cancelado` — mesmo
    // padrão de `use-auth-session.ts` (carregar uma vez + cancelar no unmount).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    carregar().finally(() => {
      if (!cancelado) setCarregando(false);
    });
    return () => {
      cancelado = true;
    };
  }, [carregar]);

  // A tela não tem realtime próprio (RLS de `friendships` já limita quem vê o quê, mas não há
  // canal assinado aqui) — sem isso, um pedido aceito do OUTRO lado (quem enviou) só aparecia
  // depois de sair e voltar pra aba manualmente (relatado em teste manual: precisou de F5 na
  // versão web). Refetch silencioso (sem mexer no spinner de `carregando`) toda vez que a aba
  // ganha foco de novo — pula a primeira chamada porque o efeito de montagem acima já cobre ela.
  const primeiraExecucaoRef = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (primeiraExecucaoRef.current) {
        primeiraExecucaoRef.current = false;
        return;
      }
      void carregar();
    }, [carregar]),
  );

  async function handleAtualizar() {
    setAtualizando(true);
    await carregar();
    setAtualizando(false);
  }

  async function handleAdicionar() {
    const friendId = novoId.trim();
    if (!isValidUuid(friendId)) {
      setErroFormulario(
        'Cole um ID de usuário válido (copiado do Perfil de quem você quer adicionar).',
      );
      return;
    }
    if (!userId) return;

    setErroFormulario(null);
    setEnviando(true);
    try {
      await requestFriendship(userId, friendId);
      setNovoId('');
      await carregar();
    } catch (erro) {
      setErroFormulario(erro instanceof Error ? erro.message : String(erro));
    } finally {
      setEnviando(false);
    }
  }

  async function handleAceitar(friendshipId: string) {
    setErroLista(null);
    setAceitandoId(friendshipId);
    try {
      await acceptFriendship(friendshipId);
      await carregar();
    } catch (erro) {
      setErroLista(erro instanceof Error ? erro.message : String(erro));
    } finally {
      setAceitandoId(null);
    }
  }

  // Dentro das abas a sessão sempre existe (Stack.Protected em `_layout.tsx`) — este guard é só
  // para o tipo `Session | null | undefined` de `useAuthSession`, cobrindo o instante inicial em
  // que a sessão ainda está carregando.
  if (!userId) {
    return (
      <View
        style={{
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: theme.colors.background,
        }}
      >
        <ActivityIndicator color={theme.colors.ink} />
      </View>
    );
  }

  const podeAdicionar = novoId.trim().length > 0 && !enviando;

  return (
    <ScrollView
      contentContainerStyle={{
        flexGrow: 1,
        backgroundColor: theme.colors.background,
        paddingHorizontal: theme.spacing.xl,
        paddingTop: theme.spacing['3xl'],
        paddingBottom: theme.spacing['2xl'],
        gap: theme.spacing.xl,
      }}
      style={{ backgroundColor: theme.colors.background }}
      refreshControl={
        <RefreshControl
          refreshing={atualizando}
          onRefresh={handleAtualizar}
          tintColor={theme.colors.ink}
        />
      }
    >
      <View style={{ gap: theme.spacing.xxs }}>
        <Text style={[textStyle(theme, 'display'), { color: theme.colors.ink }]}>Amigos</Text>
        <Text style={[textStyle(theme, 'body'), { color: theme.colors.inkMuted }]}>
          Adicione colando o ID de alguém — o seu está no Perfil.
        </Text>
      </View>

      <View style={{ gap: theme.spacing.sm }}>
        <SectionTitle theme={theme}>Adicionar por ID</SectionTitle>
        <TextInput
          value={novoId}
          onChangeText={(texto) => {
            setNovoId(texto);
            if (erroFormulario) setErroFormulario(null);
          }}
          placeholder="Cole o ID de usuário aqui"
          placeholderTextColor={theme.colors.inkMuted}
          autoCapitalize="none"
          autoCorrect={false}
          accessibilityLabel="ID de usuário para adicionar como amigo"
          style={inputStyle(theme)}
        />
        {erroFormulario ? (
          <Text
            accessibilityLiveRegion="polite"
            style={[textStyle(theme, 'bodySmall'), { color: theme.colors.danger }]}
          >
            {erroFormulario}
          </Text>
        ) : null}
        <PressableOpacity
          onPress={handleAdicionar}
          disabled={!podeAdicionar}
          accessibilityRole="button"
          accessibilityLabel="Adicionar amigo"
          style={{
            minHeight: theme.spacing['5xl'],
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: theme.radii.md,
            backgroundColor: theme.colors.accent,
            opacity: podeAdicionar ? 1 : 0.6,
          }}
        >
          <Text style={[textStyle(theme, 'button'), { color: theme.colors.onAccent }]}>
            {enviando ? 'Enviando…' : 'Adicionar'}
          </Text>
        </PressableOpacity>
      </View>

      {erroLista ? (
        <Text
          accessibilityLiveRegion="polite"
          style={[textStyle(theme, 'bodySmall'), { color: theme.colors.danger }]}
        >
          {erroLista}
        </Text>
      ) : null}

      {carregando ? (
        <ActivityIndicator color={theme.colors.ink} />
      ) : (
        <>
          <View style={{ gap: theme.spacing.sm }}>
            <SectionTitle theme={theme}>Pedidos recebidos</SectionTitle>
            {recebidos.length === 0 ? (
              <Text style={[textStyle(theme, 'bodySmall'), { color: theme.colors.inkMuted }]}>
                Nenhum pedido pendente.
              </Text>
            ) : (
              <View style={{ gap: theme.spacing.sm }}>
                {recebidos.map((participante) => (
                  <FriendRow
                    key={participante.friendshipId}
                    theme={theme}
                    participant={participante}
                    action={
                      <PressableOpacity
                        onPress={() => handleAceitar(participante.friendshipId)}
                        disabled={aceitandoId === participante.friendshipId}
                        accessibilityRole="button"
                        accessibilityLabel={`Aceitar pedido de ${
                          participante.displayName ?? participante.userId
                        }`}
                        style={{
                          borderRadius: theme.radii.md,
                          paddingVertical: theme.spacing.sm,
                          paddingHorizontal: theme.spacing.md,
                          backgroundColor: theme.colors.accent,
                          opacity: aceitandoId === participante.friendshipId ? 0.6 : 1,
                        }}
                      >
                        <Text
                          style={[textStyle(theme, 'bodySmall'), { color: theme.colors.onAccent }]}
                        >
                          {aceitandoId === participante.friendshipId ? 'Aceitando…' : 'Aceitar'}
                        </Text>
                      </PressableOpacity>
                    }
                  />
                ))}
              </View>
            )}
          </View>

          <View style={{ gap: theme.spacing.sm }}>
            <SectionTitle theme={theme}>Meus amigos</SectionTitle>
            {aceitas.length === 0 ? (
              <Text style={[textStyle(theme, 'bodySmall'), { color: theme.colors.inkMuted }]}>
                Você ainda não tem amigos. Peça usando o ID de alguém.
              </Text>
            ) : (
              <View style={{ gap: theme.spacing.sm }}>
                {aceitas.map((participante) => (
                  <FriendRow
                    key={participante.friendshipId}
                    theme={theme}
                    participant={participante}
                  />
                ))}
              </View>
            )}
          </View>

          {enviados.length > 0 ? (
            <View style={{ gap: theme.spacing.sm }}>
              <SectionTitle theme={theme}>Pedidos enviados</SectionTitle>
              <View style={{ gap: theme.spacing.sm }}>
                {enviados.map((participante) => (
                  <FriendRow
                    key={participante.friendshipId}
                    theme={theme}
                    participant={participante}
                  />
                ))}
              </View>
            </View>
          ) : null}
        </>
      )}
    </ScrollView>
  );
}
