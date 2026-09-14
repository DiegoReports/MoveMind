// T026 — Início mínima: escolher modalidade e "Iniciar treino" → `sessao/[id]`.
// T032 — seção "Treinando agora": amigos com sessão ativa (presença de T029/T030), tocar leva
// pra `amigo/[id]` (T034 ainda preenche essa tela).
import { useEffect, useMemo, useState } from 'react';
import * as Crypto from 'expo-crypto';
import { router } from 'expo-router';
import { Text, View } from 'react-native';

import { ModalityPicker } from '@/components/modality-picker';
import type { ActivityType, ModalityOption } from '@/components/modality-picker';
import { PressableOpacity } from '@/components/pressable-opacity';
import { useAuthSession } from '@/features/auth/use-auth-session';
import { listAcceptedFriendships } from '@/features/friends/friendship-service';
import type { FriendshipParticipant } from '@/features/friends/friendship-service';
import { useFriendsPresence } from '@/features/presence/use-friends-presence';
import { borderWidth, textStyle, useTheme } from '@/theme';
import type { Theme, ThemeId } from '@/theme';

/** Rótulos em português; valores batendo exatamente com o check constraint de
 * `sessions.activity_type` (`supabase/migrations/20260904220523_init_schema.sql`). */
const MODALIDADES: readonly ModalityOption[] = [
  { value: 'corrida', label: 'Corrida' },
  { value: 'bike', label: 'Bike' },
  { value: 'trilha', label: 'Trilha' },
  { value: 'caminhada', label: 'Caminhada' },
  { value: 'musculacao', label: 'Musculação' },
  { value: 'natacao', label: 'Natação' },
] as const;

/** Rótulo em português por `activityType` — a presença (`PresencePayload`) só carrega o valor
 * cru do banco; sem entrada correspondente (modalidade nova, ainda sem rótulo aqui) cai pro
 * próprio valor em vez de esconder a linha. */
const MODALIDADE_LABELS = new Map<string, string>(
  MODALIDADES.map((modalidade) => [modalidade.value, modalidade.label]),
);

type AmigoTreinandoAgora = FriendshipParticipant & {
  readonly activityType: string;
};

function TreinandoAgoraRow({ theme, amigo }: { theme: Theme; amigo: AmigoTreinandoAgora }) {
  return (
    <PressableOpacity
      onPress={() => router.push({ pathname: '/amigo/[id]', params: { id: amigo.userId } })}
      accessibilityRole="button"
      accessibilityLabel={`Ver sessão de ${amigo.displayName ?? amigo.userId}`}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: theme.spacing.sm,
        borderRadius: theme.radii.md,
        borderWidth: borderWidth(theme),
        borderColor: theme.colors.border,
        backgroundColor: theme.colors.surface,
        paddingVertical: theme.spacing.sm,
        paddingHorizontal: theme.spacing.md,
      }}
    >
      <Text
        numberOfLines={1}
        style={[textStyle(theme, 'body'), { color: theme.colors.ink, flexShrink: 1 }]}
      >
        {amigo.displayName ?? amigo.userId}
      </Text>
      <Text style={[textStyle(theme, 'bodySmall'), { color: theme.colors.inkMuted }]}>
        {MODALIDADE_LABELS.get(amigo.activityType) ?? amigo.activityType}
      </Text>
    </PressableOpacity>
  );
}

/** Seção "Treinando agora" (T032): amigos aceitos com presença ativa agora, do hook de T031
 * (nomes) combinado com o hook de presença (T030) — a busca de amigos fica aqui na tela, não no
 * hook de presença, pra manter `useFriendsPresence` de responsabilidade única e fácil de testar
 * isolado (ver `use-friends-presence.test.ts`). */
