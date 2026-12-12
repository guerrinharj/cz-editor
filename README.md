# CZ-101 Editor

Editor local de timbres do Casio CZ-101 para Chrome e Edge. O modo Virtual produz áudio localmente. O modo Hardware controla o instrumento físico. Ambos usam os mesmos seis envelopes, presets, arquivos SysEx e histórico.

React, TypeScript estrito, Zustand, Vite, CSS Modules, SVG, Web Audio com AudioWorklet, Web MIDI e IndexedDB. A aplicação não usa servidor de dados, contas ou fontes externas.

## Desenvolvimento

Use Node.js 22.13+ da linha 22 ou Node 24 e npm. Na raiz do projeto, execute

```sh
npm install
npm run dev
```

Abra o endereço localhost mostrado pelo Vite. Para gerar e conferir a versão de produção, execute

```sh
npm run build
npx vite preview
```

O build verifica os tipos, gera os arquivos estáticos em `dist/` e cria um service worker com os arquivos dessa versão. Depois da primeira instalação completa do service worker em HTTPS ou localhost, a página pode ser reaberta offline na mesma origem. O modo de desenvolvimento não registra esse worker.

Para publicar na Vercel, importe a raiz do projeto como Vite. O arquivo `vercel.json` define o build e a saída `dist`. Use a URL HTTPS da implantação. Cada domínio e perfil de navegador mantém uma biblioteca própria. Exporte um backup antes de mudar de origem ou apagar os dados do navegador.

## Sound source

**Virtual** inicia selecionado. Toque o CZ 3D ou pressione A para abrir o áudio. Para usar só uma controladora, escolha a entrada em Settings e pressione Virtual se o navegador aguardar um gesto. Use HTTPS ou localhost. O primeiro carregamento é assíncrono e só as notas ainda pressionadas ou retidas são tocadas quando o processador fica pronto. Portamento em Settings controla o tempo por oitava somente no motor virtual. O valor zero desliga o efeito. O pedal CC64 atua no canal selecionado.

**Hardware** fecha o áudio local. Se já houver saída selecionada e Live Send estiver ligado, a troca envia o timbre atual ao buffer temporário. Para ler o som do CZ sem substituí-lo, escolha Hardware antes de configurar a saída ou desligue Live Send no modo Hardware antes de voltar ao Virtual. Se selecionar a saída depois de entrar em Hardware, use Send para carregar o timbre. O editor mantém o patch, interrompe a sequência, solta as notas e centraliza o bend nas trocas. Conectar ou desconectar um cabo não muda o motor.

Veja [DSP, referências e validação offline](AUDIO.md) para comparar os cinco timbres em WAV, FFT e SVG.

## Conexão e teste

1. Ligue MIDI OUT da interface ao MIDI IN do Casio. Para monitorar mensagens de retorno, ligue MIDI OUT do Casio ao MIDI IN da interface. Use uma interface com suporte a SysEx e monitore a saída de áudio do instrumento.
2. Selecione **Hardware**. Em **Settings**, clique em **Connect MIDI** e permita SysEx. Selecione explicitamente a saída, a entrada opcional e o canal do CZ entre 1 e 16. A seleção explícita evita o envio acidental a outra porta.
3. Use **Test C** para verificar notas. Escolha **Init Tone**, clique em **Send** e confira a resposta do instrumento. A indicação MIDI OUT identifica a porta selecionada. TX conta envios agendados e não confirma a recepção.
4. Toque pelo mouse, toque multitoque ou pelas teclas `A W S E D F T G Y H U J K`. Use + e − para transpor. Hold mantém a nota até o segundo toque ou até desativá-lo. Panic solta as notas registradas, envia CC 123 e centraliza o bend. Se o cabo for retirado antes do Note Off, a mensagem pode não chegar.
5. Live Send começa ligado. Mova um knob continuamente e acompanhe o monitor. O intervalo inicial é 250 ms. Há opções de 125, 250, 500 e 1000 ms. A preferência fica no localStorage. Se houver falhas de recepção, aumente o intervalo.

Se o CZ ignorar a troca de patch, confira a chave PROTECT no painel traseiro. Use OFF durante a edição se necessário e retorne a ON ao terminar. O editor não detecta a posição da chave.

