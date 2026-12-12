# Motor de Phase Distortion

## Decisão técnica

O DSP é próprio, em TypeScript. O Vite empacota um módulo de AudioWorklet local, armazenado pelo service worker junto aos demais assets. React envia eventos e cópias do patch canônico pela MessagePort. O áudio mono é produzido no processador. Não há biblioteca de samples, áudio remoto, efeitos de saída ou dependência de um runtime WASM.

| Projeto consultado | Aplicabilidade e decisão |
| --- | --- |
| [Cosmo PD-101](https://github.com/fpbrault/cosmo-pd) | Motor Rust com WASM, PD polifônica e envelopes CZ. A camada web tem decoder SysEx e integração React. Seria preciso adaptar estado e representação de patch. A distribuição do código é GPL-3.0-only e os binários comerciais têm termos próprios. |
| [CrispyZebra](https://github.com/hugelton/CrispyZebra) | O projeto descreve oito ondas, envelopes Q16 de oito estágios, pontos Sustain e End, opções de resposta DCA e uma versão WASM. A integração exigiria uma ponte para o codec e o ciclo de áudio. Licença GPLv3. |
| [MAME uPD933](https://github.com/mamedev/mame/blob/master/src/devices/sound/upd933.cpp) e [definições](https://github.com/mamedev/mame/blob/master/src/devices/sound/upd933.h) | Referência para o funcionamento do chip por registradores, incluindo janelas, fases, taxas, níveis, ruído e ganho. Arquivos BSD-3-Clause de Devin Acker. A classe depende da infraestrutura MAME e não decodifica os bancos do editor. |

A GPL permite distribuição gratuita, com obrigações de copyleft e disponibilização do código correspondente ao distribuir uma obra derivada. Optamos por não incorporar código ou binários desses projetos. Uma redistribuição de código BSD exigiria manter os avisos, condições e isenção de responsabilidade e respeitar a cláusula sobre endosso. A revisão foi de documentação e do modelo de chip. Não houve comparação auditiva nem benchmark entre os projetos. WASM continua uma opção se medições em dispositivos reais justificarem manter outra toolchain. A implementação atual usa tabelas e oito slots pré-alocados.

## Sinal e comportamento

O [manual do CZ-101](https://notebook.zoeblade.com/Downloads/Documentation/Casio/CZ-101_owners_manual.pdf) descreve as ondas, o nível 66 de pitch como uma oitava, a seleção de linhas e a polifonia. O DSP usa os números de onda do editor. O visualizador esquemático do painel continua independente.

- Cada oscilador avança em dois ciclos, alternando A e B. Se B estiver desligada repete A. As ondas 1 a 5 dividem, comprimem ou interrompem o percurso de leitura de uma tabela cossenoidal de 2048 posições e 12 bits. As ondas 6 a 8 aceleram a leitura por DCW e aplicam janelas de serra, triângulo ou trapézio. Cutoff edita os níveis DCW.
- Os três geradores de cada linha usam as oito posições nativas. Rate é quantizado como no codec e convertido por mantissa e expoente em passos por segundo, com referência de 40 kHz. Pitch usa frações de 1/512 de semitom e duas faixas de nível. DCA usa uma curva exponencial de 512 entradas. Key Follow acelera o DCA e limita o DCW nas notas altas.
- Note On inicia a fase e os envelopes. Note Off antecipa a passagem para o estágio depois de Sustain, a partir do valor corrente. Sem Sustain o envelope percorre os estágios até End. CC64 adia o release. Hold retém a tecla até novo toque. Na disputa por vozes o motor reutiliza a mesma nota, depois slots livres, notas soltas e por fim a pressionada mais antiga. Linha simples permite oito notas. Linha dupla permite quatro, inclusive quando a segunda linha duplica a primeira. Velocidade positiva dispara a nota sem alterar o nível virtual.
- Em linha dupla, detune atua na segunda voz. Ring mistura a primeira com o produto das duas. Noise altera a afinação da segunda com uma escolha pseudoaleatória de 0 ou 32 semitons a 5 kHz. O vibrato usa as curvas do codec para taxa, profundidade e atraso. Bend tem alcance virtual de dois semitons para cada lado.
- Edições chegam entre blocos. Mudanças de onda, linha ou modulação fazem uma transição curta a partir da última amostra. Afinação, detune, bend, portamento, vibrato e Key Follow preservam a fase. Rate e Level alteram o alvo e a velocidade do estágio em curso. Em repouso no Sustain, o nível segue a edição em até 5 ms, inclusive ao trocar a representação DCW entre três e cinco estágios. Etapas já percorridas, como Attack, voltam a atuar na próxima nota. Release atua quando a tecla é solta. Um envelope concluído não reinicia com a edição.
- O áudio segue a taxa do AudioContext, com duas leituras por amostra e decimação FIR de 15 coeficientes para reduzir aliasing. O sinal é enviado em mono com ganho fixo. O motor não modela o DAC ou o circuito analógico. O tom de referência escolhido foi Lá 440 Hz. O modelo do MAME usa 442 Hz. Aritmética de fase, tempos, Key Follow, ganho, mistura de Ring, ruído, detune fino, vibrato, portamento, transições e prioridade das vozes ainda precisam de calibração. Notas extremas são limitadas pela tabela de pitch. Pode haver aliasing residual.

## Comparação reproduzível

Depois de instalar as dependências, execute

```sh
npm run build
node tests/smoke.mjs
npm run audio
NOTE=69 npm run audio -- primeiro.syx segundo.syx
```

O teste de produção liga o teclado QWERTY do bundle ao processador real com um host Web Audio simulado em 44,1 kHz. A ferramenta de análise executa o processador compilado em blocos de 128 amostras a 48 kHz. Sem arquivos, usa os cinco frames fornecidos pelo editor v6 em tests/v6.json. Com arquivos, numera os patches na ordem de leitura. A nota padrão é MIDI 60. O teste solta a nota em seis segundos e encerra a captura após mais um segundo. Releases longos podem ultrapassar essa janela.

Abra test-results/audio/compare.svg para comparar as ondas em escala individual e os espectros em escala comum. A FFT usa janela Hann de 8192 amostras iniciada em 100 ms. O maior pico pode ser um harmônico. Cada número corresponde a um WAV mono PCM de 16 bits e um CSV com Hz e dBFS. As execuções reutilizam os nomes. Para comparar com o CZ, grave a saída direta com o mesmo patch, afinação, nota, duração e taxa de amostragem. Alinhe ataques e compare fundamental, distribuição dos harmônicos, tempos e ganho. Não há gravação física de referência no repositório.
