// T031 — única função pura do serviço (o resto é wiring de Supabase, já coberto pelo padrão
// `{ data, error } → if (error) throw` usado no projeto, sem teste dedicado de tela/serviço de
// rede — mesmo critério de `session-service.ts`/`persistSession`). Feedback rápido de "ID colado
// errado" vale um teste, é puro e barato.
import { describe, expect, it, jest } from '@jest/globals';

import { isValidUuid } from '@/features/friends/friendship-service';

// `@/lib/supabase` (`client.ts`) lança se faltarem as env vars — mockado por inteiro, mesmo
// padrão de `session-service.test.ts`, já que este arquivo só testa a função pura `isValidUuid`.
jest.mock('@/lib/supabase', () => ({ supabase: {} }));

describe('isValidUuid', () => {
  it('aceita um UUID v4 válido', () => {
    expect(isValidUuid('9f8e7d6c-5b4a-4c3d-8e2f-1a2b3c4d5e6f')).toBe(true);
  });

  it('aceita com espaços nas pontas (cola comum de app de mensagem)', () => {
    expect(isValidUuid('  9f8e7d6c-5b4a-4c3d-8e2f-1a2b3c4d5e6f  ')).toBe(true);
  });

  it('rejeita string vazia', () => {
    expect(isValidUuid('')).toBe(false);
  });

  it('rejeita texto que não é UUID', () => {
    expect(isValidUuid('meu-id-aqui')).toBe(false);
  });

  it('rejeita UUID com um caractere a menos', () => {
    expect(isValidUuid('9f8e7d6c-5b4a-4c3d-8e2f-1a2b3c4d5e6')).toBe(false);
  });
});
