// T028 — hook que expõe a sessão de autenticação atual, usado pelo gate de rotas em
// `_layout.tsx` (`Stack.Protected`). Carrega a sessão inicial uma vez e depois reage a
// mudanças (login/logout) via `onAuthStateChange` — mesmo padrão de "carregar uma vez + assinar
// mudanças" já usado em `use-live-session.ts` (métricas) e `theme-provider.tsx` (tema).
import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';

import { getSession, onAuthStateChange } from '@/lib/supabase/auth';

export interface UseAuthSessionResult {
  /** `undefined` enquanto a sessão inicial ainda está carregando; `null` = não autenticado. */
  readonly session: Session | null | undefined;
}

export function useAuthSession(): UseAuthSessionResult {
  const [session, setSession] = useState<Session | null | undefined>(undefined);

  useEffect(() => {
    let cancelado = false;

    getSession()
      .then((sessaoInicial) => {
        if (!cancelado) setSession(sessaoInicial);
      })
      .catch(() => {
        // Fail closed: se não dá pra confirmar a sessão, trata como não autenticado em vez de
        // travar em "carregando" pra sempre.
        if (!cancelado) setSession(null);
      });

    const subscription = onAuthStateChange((novaSessao) => {
      if (!cancelado) setSession(novaSessao);
    });

    return () => {
      cancelado = true;
      subscription.unsubscribe();
    };
  }, []);

  return { session };
}
