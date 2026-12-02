<p align="center">
  <img src="docs/images/readme-cover.svg" width="100%" alt="Atlas de Memórias — Cada viagem merece um lugar na estante." />
</p>

# 📚 Atlas de Memórias

**Uma biblioteca 3D para guardar e revisitar viagens.** Percorre o corredor, escolhe um livro na estante e vira as páginas para voltar às fotografias. Quando crias um álbum, és tu que escolhes o lugar que ele ocupa na sala.

[🚪 Abrir no computador](#abrir) · [📸 Ver a galeria](#galeria) · [💾 Guardar e exportar](#arquivo) · [🧩 Ver a arquitetura](docs/ARQUITETURA.md)

> A versão estática funciona localmente, sem conta nem servidor de dados. Este repositório não contém álbuns pessoais e não é uma instância pública da aplicação.

<a name="galeria"></a>

## 📸 Dentro da biblioteca

[![Corredor central da biblioteca em 3D, ladeado por estantes de madeira e iluminado por candeeiros de latão](docs/images/biblioteca.webp)](docs/images/biblioteca.webp)

**Entra na sala.** Segue os letreiros para visitar uma ala ou abre o mapa para saltar diretamente para uma secção. Começas com seis álbuns de demonstração. Podes renomear as alas e acrescentar estantes na galeria superior, até 12 estantes e 216 lugares.

| Folhear um álbum | Escolher um lugar na estante |
| --- | --- |
| [![Livro aberto com fotografias e legendas do álbum Perto de casa](docs/images/leitor.webp)](docs/images/leitor.webp) | [![Lugares livres marcados a dourado durante a colocação de um álbum na estante](docs/images/estante.webp)](docs/images/estante.webp) |
| Arrasta o canto da folha ou usa as setas. A lupa mostra a fotografia original. | Cria a ficha da viagem e escolhe um dos lugares a dourado. O álbum só fica guardado quando confirmas. |

<sub>Capturas da aplicação local numa sessão isolada, com álbuns de exemplo e uma ficha de teste por guardar.</sub>

<a name="abrir"></a>

## 🚪 Abrir no computador

Clona o repositório e executa, na raiz, com **Python 3** instalado:

```bash
git clone https://github.com/johnnyzao/atlas-de-memorias.git
cd atlas-de-memorias
python -m http.server 4321 --bind 127.0.0.1 --directory dist
```

Abre [127.0.0.1:4321](http://127.0.0.1:4321/) num navegador com **WebGL 2** e aceleração gráfica. A versão estática não precisa de `npm install`, build ou credenciais. Arrasta para olhar à volta, usa **WASD** ou as setas com a sala focada e abre **Mapa das secções** para navegar. Em **Detalhe 3D**, podes trocar para Leve se a cena estiver lenta.

Queres ver como se anima a chegada de um livro à estante? No mesmo servidor, abre o [estudo interativo de movimento](http://127.0.0.1:4321/motion-preview.html) para repetir o efeito, desacelerá-lo e inspecionar as camadas.

<a name="arquivo"></a>

## 💾 Guardar álbuns e originais

- **Localmente**, o Atlas guarda os teus álbuns e originais no IndexedDB deste navegador e deste endereço. Não há sincronização entre dispositivos. Em **Arquivo**, descarrega um ZIP por álbum com os originais, as legendas e os dados da viagem antes de limpar os dados do site ou mudar de endereço.
- **Como opção de alojamento privado**, o código inclui um Worker com Cloudflare Access, D1 e R2. Este modo separa os originais das versões leves de leitura e permite importar ZIPs. Foi testado localmente, mas não está publicado na Cloudflare. [Configuração opcional](docs/CLOUDFLARE.md).

## 🧩 Código e verificações

| Onde | O que encontras |
| --- | --- |
| [`dist/`](dist/) | A aplicação estática, a sala Three.js, o leitor StPageFlip e a exportação ZIP |
| [`worker/`](worker/) | A API privada e a migração da base de dados da opção Cloudflare |
| [`tests/`](tests/) | Testes de colocação, movimento, arquivo, acesso e armazenamento |
| [Identidade visual](DESIGN.md) | Tipografia, materiais e orientação na sala |

Com **Node.js 24+**, usa `npm ci` e `npm test`. `npm run cf:build` compila a opção Cloudflare sem publicar. A aplicação respeita a preferência de movimento reduzido do dispositivo. Não dispõe de uma vista 2D alternativa.

## ✦ Créditos

Projeto de **[johnnyzao](https://github.com/johnnyzao)**, desenvolvido com o apoio do **Codex, da OpenAI**, na implementação, validação e documentação.

Fotografias de demonstração do Unsplash, tipografia Alegreya e DM Sans. Consulta [bibliotecas e licenças de terceiros](THIRD_PARTY.md) e o [inventário de recursos](asset-sources.json).
