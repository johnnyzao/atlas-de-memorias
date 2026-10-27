# Atlas de Memórias

Protótipo de uma biblioteca de viagens com capas em perspetiva CSS, livro com páginas animadas, leitura em ecrãs pequenos, ampliação de fotografias e criação de álbuns locais.

## Ver localmente

```powershell
python -m http.server 4321 --bind 127.0.0.1 --directory dist
```

Abrir http://127.0.0.1:4321. Não requer instalação nem build. O código do site está em `dist/`.

## Dados

Os seis álbuns iniciais são exemplos fictícios, identificados na interface. Fotografias de paisagens do Unsplash, descarregadas para `dist/assets/`; fontes Google Fonts servidas localmente. `asset-sources.json` regista as origens. Não há rastreadores nem pedidos a terceiros durante a utilização.

Os álbuns criados pelo utilizador guardam os ficheiros originais como blobs em IndexedDB neste browser e nesta origem. Não são copiados para o servidor, sincronizados entre dispositivos nem incluídos no código publicado. Limpar os dados do site elimina esses álbuns; os originais devem ser conservados. O site privado é um protótipo e tem `noindex`; a privacidade do alojamento é imposta pelo Sites.

## Próxima fase

O arquivo familiar duradouro requer autenticação da família, autorização por álbum, armazenamento de ficheiros no servidor, cópias de segurança e exportação dos originais. Esses serviços ainda não foram implementados.
