# Arquitetura do Atlas

O Atlas é uma aplicação estática por defeito. O mesmo cliente pode usar a API partilhada quando servido pelo Worker opcional. O protótipo público em código não precisa de uma conta cloud para funcionar.

| Componente | Responsabilidade |
| --- | --- |
| [`dist/app.js`](../dist/app.js) e [`dist/model.js`](../dist/model.js) | Catálogo, criação e organização de secções, regras dos lugares na estante |
| [`dist/library3d.js`](../dist/library3d.js) e [`dist/motion.js`](../dist/motion.js) | Sala Three.js, navegação, seleção espacial e transições |
| [`dist/reader.js`](../dist/reader.js) | Leitor StPageFlip, navegação e lupa |
| [`dist/storage.js`](../dist/storage.js) e [`dist/archive.js`](../dist/archive.js) | IndexedDB e exportação ZIP por álbum, com originais e metadados |
| [`dist/cloud-storage.js`](../dist/cloud-storage.js) e [`worker/`](../worker/) | Cliente e API da opção privada, com Cloudflare Access, D1 e R2 |

## Percurso de um álbum

1. Preencher a ficha e selecionar até 40 fotografias em JPG, PNG ou WebP, com até 10 MiB cada. As fotografias são opcionais.
2. Entrar numa secção, escolher um lugar livre e confirmar. Até à confirmação, não são enviados nem guardados ficheiros.
3. Na versão local, o navegador grava os originais em IndexedDB. No modo privado, o Worker reserva espaço e guarda o original e um WebP leve no R2. A confirmação no D1 publica os dados do álbum e torna as fotografias acessíveis a quem tem sessão.
4. A exportação produz um ZIP por álbum. Inclui os originais e `album.json` com título, destino, ano, dedicatória, ordem, legendas e posição. O modo privado permite reimportar um desses ZIPs e escolher o lugar na estante.

As secções contam com três prateleiras de seis lugares cada. As seis estantes iniciais mantêm a sua posição. A galeria permite acrescentar outras seis. Renomear uma secção não muda o seu identificador nem os lugares dos livros.

## Dados e desempenho

- O IndexedDB é isolado por origem e perfil de navegador. `exportar.html` consulta apenas os álbuns da origem onde a página é servida. Não executa uploads.
- Na opção Cloudflare, o Worker valida o token do Access, bloqueia escritas a todos exceto ao editor e verifica a origem dos pedidos de alteração. O R2 é privado e as respostas com fotos são servidas através da API, sem cache pública.
- As capas e a sala reutilizam materiais. A geometria estática é agrupada e vários elementos decorativos usam `InstancedMesh`. Há três níveis de detalhe e suporte para a preferência de movimento reduzido. Não há medições de FPS publicadas.

## Verificação

`npm test` cobre a reconciliação de lugares, a cena com canvas simulado, as transições, o round-trip dos ZIPs e as fronteiras de autorização, fotografia e quota. Os testes de cena não substituem a validação WebGL. A publicação no GitHub inclui capturas da aplicação em Chrome com exemplos fictícios.

[Configuração e teste da opção Cloudflare](CLOUDFLARE.md).
