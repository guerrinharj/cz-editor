# Convenções do CZ-101 Editor

- Mantenha o projeto executável no cliente. Use TypeScript estrito em apps e packages e componentes React pequenos. Rode Prettier e ESLint após editar.
- O modelo em packages/cz-core/model.ts é a fonte de verdade. Cada envelope contém oito rates, oito níveis, sustain s (−1 para nenhum) e end e. Índices internos começam em zero. A camada analog.ts deve continuar pura e derivada. Trocar de modo nunca converte dados.
- Preserve o formato de 128 bytes e as tabelas em codec.ts. Ao editar campos de arquivos importados, retenha os bytes desconhecidos e quantizações intactas. Teste todos os presets contra tests/v6.json. Não regenere essas fixtures a partir do próprio codec novo.
- O único destino de envio permitido pela interface é o buffer temporário 0x60. Não implemente gravação permanente automática. Exija evidência do protocolo antes de implementar leitura direta. Não invente parâmetros físicos nem unidades.
- apps/web/src/lib/midi separa descoberta de portas, transporte e agendamento. Todo tráfego de saída precisa respeitar o mesmo relógio DIN. Preserve a coalescência, o último envio, o controle das notas por origem e Panic antes de trocar de rota. Não inclua portas falsas na aplicação.
- apps/web/src/store.ts coordena Zustand, histórico e serviços. Use edit e change para alterações, begin e finish para agrupar gestos. A biblioteca e o backup usam apps/web/src/lib/storage.ts. Não compartilhe referências mutáveis entre presets.
- packages/ui contém os controles, painéis de síntese e renderizador 3D. apps/web/src/components conecta a interface aos serviços web. O contêiner usa instrument.module.css e os seletores compartilhados ficam em panel.css. Confira a correspondência dos nomes no build. Mantenha o teclado montado entre abas.
- Execute npm run lint, npm test, npm run e2e, npm run build e node tests/smoke.mjs. Revise as capturas desktop e móvel. Quando apenas npm run test:local estiver disponível, registre separadamente os testes que faltam. Não declare validação física com base em mocks.
- O seletor de áudio passa por source em apps/web/src/store.ts. Em Virtual mantenha a porta física de saída desvinculada. Nunca encaminhe a entrada de volta ao hardware. Preserve o descarte assíncrono e a limpeza de notas ao trocar de fonte.
- packages/synthesis contém o DSP independente e as notas por origem. apps/web/src/lib/audio contém os processadores e adaptadores. Não aloque objetos dentro do laço por amostra. Atualize patches via MessagePort sem reconstruir o contexto. Não inclua parâmetros de performance no SysEx.
- Leia AUDIO.md antes de alterar as curvas. Depois do build, rode node tests/smoke.mjs e npm run audio. Compare WAVs e espectros. Separe resultados offline, testes de navegador e medições no hardware.

## Workspaces

- Use npm na raiz. Rode npm run test:shared para validar a camada compartilhada sem o aplicativo. Preserve o build web independente em dist e o serviço offline.
- Não importe apps em packages. Mantenha APIs de plataforma nos adaptadores e o contrato versionado em packages/platform. Somente componentes visuais precisam do DOM.
- Veja docs/ARCHITECTURE.md. O agendamento em tempo real de um plugin deve ocorrer no processador nativo. Preserve tests/v6.json e packages/presets/factory-patches.json.