A fila mantém só a versão pendente mais recente, elimina repetições automáticas e reserva 0,32 ms por byte na transmissão DIN, mais 20 ms após o SysEx. A latência real depende da interface. Uma nota já soando pode ignorar a troca. Retrigger começa desligado e reataca apenas as notas do teclado virtual, com possíveis cortes audíveis.

## Instrumento 3D

O modelo original em `public/models/casio_cz101.glb` usa Three.js, React Three Fiber e Drei. A câmera ortográfica é fixa. As 49 malhas vão de key_midi_036 a key_midi_084 e giram em torno dos pivôs traseiros do arquivo. A escala inicial da tecla física é 36–84 e a tecla A do computador começa em 48. Arraste entre teclas para glissando ou use vários dedos. O teclado permanece acima das abas. Quando WebGL 2 está indisponível ou o carregamento falha, a versão plana usa os mesmos 49 números e a mesma rota MIDI.

Arraste a roda de pitch para cima ou para baixo. Ao soltar, ela volta ao centro. Os oito botões numerados chamam as oito primeiras entradas da biblioteca local. O LCD indica o patch atual. O fader ajusta proporcionalmente os níveis DCA das duas linhas e altera o patch. Undo reverte o gesto. A [tabela MIDI do CZ-101](https://synth-diy.org/yg-archives2/raw/CZsynth/files/16_CZ-Docs/10_CZ101-MIDI_Implementation.html) não indica suporte a CC7. O volume analógico do aparelho continua sob controle físico.

Notas recebidas na entrada e canal selecionados animam as teclas sem retransmissão. O editor limita as vozes enviadas a oito em linha simples e quatro em linha dupla. A nota mais antiga é liberada ao exceder esse limite. Panic envia Note Off para cada nota do editor, inclusive quando o hardware ignora CC 123.

## Onda geral e proteção do vibrato

Durante a reprodução virtual, **Virtual · Out** mostra a saída mono do motor, inclusive acordes, com escala visual ajustável automaticamente. Em repouso e no modo Hardware, o display no painel inferior desenha uma nota de referência do ataque ao final, incluindo as linhas selecionadas, seus envelopes, detune, vibrato, Ring e Noise. É uma estimativa visual com tempo relativo e distorção aproximada. A entrada MIDI não contém amostras de áudio. O gráfico não representa uma medição do CZ nem a soma de todas as notas de um acorde.

Selecione Vibrato e arraste no gráfico para mudar Rate na horizontal e Depth na vertical. Em DCW 1 ou DCW 2, os eixos controlam Cutoff e Amount. Envelopes DCW complexos ficam protegidos e exigem edição em Native ou conversão explícita. Em Mod, selecione o terço esquerdo, central ou direito para Off, Ring ou Noise. Ring requer duas linhas ativas.

Durante edições de vibrato, VIB PENDING sinaliza que o patch inteiro mais recente está aguardando envio. Em Hardware, o editor aguarda o fim do gesto, 180 ms desde a última mudança, a parada do sequenciador e pelo menos 500 ms desde o último envio e desde a última liberação detectada de nota ou pedal CC64. Caudas mais longas ainda podem ser cortadas. Em Virtual, as mudanças de vibrato seguem separadas dos envelopes. O processador suaviza a taxa e a variação de afinação sem reiniciar a fase. Se Hold estiver ligado, solte as notas retidas. Selecione MIDI IN para incluir o teclado do CZ. Send manual ignora a espera por silêncio. Essa estratégia reduz interrupções, mas ainda requer validação no instrumento.

## Edição

- **Synthesis** combina as ondas A e B, Key Follow, seleção das linhas, oitava, detune e envelopes. KF significa Key Follow. Σ A + B mostra a soma matemática ponto a ponto das formas esquemáticas em fase, com escala reduzida à metade quando B está ativa. É uma comparação visual. CZ A → B mostra os ciclos sucessivos do instrumento. Com B desligada, repete A. O desenho é esquemático e não simula a evolução do DCW. O [manual do CZ-101](https://notebook.zoeblade.com/Downloads/Documentation/Casio/CZ-101_owners_manual.pdf) ilustra a sequência e exclui pares de ondas ressonantes. A linha fora da seleção continua editável.
- **Envelopes** amplia os gráficos. Arraste pontos verticalmente para nível e horizontalmente para tempo relativo ou Rate. Nos knobs use arraste, roda, setas, Shift para precisão, duplo clique para recuperar o padrão ou o campo numérico.
- **Analog** deriva ADSR do patch nativo. Tempo relativo é 99 menos Rate. O DCA usa Level como pico. No DCO, Amount limita Sustain em unidades nativas. Cutoff representa o nível de DCW. Com base positiva, o DCW usa base, pico, sustentação, retorno à base e final zero. Não há calibração em Hz, segundos ou semitons.
- **Native** expõe oito pares Rate/Level, Sustain opcional e End por envelope. End força nível zero. Alternar a visualização preserva o patch. Um envelope complexo exige **Convert to ADSR** para simplificação. Use Undo para desfazer. Arrastes contam como uma edição.
- **Modulation** reúne vibrato, detune, Ring e Noise. Em telas pequenas use esta aba para os controles ocultos no painel inferior.
- **Patch Library** permite criar, gerar aleatoriamente, duplicar, renomear, categorizar, buscar, marcar favoritos e excluir. Save atualiza a entrada atual, inclusive presets iniciais. Duplique primeiro para manter o original. Undo recupera edições da sessão, não desfaz exclusões da biblioteca. Backup exporta os patches salvos em JSON. Import acrescenta cópias do backup ou registros SysEx válidos e seleciona o primeiro. Se o IndexedDB falhar, um aviso indica armazenamento apenas na sessão.

## Protocolo e compatibilidade

O codec mantém as tabelas e conversões do arquivo de referência `cz101-editor-v6-plugin-style.html`. O patch lógico tem 14 bytes globais e duas linhas de 57 bytes. Em cada linha, seis bytes de configuração precedem DCA, DCW e DCO de 17 bytes cada. O arquivo `tests/v6.json` contém os cinco frames gerados diretamente pelas funções makePatch, encode e frame do HTML, na ordem dos presets.

O envio de um timbre é sempre `F0 44 00 00 7n 20 60 [256 nibbles] F7`, com n de 0 a F, nibble baixo primeiro. O destino 0x60 é temporário. Não há escrita automática em memórias permanentes. O importador reconhece frames concatenados com comando 0x20 e endereço ou resposta 0x30 sem endereço. Arquivos .bin precisam conter esses frames. O cabeçalho é reconstruído para o canal selecionado e destino temporário. Os 128 bytes de origem acompanham o patch importado para preservar campos intactos. Nome, categoria e favorito pertencem ao backup JSON.

A [documentação técnica do Cosmo](https://cosmo-docs.purraudio.dev/presets/sysex.html) corrobora o tamanho e o empacotamento. A [discussão técnica do MIDIApps](https://github.com/krevis/MIDIApps/issues/56) registra a diferença entre resposta e carga. A [compilação do SysExDB](https://www.sysexdb.com/casio/cz-101) descreve lacunas na documentação de solicitação. A leitura experimental segue o [procedimento de solicitação do som atual](https://www.kasploosh.com/cz/13549-how_to_transfer_sysex/amidi-cz101-receive/). As tabelas foram comparadas com o HTML e ainda precisam de verificação independente no aparelho.

## Receber o timbre atual

Ligue ambos os cabos MIDI. Salve antes o patch do editor se desejar mantê-lo. Em Settings escolha Input, Output e CH 1. No CZ selecione MIDI BASIC, CH 01, PROG CHANGE ENA, SOLO desligado e PROTECT OFF. Em Hardware, Auto Read começa ligado. Ao escolher um timbre no painel físico, o [Program Change transmitido pelo CZ](https://synth-diy.org/yg-archives2/raw/CZsynth/files/16_CZ-Docs/10_CZ101-MIDI_Implementation.html) dispara a leitura do som atual. O editor aguarda 120 ms para agrupar trocas rápidas e ignora respostas de seleções superadas. O nome CZ Program indica o número MIDI mais um. Se o CZ não transmitir a mudança, use Read current patch. Desative Auto Read em Settings para usar apenas a leitura manual. Use Save para guardar uma cópia na biblioteca e volte PROTECT para ON ao terminar.

O pedido de leitura usa F0 44 00 00 70 10 60 70 31 F7. O Web MIDI exige F7 para fechar o frame. Na leitura manual o editor para o sequenciador. Nas duas modalidades, cancela o envio pendente e aguarda por até quatro segundos uma resposta 0x30 de 263 bytes no canal 1. O patch recebido não é retransmitido. Cancelamento ou timeout preservam o timbre aberto. A compatibilidade dessa troca com interfaces físicas ainda precisa ser testada.

## Sequencer

A grade tem de 1 a 32 passos. Clique em um passo para editar nota, velocidade ou gate. Para usar o teclado físico, configure a entrada MIDI e o mesmo canal do CZ. Ative Step Rec, toque um acorde e solte todas as teclas para avançar. Rest insere silêncio e Tie prolonga o passo anterior. A entrada MIDI não é retransmitida durante a gravação. O teclado virtual permite programar sem hardware.

Play usa o motor ativo. Em Hardware exige saída MIDI. Key transpose usa o dó central MIDI 60 como referência durante a reprodução. Stop, Panic, perda de foco e troca de rota interrompem a sequência. O relógio é interno e o tráfego SysEx pode atrasar eventos MIDI. O padrão fica em memória até recarregar a página e não faz parte do SysEx ou do backup de patches.

## Testes

```sh
npm run lint
npm test
npx playwright install chromium
npm run e2e
npm run build
node tests/smoke.mjs
```

Vitest executa testes de codec, conversões, histórico, transporte, IndexedDB com fake-indexeddb e componentes com React Testing Library. Playwright inicia o Vite e grava capturas em test-results nas dimensões 1920×1080, 1440×900, 1280×800 e 390×844. Confira as imagens nos dois modos. Os testes de MIDI usam portas simuladas somente no processo de teste.

Como alternativa, `npm run test:local` executa os casos compartilhados com node:test, esbuild, jsdom e React Testing Library. Inclui um dublê de transações em memória. O teste de smoke verifica o DOM e seletores do bundle gerado. Essas verificações não medem layout, IndexedDB real, funcionamento offline no navegador ou recepção no hardware.
# cz-editor

## Painel e fidelidade visual

A referência mensurável é a textura de 2704 × 832 pixels do GLB fornecido. As áreas de tinta têm grafite `#4d4f50`, faixa preta `#1b1d1f`, azul `#99b3d2`, amarelo `#c9c167` e LCD `#819171`. O botão de memória mede 19 × 10 × 3 mm no modelo. A interface HTML adapta sua largura à inscrição e reduz a profundidade aparente a 3 px, com deslocamento de 2 px ao pressionar. A luz vem do alto à esquerda. Os logotipos e materiais do GLB permanecem no arquivo original.

As descrições das fotos de [Syntaur](https://syntaur.com/gallery.php?keyboard=54) e [Audiofanzine](https://en.audiofanzine.com/digital-synth/casio/CZ-101/) orientaram a organização das inscrições. As fotografias em resolução integral não ficaram acessíveis para comparação de pixels. A fonte industrial original não foi confirmada. As inscrições usam Helvetica Neue local ou substituta com pesos, espaçamentos e tamanhos específicos para títulos, teclas e parâmetros. A matriz vetorial 5 × 7 do LCD é uma interpretação própria, com até 20 caracteres por linha. Os nomes completos continuam armazenados e acessíveis no seletor.

Os knobs compactos são uma adaptação para edição direta. A graduação tem onze marcas e o diâmetro acompanha a altura da janela. Até 880 px de largura, Edit line 1 e Edit line 2 alternam o painel visível sem alterar Line Select. Em telas compactas, Modulation reúne os controles globais que não couberem na faixa inferior. Os tokens ficam em `src/styles/hardware.css`, a composição em `src/panel.css` e os componentes em `src/components`.

Os testes Playwright verificam se as áreas de edição e os knobs cabem no painel antes de capturar as telas. A aprovação visual exige abrir as capturas de Analog e Native e comparar inscrições, espaçamento, contraste, teclas, sombras e LCD com as fotografias. A validação de DOM e os testes unitários não medem a aparência renderizada.
