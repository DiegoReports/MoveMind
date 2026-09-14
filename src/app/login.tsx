// T028 — autenticação mínima: só e-mail + senha, entrar ou criar conta. O resto do Onboarding
// (wizard de perfil, avatar, nome de torcida, etc.) é spec própria — aqui é só o necessário
// para ter uma sessão autenticada e testar P2+ (presença/incentivos, que exigem 2 contas reais).
// Ao logar/cadastrar com sucesso, `onAuthStateChange` (ouvido em `use-auth-session.ts`) já
// atualiza a sessão sozinho e o `Stack.Protected` do `_layout.tsx` troca de tela — sem
// navegação manual daqui.
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, TextInput, View } from 'react-native';

import { PressableOpacity } from '@/components/pressable-opacity';
import { signInWithEmail, signUpWithEmail } from '@/lib/supabase/auth';
import { borderWidth, textStyle, useTheme } from '@/theme';
import type { Theme } from '@/theme';

type Mode = 'entrar' | 'cadastrar';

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

export default function LoginScreen() {
  const { theme } = useTheme();
  const [mode, setMode] = useState<Mode>('entrar');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const isEntrar = mode === 'entrar';
  const podeEnviar = email.trim().length > 0 && password.length > 0 && !submitting;

  async function handleSubmit() {
    setError(null);
    setSubmitting(true);
    try {
      if (isEntrar) {
        await signInWithEmail(email.trim(), password);
      } else {
        await signUpWithEmail(email.trim(), password);
      }
    } catch (erro) {
      setError(erro instanceof Error ? erro.message : String(erro));
    } finally {
      setSubmitting(false);
    }
  }

  function alternarModo() {
    setError(null);
    setMode(isEntrar ? 'cadastrar' : 'entrar');
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={{
          flexGrow: 1,
          justifyContent: 'center',
          paddingHorizontal: theme.spacing.xl,
          gap: theme.spacing.lg,
        }}
        keyboardShouldPersistTaps="handled"
      >
        <View style={{ gap: theme.spacing.xxs }}>
          <Text style={[textStyle(theme, 'display'), { color: theme.colors.ink }]}>MoveMind</Text>
          <Text style={[textStyle(theme, 'body'), { color: theme.colors.inkMuted }]}>
            {isEntrar ? 'Entre com seu e-mail e senha.' : 'Crie sua conta com e-mail e senha.'}
          </Text>
        </View>

        <View style={{ gap: theme.spacing.md }}>
          <TextInput
            value={email}
            onChangeText={setEmail}
            placeholder="E-mail"
            placeholderTextColor={theme.colors.inkMuted}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            accessibilityLabel="E-mail"
            style={inputStyle(theme)}
          />
          <TextInput
            value={password}
            onChangeText={setPassword}
            placeholder="Senha"
            placeholderTextColor={theme.colors.inkMuted}
            secureTextEntry
            autoComplete={isEntrar ? 'current-password' : 'new-password'}
            accessibilityLabel="Senha"
            style={inputStyle(theme)}
          />
        </View>

        {error ? (
          <Text
            accessibilityLiveRegion="polite"
            style={[textStyle(theme, 'bodySmall'), { color: theme.colors.danger }]}
          >
            {error}
          </Text>
        ) : null}

        <PressableOpacity
          onPress={handleSubmit}
          disabled={!podeEnviar}
          accessibilityRole="button"
          accessibilityLabel={isEntrar ? 'Entrar' : 'Criar conta'}
          style={{
            width: '100%',
            minHeight: theme.spacing['5xl'],
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: theme.radii.md,
            backgroundColor: theme.colors.accent,
            opacity: podeEnviar ? 1 : 0.6,
          }}
        >
          <Text style={[textStyle(theme, 'button'), { color: theme.colors.onAccent }]}>
            {submitting ? 'Aguarde…' : isEntrar ? 'Entrar' : 'Criar conta'}
          </Text>
        </PressableOpacity>

        <PressableOpacity
          onPress={alternarModo}
          accessibilityRole="button"
          accessibilityLabel={isEntrar ? 'Ir para criar conta' : 'Ir para entrar'}
          style={{ alignSelf: 'center', paddingVertical: theme.spacing.sm }}
        >
          <Text style={[textStyle(theme, 'bodySmall'), { color: theme.colors.inkMuted }]}>
            {isEntrar ? 'Não tem conta? Criar conta' : 'Já tem conta? Entrar'}
          </Text>
        </PressableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
