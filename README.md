# CZ EDITOR

Editor de patches e sintetizador virtual para o **Casio CZ-101**. Toque e edite timbres no navegador ou controle o instrumento físico por Web MIDI e SysEx. Os dois modos compartilham o mesmo patch, os seis envelopes nativos, o histórico de edição e a biblioteca local.

Para tocar em uma DAW no macOS, veja [CZ Editor em VST3, Audio Unit e standalone](docs/VST3_ROADMAP.md). A versão nativa usa a mesma interface React, com síntese e sequenciamento no processador do plugin.

A aplicação web roda no cliente, sem conta, servidor de áudio ou serviços pagos. Use Chrome ou Edge em HTTPS ou em `localhost`.

[Primeiros passos](#primeiros-passos) · [Biblioteca](#biblioteca-de-patches) · [MIDI e Hardware](#midi-e-hardware) · [Síntese](#síntese-e-envelopes) · [Sequenciador](#sequenciador) · [Desenvolvimento](#desenvolvimento) · [Testes](#testes-e-validação)

## Primeiros passos

1. Abra o editor com **Virtual** selecionado. Toque uma tecla do CZ 3D ou pressione **A** para iniciar o áudio. Se você usa apenas uma controladora MIDI, clique em **Virtual** para liberar o áudio do navegador.
2. Escolha um preset no LCD ou use as setas ao lado dele. A biblioteca inicial contém **Init Tone**, **Soft Jazz Lead**, **Glass Pad**, **PD Bass** e **Digital Bell**.
3. Ative **Hold**, toque uma nota e mova **Cutoff** no envelope **Filter**. Observe a forma de onda no visor inferior. Toque a mesma nota novamente para soltá-la.
4. Clique em **Save**, dê um nome ao timbre e escolha **Save as copy** para manter o preset original.

Para executar a partir do código-fonte, consulte [Desenvolvimento](#desenvolvimento).

### Sound Source

| Modo | Onde ouvir | Como o patch é aplicado |
| --- | --- | --- |
| **Virtual** | Saída de áudio do navegador | O AudioWorklet recebe as edições em tempo real. A saída MIDI fica desvinculada, mesmo que uma porta esteja selecionada. |
| **Hardware** | Saída do CZ-101 ou Monitor no navegador | O sintetizador virtual é encerrado. O editor envia notas por MIDI e o patch por SysEx ao buffer temporário do instrumento. |

O editor lembra a última fonte neste navegador. Conectar um cabo não muda o motor. Ao trocar, o editor mantém o patch, interrompe a sequência, libera as notas e centraliza o pitch bend. Durante a primeira inicialização do áudio, apenas as notas ainda pressionadas ou retidas serão tocadas quando o processador estiver pronto.

> **Antes de ler um timbre do CZ**, selecione **Hardware** antes de configurar a saída MIDI. Se a saída já estiver selecionada e **Live Send** estiver ligado, mudar para Hardware envia o patch aberto ao buffer temporário do Casio. Isso pode substituir o som que você pretendia ler.

## Biblioteca de patches

Os patches salvos ficam no IndexedDB deste navegador. A aba **Patch Library** permite pesquisar pelo nome, filtrar por categoria ou favoritos e criar timbres com **New**, **Random** ou **Duplicate**.

| Ação | Resultado |
| --- | --- |
| **Save → Save patch** | Salva o nome, a categoria e as edições na entrada atual. Pode atualizar inclusive um dos cinco presets iniciais. |
| **Save → Save as copy** | Cria uma entrada independente e a seleciona. |
| **Rename** | Altera o nome e a categoria da entrada escolhida sem mudar os parâmetros ou os bytes SysEx. |
| **Clique no nome** | Carrega a versão salva, atualiza o LCD e volta para **Synthesis**. |
| **Undo / Redo** | Percorre o histórico da sessão. Um arraste conta como uma edição. Excluir uma entrada da biblioteca não pode ser desfeito pelo histórico. |
| **Backup** | Baixa a biblioteca salva em JSON, com nomes, categorias, favoritos e dados dos patches. |
| **Import** | Acrescenta cópias de um backup JSON ou importa um ou vários patches SysEx. Seleciona o primeiro e abre a biblioteca se houver vários. |
| **Export .syx** | Baixa o timbre aberto com o nome do patch no arquivo. O nome, a categoria e o favorito não fazem parte dos 128 bytes do CZ. |

Escolha **Category** ao salvar ou renomear. Na **Patch Library**, o seletor ao lado de cada nome salva a categoria imediatamente, sem carregar o timbre. Use **All categories** para filtrar por Lead, Bass, Pad, Keys, Strings, Brass, Bell, Percussion, FX ou Experimental.

Quando o LCD mostra **EDIT**, selecione novamente a memória no menu para recuperar a versão salva. No modo Virtual, selecionar explicitamente um preset reataca as notas ainda retidas pelo editor. Em Hardware, a seleção reenvia o patch se **Live Send** estiver ligado, inclusive quando a mesma memória já estava selecionada.

**Faça um backup antes de limpar os dados do navegador, trocar de perfil ou mudar de domínio.** Cada origem mantém sua própria biblioteca. Se o IndexedDB falhar, o editor avisa que os dados estão disponíveis apenas na sessão. Salvar na biblioteca não grava uma memória permanente do sintetizador.

## MIDI e Hardware

### Ouvir o CZ no navegador

Ligue a saída de áudio do CZ à entrada de linha da interface. Em **Hardware → Settings → CZ audio input**, clique em **Connect audio**, permita o acesso ao microfone e selecione a interface em **Audio device**. O osciloscópio mostra **CZ · IN**. Use fones e ative **Monitor** para ouvir. Em **Mono channel**, selecione a entrada de linha usada pelo CZ. O canal escolhido alimenta os dois lados da saída, o osciloscópio e o Seamless Motion. A lista mostra os canais que o navegador disponibiliza. **Monitor level** começa em 50% e guarda os ajustes. A troca de dispositivo desliga a escuta.

O editor guarda as escolhas de conexão neste navegador. **Virtual** encerra a captura e voltar a **Hardware** reabre a interface selecionada. **Disconnect audio** cancela a reconexão automática. Ao reabrir o editor no mesmo endereço e perfil, as conexões salvas são solicitadas automaticamente. Se o navegador pedir autorização novamente, aceite o pedido. Se aparecer **TAP TO RESUME AUDIO**, clique ou pressione uma tecla para liberar o som. Uma permissão bloqueada precisa ser liberada nas configurações do site. O monitor só volta ligado para a mesma interface e canal. O áudio fica no navegador.

Para acompanhar as teclas, selecione também a entrada MIDI e o canal do instrumento. As teclas na faixa exibida acompanham os acordes e a oitava selecionada.

### Conectar o CZ-101

1. Ligue **MIDI OUT da interface → MIDI IN do CZ** para enviar notas e patches.
2. Ligue **MIDI OUT do CZ → MIDI IN da interface** para ler timbres, acompanhar as teclas físicas e gravar passos. A leitura SysEx exige os dois sentidos.
3. Selecione **Hardware**. Abra **Settings → Connect MIDI**, permita SysEx e escolha explicitamente **Input**, **Output** e **CH**. Para leitura, use **CH 1**. Para tocar e enviar, use o canal do instrumento entre 1 e 16.
4. O editor restaura as portas pelo identificador e lembra o canal. **Disconnect MIDI** desativa a reconexão e limpa as portas selecionadas. Confira o nome da saída no aviso. Em Virtual, **Switch to Hardware** permite mudar de modo. **Dismiss** fecha o aviso. A indicação MIDI OUT confirma a seleção da porta. O monitor RX/TX mostra mensagens recebidas e envios agendados, sem confirmar que o CZ aplicou o patch.
5. Use **Test C** e escute a saída do Casio. Para transmitir o patch aberto depois de selecionar a porta em Hardware, pressione **Send**.

**Memory Protect** é uma chave física no painel traseiro. O aplicativo não lê nem altera sua posição. Para a configuração de leitura descrita abaixo, use **OFF** e retorne a **ON** ao terminar. O único destino de escrita do editor é o buffer temporário `0x60`.

### Ler o timbre escolhido no painel físico

Salve antes as edições locais que deseja conservar. Configure o CZ com **MIDI BASIC**, **CH 01**, **PROG CHANGE ENA**, **SOLO OFF** e **PROTECT OFF**.

- **Auto Read** começa ligado. Em Hardware, com as duas portas selecionadas, escolha um timbre no CZ. O [Program Change do instrumento](https://synth-diy.org/yg-archives2/raw/CZsynth/files/16_CZ-Docs/10_CZ101-MIDI_Implementation.html) dispara a solicitação do som atual. O editor agrupa trocas durante 120 ms, mantém uma solicitação por vez e descarta a resposta anterior quando há uma seleção mais recente.
- **Read current patch** solicita o timbre manualmente e interrompe o sequenciador. Use essa opção quando o botão físico não gerar Program Change. Desligue **Auto Read** em Settings se preferir ler apenas sob comando.
- Uma resposta válida atualiza o editor sem retransmitir o timbre. O nome automático **CZ Program** usa o número MIDI acrescido de um. A leitura manual usa **CZ Current Sound**. Clique em **Save** para nomear e guardar o resultado.
- **Cancel read** ou quatro segundos sem resposta preservam o patch aberto. Confira os cabos, o canal e o monitor RX antes de tentar novamente.

Os oito botões de memória do **modelo 3D** selecionam as oito primeiras entradas da biblioteca local. A leitura automática depende da mensagem recebida do **painel físico**.

### Live Send e vibrato

**Live Send** começa ligado. Durante uma edição contínua, a fila transmite periodicamente a versão mais recente, elimina duplicatas automáticas e mantém somente um patch pendente. Escolha **125, 250, 500 ou 1.000 ms** em Settings. O padrão é 250 ms e a preferência fica no localStorage. O agendamento considera 0,32 ms por byte MIDI DIN e mais 20 ms após o SysEx.

### Seamless Motion

Uma voz sustentada pode ignorar a troca de timbre. Em **Hardware → Settings**, escolha como renovar as notas do editor e do sequenciador. O editor não reenvia notas recebidas pelo MIDI IN.

- **Classic** começa com **Retrigger** desligado. Ao ligá-lo, o editor solta todas as notas antes do SysEx e as reinicia juntas depois do envio.
- **Staggered** envia o patch e reataca uma nota por vez, com 14 ms entre elas. Experimente em acordes.
- **Seamless** usa o áudio recente do CZ para cobrir o reataque e voltar gradualmente à entrada ao vivo. Ligue **Connect audio** e **Monitor** com fones. Desative a monitoração direta da interface para ouvir apenas o áudio processado. Sem Monitor, o reataque fica suspenso. Comece com **Buffer** de 180 ms e **Crossfade** de 40 ms. O buffer limita o trecho reaproveitado e o crossfade controla o tempo de volta ao som ao vivo.

Os dois últimos modos ativam **Retrigger** e adotam um intervalo mínimo de 250 ms entre atualizações. Ligue **Live Send** para acompanhar o Motion Rec. A transição depende do áudio disponível antes do envio, da latência da interface e do ataque do novo som. Teste com notas longas e ajuste o crossfade. O efeito só aparece na saída do navegador.

Para testar **Pitch modulation** em **Modulation**, use Delay 0, Rate 52 e Depth 40. Com Depth em zero, o vibrato fica inaudível. No Hardware, toque uma nova nota após o envio. Na transmissão MIDI, o editor envia os valores calculados de Delay, Rate e Depth com o byte menos significativo primeiro, conforme os dados do RHODES e a [implementação do Edisyn](https://github.com/eclab/edisyn/blob/master/edisyn/synth/casiocz/CasioCZ.java#L1183-L1205). Essa adaptação preserva o formato de arquivos v6.

**VIB PENDING** indica que o patch inteiro está aguardando envio. Para reduzir cortes ao editar o vibrato, o editor espera o fim do gesto, 180 ms desde a última alteração, a parada do sequenciador e a liberação das notas e do pedal CC64 detectados. Também respeita pelo menos 500 ms desde o último envio e desde a última liberação. Alterações posteriores entram no mesmo patch pendente.

Se o aviso persistir, solte as notas retidas por **Hold** e o pedal. Selecione MIDI IN para o editor acompanhar o teclado físico. **Send** manual ignora a espera por silêncio. Caudas de release longas ainda podem sofrer cortes.

## Teclado e controles

O [modelo 3D](apps/web/public/models/casio_cz101_v2.glb) permanece acima das abas. Suas 49 teclas independentes, de `key_midi_036` a `key_midi_084`, giram nos pivôs traseiros. A câmera ortográfica é fixa. Sem WebGL 2 ou em caso de falha no carregamento, o teclado 2D mantém as mesmas notas e o mesmo motor.

| Controle | Uso |
| --- | --- |
| Mouse e toque | Pressione uma tecla, arraste para glissando ou toque acordes com vários dedos. |
| Computador | `A W S E D F T G Y H U J K` toca uma oitava cromática. A começa na nota MIDI 48. Campos de texto e seletores não disparam notas. |
| **− / +** | No computador, **Z** diminui uma oitava e **X** aumenta uma oitava. A faixa inicial do modelo é MIDI 36–84. |
| **Hold** e pedal | Hold mantém notas até o segundo toque ou a desativação. No Virtual, CC64 adia a liberação das notas. |
| Roda de pitch | Arraste verticalmente. Ao soltar, a roda volta ao centro. O alcance virtual é de dois semitons em cada direção. |
| Fader do modelo | Ajusta proporcionalmente os níveis DCA das duas linhas e altera o patch. Undo reverte o gesto. O volume analógico do CZ continua sob controle físico. |
| **Panic** | Interrompe a sequência e libera as notas. Em Hardware envia Note Off das notas registradas, CC123 e bend centralizado. |

A entrada MIDI anima as teclas sem eco para a saída. Em Virtual, a controladora também toca o motor local. Ao mudar de janela ou aba do navegador, o editor solta as teclas do computador e os toques de tela. A monitoração, as notas MIDI e a sequência continuam. O navegador pode limitar o ritmo em segundo plano. Se o cabo for desconectado antes do Note Off, a mensagem pode não chegar ao instrumento.

## Síntese e envelopes

O motor virtual usa **Phase Distortion** em TypeScript, com Web Audio e AudioWorklet. O processamento é mono e independente da renderização 3D. O modelo usa **oito vozes** em linha simples e **quatro** em linha dupla. Quando faltam vozes, prioriza reutilizar notas soltas antes de tomar a nota pressionada mais antiga.

### Synthesis e Modulation

- **Line Select** oferece 1, 2, 1 + 1′ e 1 + 2′. A segunda voz pode duplicar a primeira linha ou usar a segunda, com detune. A linha fora da seleção continua editável. **Copy line** copia a configuração entre linhas.
- Cada linha oferece Sawtooth, Square, Pulse, Double sine, Saw pulse e três formas ressonantes. **CZ A → B** mostra a sequência de ciclos alternados. Com B desligada, A se repete. **Σ A + B** compara as ondas em fase pela soma ponto a ponto, com escala reduzida à metade quando B está ativa. O [manual do CZ-101](https://notebook.zoeblade.com/Downloads/Documentation/Casio/CZ-101_owners_manual.pdf) ilustra a sequência e as restrições para pares ressonantes.
- **Modulation** reúne oitava, direção e ajuste fino de detune, Ring, Noise e vibrato com onda, Delay, Rate e Depth. Ring e Noise compartilham o seletor e atuam na segunda voz em linha dupla.
- Em **Virtual**, use **DAC Lo-Fi** no rodapé para dar granulação ao som e suavizar os agudos. O efeito começa desligado e não altera o patch nem o SysEx.
- Em **Settings**, o portamento virtual ajusta o tempo por oitava. Zero desliga o efeito. Esse ajuste de execução fica fora do SysEx.

### Analog e Native

Cada linha tem três envelopes independentes de oito estágios. **Analog** é a visualização inicial. **Native** expõe Rate e Level de 0 a 99 em cada estágio, Sustain opcional e End com nível final zero.

| Envelope | Controles em Analog | O que muda |
| --- | --- | --- |
| Pitch · DCO | ADSR e Amount | Amount define o pico e limita Sustain em unidades nativas. |
| Filter · DCW | ADSR, Cutoff e Envelope Amount | Cutoff ajusta a base da distorção de fase. Com base positiva, os estágios representam base, pico, sustentação, retorno à base e final zero. |
| Amp · DCA | ADSR e Level | Level define o pico de amplitude. |

Analog sempre mostra ADSR. Nos envelopes complexos, o gráfico resume o contorno. Abrir o patch ou trocar de modo preserva todos os estágios. Attack altera a primeira taxa, Release altera a última e Decay atua na chegada ao sustain ou na etapa anterior ao final. Level e Env amt redimensionam o contorno. Ajustar Sustain pode criar sustentação e editar envelopes curtos pode acrescentar etapas. Use Native para editar cada ponto e Undo para desfazer. Os tempos de Analog seguem a escala relativa `99 − Rate`. Cutoff não é uma frequência em Hz.

Em **Envelopes**, arraste pontos na vertical para ajustar nível e na horizontal para tempo relativo ou Rate. **Copy** copia o envelope entre linhas. Nos knobs, use arraste vertical, roda do mouse, setas, Shift para ajuste fino, duplo clique para restaurar o padrão ou edição numérica.

Em uma nota virtual sustentada, o estágio em curso acompanha as mudanças de nível e velocidade. Etapas já concluídas, como Attack, voltam a atuar na próxima nota. O vibrato usa mensagens compactas próprias e suavização da taxa e da afinação, preservando a fase do oscilador. Consulte [AUDIO.md](AUDIO.md) para as curvas, a implementação do DSP e os limites da emulação.

### Visor de onda

Durante a execução virtual, **Virtual · Out** mostra a saída mono do motor, inclusive acordes, com escala visual automática. Em repouso e em Hardware sem captura, **Preview** desenha uma nota estimada com envelopes, detune, vibrato e modulação. MIDI não transporta o áudio do CZ.

Arraste diretamente no visor para editar o controle selecionado.

| Seleção | Horizontal | Vertical |
| --- | --- | --- |
| Vibrato | Rate | Depth |
| DCW 1 ou DCW 2 | Cutoff | Amount |
| Mod | Off, Ring ou Noise, por região | Sem efeito |

O controle XY de DCW usa a mesma representação dos knobs, inclusive nos envelopes complexos.

## Sequenciador

**Motion Rec** inicia o loop e abre a síntese. Mova os knobs, volte ao sequenciador e pressione **Stop**. **Play** repete os movimentos no andamento escolhido. Para ouvir sem sair do loop, desative **Motion Rec**. Cada botão com × remove a automação de um controle. **Clear motion** mantém as notas. Uma nova gravação substitui apenas os controles que você mover.

A automação dura até recarregar a página e fica separada do patch, do histórico e dos arquivos SysEx. Em Hardware, a reprodução depende de **Live Send** e do intervalo MIDI. A automação de vibrato só é audível em Virtual.

1. Em **Sequencer**, ajuste **Length** de 1 a 32 passos, **BPM** de 30 a 240 e **Rate** para escolher a subdivisão, inclusive tercinas.
2. Selecione um passo e edite **Note**, **Velocity** e **Gate**, ou ative **Step Rec** e toque notas ou acordes no teclado 3D, no computador ou no CZ conectado à entrada MIDI. Solte todas as teclas para avançar.
3. Use **Rest** para inserir silêncio e **Tie** para prolongar o passo anterior. Ambos avançam o cursor durante a gravação.
4. Pressione **Play**. Em Hardware, selecione uma saída MIDI. **Key transpose** usa C4, nota MIDI 60, como referência durante a reprodução.

**Stop**, **Panic**, saída da página e troca de rota interrompem a sequência. O relógio é interno, e o tráfego SysEx pode atrasar eventos MIDI. **Clear** limpa os 32 passos após confirmação. O padrão dura até recarregar a página e fica fora dos arquivos SysEx e do backup da biblioteca.

## Protocolo e compatibilidade

O codec mantém as tabelas e conversões do arquivo de referência `cz101-editor-v6-plugin-style.html`. O patch lógico tem 14 bytes globais e duas linhas de 57 bytes. Em cada linha, seis bytes de configuração precedem DCA, DCW e DCO de 17 bytes cada. O arquivo `tests/v6.json` contém os cinco frames gerados diretamente pelas funções makePatch, encode e frame do HTML, na ordem dos presets.

O envio de um timbre é sempre `F0 44 00 00 7n 20 60 [256 nibbles] F7`, com n de 0 a F, nibble baixo primeiro. O destino 0x60 é temporário. Não há escrita automática em memórias permanentes. O importador reconhece frames concatenados com comando 0x20 e endereço ou resposta 0x30 sem endereço. Arquivos .bin precisam conter esses frames. O cabeçalho é reconstruído para o canal selecionado e destino temporário. Os 128 bytes de origem acompanham o patch importado para preservar campos intactos. Nome, categoria e favorito pertencem ao backup JSON.

A [documentação técnica do Cosmo](https://cosmo-docs.purraudio.dev/presets/sysex.html) corrobora o tamanho e o empacotamento. A [discussão técnica do MIDIApps](https://github.com/krevis/MIDIApps/issues/56) registra a diferença entre resposta e carga. A [compilação do SysExDB](https://www.sysexdb.com/casio/cz-101) descreve lacunas na documentação de solicitação. A leitura experimental segue o [procedimento de solicitação do som atual](https://www.kasploosh.com/cz/13549-how_to_transfer_sysex/amidi-cz101-receive/). As tabelas foram comparadas com o HTML e ainda precisam de verificação independente no aparelho.

O pedido do som atual é `F0 44 00 00 70 10 60 70 31 F7`. O editor espera uma resposta de 263 bytes com comando `0x30` no canal 1. A leitura cancela a transmissão pendente para evitar que o som local substitua o timbre solicitado.

## Desenvolvimento

Use Node.js 22.13+ da linha 22 ou Node 24 e npm. Na raiz do projeto, execute

```sh
npm ci
npm run dev
```

Abra o endereço local exibido pelo Vite. Para conferir a versão de produção, execute

```sh
npm run build
npx vite preview
```

O build verifica os tipos, empacota a interface e o AudioWorklet e gera o service worker em `dist/`. Após a primeira instalação completa em HTTPS ou localhost, o editor e a biblioteca podem ser reabertos offline na mesma origem. O servidor de desenvolvimento não registra o service worker.

Para publicar na Vercel, importe a raiz do projeto. O [vercel.json](vercel.json) configura Vite, `npm run build`, saída `dist` e revalidação de `sw.js`. Use a URL HTTPS da implantação. O editor também pode ser servido por uma hospedagem estática na raiz do domínio.

### Arquitetura

| Local | Responsabilidade |
| --- | --- |
| [packages/ui](packages/ui) | Controles, painéis de síntese, envelopes e renderizador 3D |
| [packages/synthesis](packages/synthesis) | DSP independente e controle de notas |
| [packages/sysex](packages/sysex) e [packages/presets](packages/presets) | Codec, banco de fábrica e backups |
| [apps/web/src/store.ts](apps/web/src/store.ts) | Estado Zustand, histórico, troca de motor, leitura do CZ e coordenação dos serviços |
| [packages/cz-core](packages/cz-core) | Patch nativo, conversões Analog e prévias das ondas |
| [apps/web/src/lib/audio](apps/web/src/lib/audio) | Adaptadores Virtual e Hardware, captura e AudioWorklet |
| [apps/web/src/lib/midi](apps/web/src/lib/midi) | Web MIDI, transporte, fila de envio e sequenciador |
| [apps/web/src/lib/storage.ts](apps/web/src/lib/storage.ts) | localStorage e migração do IndexedDB |
| [apps/web/src/components](apps/web/src/components) | Painéis React, controles, gráficos SVG e teclado 3D com Three.js, React Three Fiber e Drei |
| [packages/design-system/styles/hardware.css](packages/design-system/styles/hardware.css) e [packages/design-system/panel.css](packages/design-system/panel.css) | Cores, materiais, controles físicos e composição responsiva |
| [tests](tests) e [tools/audio.mjs](tools/audio.mjs) | Testes de regressão, simulação MIDI e análise de áudio offline |

O projeto usa TypeScript estrito, CSS Modules, ESLint e Prettier. Veja [AGENTS.md](AGENTS.md) para as convenções de manutenção e [AUDIO.md](AUDIO.md) para a pesquisa sobre Cosmo PD-101, CrispyZebra e MAME uPD933, as licenças e a decisão de implementar o DSP próprio.

### Painel e tipografia

A referência mensurável é a textura de 2704 × 832 pixels do GLB fornecido. As áreas de tinta têm grafite `#4d4f50`, faixa preta `#1b1d1f`, azul `#99b3d2`, amarelo `#c9c167` e LCD `#819171`. O botão de memória mede 19 × 10 × 3 mm no modelo. A interface HTML adapta sua largura à inscrição e reduz a profundidade aparente a 3 px, com deslocamento de 2 px ao pressionar. A luz vem do alto à esquerda. Os logotipos e materiais do GLB permanecem no arquivo original.

O título **CZ EDITOR** usa [Michroma](packages/design-system/fonts/michroma/Michroma-Regular.ttf) hospedada localmente sob a [SIL Open Font License 1.1](apps/web/public/fonts/michroma/OFL.txt). O texto em SVG ajusta peso, proporções e espaçamento para aproximar o desenho da Eurostile Bold Extended #2. As demais inscrições usam Helvetica Neue local ou substituta. O LCD usa uma matriz vetorial 5 × 7 de até 20 caracteres por linha. O seletor preserva os nomes completos.

As referências de [Syntaur](https://syntaur.com/gallery.php?keyboard=54) e [Audiofanzine](https://en.audiofanzine.com/digital-synth/casio/CZ-101/) orientaram as inscrições. A correspondência com o instrumento físico é aproximada. Os knobs compactos têm onze marcas e se ajustam à altura da janela. Até 880 px de largura, **Edit line 1** e **Edit line 2** alternam o painel visível sem mudar **Line Select**. Em telas compactas, a aba **Modulation** reúne os controles globais que não cabem na faixa inferior.

## Testes e validação

```sh
npm run typecheck
npm run test:shared
npm run lint
npm test
npm run test:local
npm run build
node tests/smoke.mjs
```

- **Vitest e React Testing Library** cobrem o codec, os cinco patches de referência, os envelopes, o DSP, a troca de motor, o teclado, a biblioteca com IndexedDB simulado, a leitura automática, o envio ao hardware e a proteção do vibrato.
- **test:local** executa um subconjunto compartilhado com o executor de testes do Node, esbuild e jsdom. Os resultados se sobrepõem aos do Vitest.
- **Smoke** carrega o pacote de produção e verifica o DOM, os estilos, o GLB, o cache e a passagem de notas do teclado do computador até o processador compilado em um ambiente Web Audio simulado a 44,1 kHz.

### Navegador e telas

```sh
npx playwright install chromium
npm run e2e
```

O Playwright inicia o Vite em `127.0.0.1:5173`. Os cenários incluem a troca de presets, importação e exportação SysEx, IndexedDB, Live Send com MIDI simulado e áudio virtual. As capturas em `test-results/` cobrem Analog e Native em 1920 × 1080, 1440 × 900, 1280 × 800 e 390 × 844. Confira a visibilidade das teclas e dos knobs, o alinhamento das inscrições e a leitura do LCD.

### Comparar timbres offline

Após o build, rode o primeiro comando para analisar os cinco patches originais. O segundo exemplo compara dois arquivos próprios na nota MIDI 69.

```sh
npm run audio
NOTE=69 npm run audio -- primeiro.syx segundo.syx
```

A ferramenta executa o processador compilado em blocos de 128 amostras a 48 kHz. Em `test-results/audio/`, abra `compare.svg` para comparar as ondas e os espectros. Cada patch gera um WAV mono de 16 bits e um CSV com frequência e amplitude em dBFS. A nota padrão é MIDI 60, com seis segundos de sustentação e um segundo de release. Copie os resultados que quiser guardar antes de repetir os testes.

### O que ainda precisa de validação física

A renderização offline verifica o sinal gerado pelo software. A fidelidade sonora exige comparar gravações do CZ-101 e do motor virtual com o mesmo patch, nota, duração e afinação. O motor usa Lá 440 Hz e não modela o DAC nem o circuito analógico. Curvas, Key Follow, ganho, modulações e prioridade de vozes ainda precisam de calibração.

No aparelho, confira a leitura por Program Change, a troca de patches com notas sustentadas, o comportamento de Retrigger e as caudas de release durante edições de vibrato. A resposta depende do CZ e da interface MIDI. Os testes com portas simuladas não confirmam a recepção física.

## Monorepo

Consulte [a arquitetura dos workspaces](docs/ARCHITECTURE.md), [os adaptadores](docs/PLATFORM_ADAPTERS.md), [o formato de patches](docs/PATCH_FORMAT.md) e [o relógio musical](docs/TEMPO_SYNC.md). Os roteiros de [JUCE](docs/VST3_ROADMAP.md) e [hardware](docs/HARDWARE_ROADMAP.md) descrevem as próximas aplicações.
