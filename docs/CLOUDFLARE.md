# Opção privada com Cloudflare

O repositório inclui o servidor opcional. O Atlas não está publicado na Cloudflare e o modo estático não depende desta configuração.

## Verificação local

Requer Node.js 24+. O modo de desenvolvimento usa D1 e R2 simulados e um editor de teste apenas em loopback. Na raiz do projeto:

```bash
npm ci
npm exec -- cf d1 migrations apply 00000000-0000-4000-8000-000000000001 --local --mode development --dir worker/migrations
npm run cf:dev
```

Abre [127.0.0.1:8788](http://127.0.0.1:8788/). `npm run cf:build` prepara o artefacto sem publicar ou contactar a conta.

## Configuração de alojamento

1. Autentica o CLI `cf`, ativa R2 Standard e cria o bucket privado `atlas-memorias-photos` e a base D1 `atlas-de-memorias`. Define `ATLAS_D1_ID` no ambiente de publicação e aplica `npm exec -- cf d1 migrations apply <ID> --dir worker/migrations`.
2. Publica com `npm exec -- cf deploy`. Enquanto a autenticação de produção não estiver configurada, o Worker bloqueia o acesso por omissão.
3. Configura [Access para todo o tráfego deste Worker](https://developers.cloudflare.com/workers/configuration/cloudflare-access/), com lista de emails exatos e PIN por email. No ambiente de publicação, define `ATLAS_ACCESS_ISSUER` como o endereço da equipa no Cloudflare Access, `ATLAS_ACCESS_AUDIENCE` como a audiência da aplicação e `ATLAS_EDITOR_EMAIL` como o editor autorizado. Publica novamente. Não guardes estes valores no Git.
4. Confirma que um visitante sem sessão é bloqueado, que um convidado só pode ler e que o editor consegue importar, guardar e exportar um álbum de teste. Confirma que o bucket continua privado e conserva cópias dos originais fora do Atlas.

O limite interno é de **9 GB** (`ATLAS_STORAGE_LIMIT_BYTES`), incluindo originais, versões leves e uploads pendentes. Não é um teto da fatura da conta. O Worker limpa uploads abandonados após 24 horas, na execução de limpeza seguinte. Os ficheiros publicados não são alvo dessa limpeza.
