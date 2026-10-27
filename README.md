# Atlas de Memórias

Biblioteca de viagens numa sala WebGL 3D, inspirada numa biblioteca de madeira com corredor central, mesas de leitura e galerias. As seis alas têm nomes editáveis. Cada álbum ocupa um lugar físico numa prateleira; a criação e a mudança de lugar usam seleção espacial na própria sala. O leitor permite agarrar e arrastar as páginas com rato ou toque.

## Ver localmente

```powershell
python -m http.server 4321 --bind 127.0.0.1 --directory dist
```

Abrir http://127.0.0.1:4321. Não requer instalação nem build. O código está em `dist/`; Three.js e StPageFlip são servidos localmente em `dist/vendor/`.

## Utilização

- Arrastar a sala para olhar; usar W/A/S/D ou setas com a sala focada para andar, clicar no corredor para se aproximar e usar a roda do rato para ajustar a aproximação.
- Clicar nos nomes das alas ou em “Explorar secções” para chegar à secção. Clicar num livro na sala ou no painel da secção para o abrir.
- Agarrar um canto de uma folha e arrastar para folhear. As setas e o teclado também funcionam. A lupa amplia o original da fotografia.
- Criar álbum: preparar nome, destino, ano e fotos (opcionais), escolher a secção, clicar num espaço dourado e confirmar. Sem confirmação, nada é guardado. Um álbum vazio pode receber fotos através de “Juntar fotografias”.
- “Mudar o livro de lugar” repete a seleção espacial. “Organizar secções” muda os nomes das seis alas e mantém os livros nos lugares.

O movimento automático respeita a preferência de movimento reduzido do sistema, com controlo explícito para o ativar. O arrasto direto das páginas continua disponível. A cena exige WebGL 2; não existe uma vista plana alternativa.

## Verificações

`node --test tests/model.test.js` verifica lugares válidos, colisões, secções cheias, reconciliação de dados anteriores e limites de fotografias. A verificação visual cobre a sala, navegação, livro, arrasto, criação, colocação e persistência. A importação automática via extensão pode exigir acesso a ficheiros locais.

## Dados

Os seis álbuns iniciais são exemplos fictícios, identificados na interface. Fotografias de paisagens do Unsplash, descarregadas para `dist/assets/`; fontes Google Fonts servidas localmente. `asset-sources.json` regista as origens. Não há rastreadores nem pedidos a terceiros durante a utilização.

Os álbuns criados pelo utilizador guardam os ficheiros originais como blobs em IndexedDB neste browser e nesta origem. A versão 2 preserva álbuns anteriores e acrescenta posições e nomes das secções. Não são copiados para o servidor, sincronizados entre dispositivos nem incluídos no código publicado. Limpar os dados do site elimina esses álbuns; os originais devem ser conservados. O site privado é um protótipo e tem `noindex`; a privacidade do alojamento é imposta pelo Sites.

## Próxima fase

O arquivo familiar duradouro requer autenticação da família, autorização por álbum, armazenamento de ficheiros no servidor, cópias de segurança e exportação dos originais. Esses serviços ainda não foram implementados.
