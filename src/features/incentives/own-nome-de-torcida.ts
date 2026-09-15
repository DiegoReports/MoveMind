// T039 — resolve o nome de torcida do PRÓPRIO usuário para o #Bora! (plan §3.2, constitution
// §8.6): "Bora [nome de torcida]!" é sempre falado localmente a partir do perfil de quem
// RECEBE — o nome nunca trafega nem é armazenado fora do próprio dispositivo. Mesmo padrão
// `{data,error}` de `session-service.ts`, mas nunca lança: uma falha aqui não pode travar o
// #Bora!, só degradar pro fallback genérico.
import { supabase } from '@/lib/supabase';

const FALLBACK_NOME = 'Atleta';

interface OwnProfileNameRow {
  nome_de_torcida: string | null;
  display_name: string;
}

function primeiroNome(displayName: string): string {
  return displayName.trim().split(/\s+/)[0] || FALLBACK_NOME;
}

/** `profiles.nome_de_torcida` do usuário autenticado; sem customização, cai pro primeiro nome
 * de `display_name`; sem usuário/perfil/erro de rede, cai pro fallback genérico. */
export async function resolveOwnNomeDeTorcida(): Promise<string> {
  try {
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData.user) return FALLBACK_NOME;

    const { data, error } = await supabase
      .from('profiles')
      .select('nome_de_torcida, display_name')
      .eq('id', userData.user.id)
      .maybeSingle<OwnProfileNameRow>();
    if (error || !data) return FALLBACK_NOME;

    return data.nome_de_torcida?.trim() || primeiroNome(data.display_name);
  } catch {
    return FALLBACK_NOME;
  }
}