function TreinandoAgoraSection({ theme, userId }: { theme: Theme; userId: string }) {
  const [amigos, setAmigos] = useState<FriendshipParticipant[]>([]);

  useEffect(() => {
    let cancelado = false;
    listAcceptedFriendships(userId)
      .then((lista) => {
        if (!cancelado) setAmigos(lista);
      })
      .catch(() => {
        // Falha ao carregar amigos não deve travar a Início — a seção só fica vazia; a aba
        // Amigos já é o lugar certo pra diagnosticar erro de amizade.
      });
    return () => {
      cancelado = true;
    };
  }, [userId]);

  const friendIds = useMemo(() => amigos.map((amigo) => amigo.userId), [amigos]);
  const { presences } = useFriendsPresence(friendIds);

  const treinandoAgora = useMemo(
    () =>
      amigos.flatMap((amigo) => {
        const presenca = presences.get(amigo.userId);
        return presenca ? [{ ...amigo, activityType: presenca.activityType }] : [];
      }),
    [amigos, presences],
  );

  return (
    <View style={{ gap: theme.spacing.sm }}>
      <Text style={[textStyle(theme, 'caption'), { color: theme.colors.inkMuted }]}>
        TREINANDO AGORA
      </Text>
      {treinandoAgora.length === 0 ? (
        <Text style={[textStyle(theme, 'bodySmall'), { color: theme.colors.inkMuted }]}>
          Nenhum amigo treinando agora
        </Text>
      ) : (
        <View style={{ gap: theme.spacing.sm }}>
          {treinandoAgora.map((amigo) => (
            <TreinandoAgoraRow key={amigo.friendshipId} theme={theme} amigo={amigo} />
          ))}
        </View>
      )}
    </View>
  );
}

export default function InicioScreen() {
  const { theme, themeId, setThemeId } = useTheme();
  const otherThemeId: ThemeId = themeId === 'minimalista' ? 'esportivo' : 'minimalista';
  const [modalidade, setModalidade] = useState<ActivityType>(MODALIDADES[0].value);
  const { session } = useAuthSession();
  const userId = session?.user.id;

  function iniciarTreino() {
    const id = Crypto.randomUUID();
    router.push({ pathname: '/sessao/[id]', params: { id, atividade: modalidade } });
  }

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: theme.colors.background,
        paddingHorizontal: theme.spacing.xl,
        paddingTop: theme.spacing['3xl'],
        paddingBottom: theme.spacing['2xl'],
        gap: theme.spacing.xl,
      }}
    >
      <View style={{ gap: theme.spacing.xxs }}>
        <Text style={[textStyle(theme, 'display'), { color: theme.colors.ink }]}>Início</Text>
        <Text style={[textStyle(theme, 'body'), { color: theme.colors.inkMuted }]}>
          Escolha a modalidade e comece.
        </Text>
      </View>

      {userId ? <TreinandoAgoraSection theme={theme} userId={userId} /> : null}

      <View style={{ gap: theme.spacing.md }}>
        <Text style={[textStyle(theme, 'caption'), { color: theme.colors.inkMuted }]}>
          MODALIDADE
        </Text>
        <ModalityPicker options={MODALIDADES} value={modalidade} onChange={setModalidade} />
      </View>

      <View style={{ flex: 1 }} />

      <PressableOpacity
        onPress={iniciarTreino}
        accessibilityRole="button"
        accessibilityLabel="Iniciar treino"
        style={{
          width: '100%',
          minHeight: theme.spacing['5xl'],
          alignItems: 'center',
          justifyContent: 'center',
          borderRadius: theme.radii.md,
          paddingHorizontal: theme.spacing.lg,
          backgroundColor: theme.colors.accent,
        }}
      >
        <Text style={[textStyle(theme, 'button'), { color: theme.colors.onAccent }]}>
          Iniciar treino
        </Text>
      </PressableOpacity>

      <PressableOpacity
        onPress={() => setThemeId(otherThemeId)}
        accessibilityRole="button"
        accessibilityLabel={`Trocar para tema ${otherThemeId === 'minimalista' ? 'Minimalista' : 'Esportivo'}`}
        style={{
          alignSelf: 'center',
          borderRadius: theme.radii.md,
          borderWidth: borderWidth(theme),
          borderColor: theme.colors.border,
          paddingVertical: theme.spacing.sm,
          paddingHorizontal: theme.spacing.lg,
        }}
      >
        <Text style={[textStyle(theme, 'bodySmall'), { color: theme.colors.inkMuted }]}>
          Trocar para {theme.id === 'minimalista' ? 'Esportivo' : 'Minimalista'}
        </Text>
      </PressableOpacity>
    </View>
  );
}
