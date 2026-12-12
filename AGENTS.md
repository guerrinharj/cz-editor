# Convenções do CZ-101 Editor

- Mantenha o projeto executável no cliente. Use TypeScript estrito em src e componentes React pequenos. Rode Prettier e ESLint após editar.
- O modelo em src/lib/cz101/model.ts é a fonte de verdade. Cada envelope contém oito rates, oito níveis, sustain s (−1 para nenhum) e end e. Índices internos começam em zero. A camada analog.ts deve continuar pura e derivada. Trocar de modo nunca converte dados.
- Preserve o formato de 128 bytes e as tabelas em codec.ts. Ao editar campos de arquivos importados, retenha os bytes desconhecidos e quantizações intactas. Teste todos os presets contra tests/v6.json. Não regenere essas fixtures a partir do próprio codec novo.
- O único destino de envio permitido pela interface é o buffer temporário 0x60. Não implemente gravação permanente automática. Exija evidência do protocolo antes de implementar leitura direta. Não invente parâmetros físicos nem unidades.
- src/lib/midi separa descoberta de portas, transporte e agendamento. Todo tráfego de saída precisa respeitar o mesmo relógio DIN. Preserve a coalescência, o último envio, o controle das notas por origem e Panic antes de trocar de rota. Não inclua portas falsas na aplicação.
- src/store.ts coordena Zustand, histórico e serviços. Use edit e change para alterações, begin e finish para agrupar gestos. A biblioteca e o backup usam src/lib/storage.ts. Não compartilhe referências mutáveis entre presets.
- src/components contém os controles e painéis. O contêiner usa instrument.module.css e os seletores compartilhados ficam em panel.css. Confira a correspondência dos nomes no build. Mantenha o teclado montado entre abas.
- Execute npm run lint, npm test, npm run e2e, npm run build e node tests/smoke.mjs. Revise as capturas desktop e móvel. Quando apenas npm run test:local estiver disponível, registre separadamente os testes que faltam. Não declare validação física com base em mocks.
