<p align="center">
  <img src="docs/images/readme-cover.svg" width="100%" alt="Atlas de Memórias — Cada viagem merece um lugar na estante." />
</p>

# 📚 Atlas de Memórias

Biblioteca de viagens numa sala WebGL 3D, inspirada numa biblioteca de madeira com corredor central, mesas de leitura e galerias. As seis alas originais têm nomes editáveis; podem ser acrescentadas seis secções na galeria superior, num total de 12 estantes e 216 lugares. Cada álbum ocupa um lugar físico numa prateleira; a criação e a mudança de lugar usam seleção espacial na própria sala. O leitor permite agarrar e arrastar as páginas com rato ou toque.

## 📸 Um olhar pela experiência

![Interface local de atlas-de-memorias](docs/images/interface.jpg)

<p align="center"><sub>Captura real do estado inicial da biblioteca local, com os álbuns de demonstração incluídos. Não foram usados álbuns pessoais.</sub></p>

<a name="ver-localmente"></a>

## 🚀 Ver localmente

```powershell
python -m http.server 4321 --bind 127.0.0.1 --directory dist
```

Abrir http://127.0.0.1:4321. Não requer instalação nem build. O código está em `dist/`; Three.js e StPageFlip são servidos localmente em `dist/vendor/`.

<a name="utilização"></a>

## 🧭 Utilização

- Arrastar a sala para olhar; usar W/A/S/D ou setas com a sala focada para andar, clicar no corredor para se aproximar e usar a roda do rato para ajustar a aproximação.
- Clicar nos nomes das alas ou em “Explorar secções” para chegar à secção. Clicar num livro na sala ou no painel da secção para o abrir.
- Agarrar um canto de uma folha e arrastar para folhear. As setas e o teclado também funcionam. A lupa amplia o original da fotografia.
- Criar álbum: preparar nome, destino, ano e fotos (opcionais), escolher a secção, clicar num espaço dourado e confirmar. Sem confirmação, nada é guardado. Um álbum vazio pode receber fotos através de “Juntar fotografias”.
- “Mudar o livro de lugar” repete a seleção espacial. “Organizar secções” permite mudar nomes e “Adicionar secção” prepara uma estante na galeria superior. Só “Guardar organização” confirma a alteração; fechar o diálogo descarta as novas secções. Cada estante tem 18 lugares. As novas secções aparecem no mapa, na criação e na mudança de lugar, e a navegação sobe até à galeria.
- “Detalhe 3D” permite escolher Leve, Alta ou Ultra, com preferência guardada neste browser. Alta é o valor inicial em desktop; Leve em ecrãs pequenos. Ultra permite superamostragem e sombras de 4096 px, dentro dos limites da GPU e de 12 milhões de píxeis por imagem.

As transições da biblioteca e do leitor estão ativas por predefinição, sem opção manual para as desligar. O movimento automático respeita a preferência de movimento reduzido do sistema, incluindo a poeira e os efeitos dos livros. O arrasto direto das páginas continua disponível. A cena exige WebGL 2; não existe uma vista plana alternativa.

<a name="verificações"></a>

## 🧪 Verificações

`npm test` (ou `node --test tests/*.test.js`) verifica lugares, colisões, secções cheias, reconciliação de dados antigos, conservação das secções adicionadas e limites de fotografias. Inclui ainda o relógio de motion, replay/seek, orçamento de resolução e montagem da geometria Three.js real, navegação para a galeria, picking de capas e preservação dos recursos partilhados. Os testes de geometria usam um canvas simulado, sem contexto WebGL: não comprovam aparência nem FPS.

Verificação visual a executar num browser com WebGL 2: sala e navegação; hover e abertura de um livro; arrasto de páginas; adicionar e cancelar secções; criar e mover álbuns para a galeria; recarregar para confirmar persistência; modos Leve/Alta/Ultra; ecrã pequeno; movimento reduzido. Nesta revisão do README, foi capturado apenas o estado inicial da biblioteca; o percurso funcional completo acima não foi repetido.

O [estudo interativo de motion](dist/motion-preview.html) usa a mesma sala e o mesmo relógio do efeito real, com replay, play/pause, câmara lenta, seek e controlos das camadas. No servidor local, abrir http://127.0.0.1:4321/motion-preview.html. Só usa um álbum de exemplo, sem escrever dados.

O renderer mantém a geometria estática agrupada por material e os volumes decorativos em `InstancedMesh`. As capas, corpo, papel e ferragens de cada álbum usam quatro meshes, em vez de um material por face. Os materiais incluem trama do tecido, linhas de papel, relevo da madeira e rugosidade do piso. `preserveDrawingBuffer` está desligado; as sombras estáticas só são recalculadas quando o conteúdo ou a qualidade mudam. Com movimento ativo, a poeira pede imagens a 30/60 Hz; com movimento desativado, a cena volta a renderizar quando muda. Não foi feita medição de FPS neste computador. Referência de otimização: [Three.js, agrupamento de objetos](https://threejs.org/manual/pages/optimize-lots-of-objects.html).

<a name="dados"></a>

## 💾 Dados

Os seis álbuns iniciais são exemplos fictícios, identificados na interface. Fotografias de paisagens do Unsplash, descarregadas para `dist/assets/`; fontes Google Fonts servidas localmente. `asset-sources.json` regista as origens. Não há rastreadores nem pedidos a terceiros durante a utilização.

Os álbuns criados pelo utilizador guardam os ficheiros originais como blobs em IndexedDB neste browser e nesta origem. A base mantém a versão 2 e preserva álbuns anteriores, posições e nomes das secções. Os descritores das secções adicionais e a qualidade 3D ficam no mesmo registo de preferências, sem guardar objetos do renderer. Não são copiados para o servidor, sincronizados entre dispositivos nem incluídos no código publicado. Limpar os dados do site elimina esses álbuns; os originais devem ser conservados. O site privado é um protótipo e tem `noindex`; a privacidade do alojamento é imposta pelo Sites.

<a name="próxima-fase"></a>

## 🗺️ Próxima fase

O arquivo familiar duradouro requer autenticação da família, autorização por álbum, armazenamento de ficheiros no servidor, cópias de segurança e exportação dos originais. Esses serviços ainda não foram implementados.
