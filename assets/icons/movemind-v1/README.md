# MoveMind Icon System V1 — proposta vetorial

102 símbolos em duas variantes (204 SVGs individuais), em 12 famílias. Catálogo offline: abra `catalog.html` no navegador. Fundo transparente; viewBox 24×24. Os nomes são estáveis; o mesmo nome identifica a mesma semântica nos dois temas.

## Escopo

Recriação manual da direção conceitual aprovada, não recortes da imagem. Inclui símbolos adicionais de utilidade e cards; não significa que essas funções já estejam implementadas. As variantes esportivas usam traço mais robusto, junções angulares e preenchimento seletivo. Os mapas musculares são ilustrações esquemáticas, não anatômicas. As cores são provisórias de prévia; o app deve aplicar os tokens oficiais, sem fixar a cor dos controles.

## Integração (Codex CLI, Plan Mode)

1. Ler AGENTS.md, constituição, specs e referências visuais da versão local; confirmar Expo/lockfile e documentação correspondente. A revisão remota consultada já tem react-native-svg 15.15.4.
2. Inventariar ícones reais, suas semânticas, estados e usos. Mapear identificadores existentes aos nomes de registry.json; registrar faltantes e conflitos. Não trocar automaticamente os ícones.
3. Usar registry.json como fonte de dados para componentes TSX tipados em react-native-svg, com viewBox 0 0 24 24, size, color, accentColor e tema. Preservar path, espessura, junções e preenchimentos seletivos; aplicar contraste, inclusive em preenchimento. Não importar SVG cru como componente sem confirmar Metro; não adicionar dependência sem necessidade.
4. Criar mapeamento para Minimalista (minimalista) e Esportivo (esportivo), usando tokens oficiais e hook real do projeto. Preservar acessibilidade, áreas de toque, estados e gestos de segurança.
5. Validar a legibilidade em 16/20/24/32/48/64 dp, ambos os temas, Android/iOS, testes e comparação visual. Não substituir o design aprovado sem revisão humana. Não alterar telas nesta PR.

## Validação e limites

Catálogo HTML usa SVGs reais. A geração faz checagem de unicidade e estrutura; ainda não houve renderização nativa, avaliação visual humana ou auditoria integral das telas locais. PNGs de alta resolução e adaptador TSX ficam para etapa local, após confirmar os tokens e o pipeline dos cards. Não há serviço externo nem dependência de execução para SVG/HTML.
