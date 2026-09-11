import 'react-native-url-polyfill/auto';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error(
    'Faltam EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_ANON_KEY no .env (ver T009/T010).',
  );
}

// `window` não existe durante a análise de rotas do Expo Router em Node.js (SSR/typed routes,
// plataforma "web" rodando em ambiente Node — todo arquivo em `src/app/` é importado nesse
// processo, inclusive transitivamente quem usa este client). Sem esta guarda, o construtor do
// GoTrueClient tenta ler o AsyncStorage e derruba o processo inteiro do Metro com
// "window is not defined". Em runtime real (Android/iOS/web no navegador) `window` sempre
// existe, então isto não muda nada do comportamento em produção.
const isServerSideRender = typeof window === 'undefined';

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: isServerSideRender ? undefined : AsyncStorage,
    autoRefreshToken: !isServerSideRender,
    persistSession: !isServerSideRender,
    detectSessionInUrl: false,
  },
});
