// Hook de logout — botão de "Sair da conta" (facilita alternar contas entre aparelhos durante
// os checkpoints humanos P3/P4, spec 001). Não precisa navegar depois de um `signOut()` bem-
// sucedido: `onAuthStateChange` (ouvido em `use-auth-session.ts`) já atualiza a sessão sozinho e
// o `Stack.Protected` de `_layout.tsx` troca pra tela de login — mesmo padrão que já faz o login
// funcionar sem navegação manual (ver `login.tsx`).
import { useCallback, useState } from 'react';
import { Alert } from 'react-native';

import { signOut } from '@/lib/supabase/auth';

export interface UseSignOutResult {
  readonly signingOut: boolean;
  readonly error: string | null;
  /** Mostra um confirm nativo antes de chamar `signOut()` de verdade — protege contra toque
   * acidental (mesmo espírito do "um toque nunca encerra" da sessão ao vivo, embora logout não
   * seja um dos itens C1-C13 da spec). */
  readonly confirmSignOut: () => void;
}

export function useSignOut(): UseSignOutResult {
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSignOut = useCallback(async () => {
    setError(null);
    setSigningOut(true);
    try {
      await signOut();
    } catch (erro) {
      setError(erro instanceof Error ? erro.message : String(erro));
    } finally {
      setSigningOut(false);
    }
  }, []);

  const confirmSignOut = useCallback(() => {
    Alert.alert(
      'Sair da conta',
      'Você vai precisar entrar de novo para continuar usando o MoveMind.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Sair',
          style: 'destructive',
          onPress: () => {
            void handleSignOut();
          },
        },
      ],
    );
  }, [handleSignOut]);

  return { signingOut, error, confirmSignOut };
}
