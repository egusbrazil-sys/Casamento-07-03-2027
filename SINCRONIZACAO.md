# Fluxo de Sincronização: Preview, Painel ADM, GitHub e Site Oficial

Este documento explica como todas as alterações feitas no Painel Administrativo (`ADM`) refletem tanto no **Preview** (`ais-dev-...`) quanto no **Site Oficial Publicado** (`ais-pre-...`), e o que precisa estar configurado caso o envio ao GitHub ou o login em produção apresente bloqueio.

---

## 1. Arquitetura de Dados em Tempo Real (Preview <-> Site Oficial)

1. **Fonte primária compartilhada (Firestore):**
   - Ambos os ambientes (`ais-dev` e `ais-pre`) conectam-se ao mesmo projeto Firebase (`seraphic-wharf-n7jcg`) e ao mesmo banco Firestore (`ai-studio-casamento-057bb63d-6428-4d75-bfb4-43e78daa8624`).
   - Sempre que você clica em **Salvar** no Painel ADM ou edita diretamente na página, os dados são gravados no Firestore e replicados em tempo real para qualquer visitante do Site Oficial.
   - As leituras de coleções (`gifts`, `songs`, `album`, `guestbook`, `whitelist`) usam `getDocsFromServer` (`getCollectionServerFirst`) e ignoram snapshots de cache local (`snap.metadata.fromCache`) enquanto houver conexão, evitando que dados antigos reapareçam.

2. **Snapshot versionado + pull-through no servidor (`/site-data/wedding-state.json`):**
   - Sempre que há alteração no Painel ADM, o `AppContext` (`syncSiteToGitHub`) envia o estado completo para `POST /api/github/sync-state`.
   - O servidor grava localmente em `public/site-data/wedding-state.json` (e espelha em `dist/site-data/wedding-state.json`) e, se configurado, commita no repositório do GitHub.
   - Ao servir `GET /site-data/wedding-state.json`, o `server.ts` retorna `Cache-Control: no-store` e busca a versão mais recente diretamente da branch no GitHub (com fallback para o disco local), garantindo que mesmo containers recém-publicados não sirvam JSON desatualizado.
   - As respostas HTML de produção (`dist/index.html`) também enviam `Cache-Control: no-store` para evitar cache antigo no navegador do convidado.

---

## 2. Upload Permanente de Fotos e Vídeos + Renovação de Token

1. **Renovação automática de sessão no upload:**
   - Antes de enviar mídia para o servidor (`POST /api/github/upload-media` / `/api/media/upload`) ou sincronizar com o GitHub (`POST /api/github/sync-state`), o cliente obtém o `ID Token` atualizado do Firebase (`getAdminAuthBearerToken`).
   - Se o servidor responder **HTTP 401** por token expirado, o cliente recarrega a sessão do usuário (`user.reload()` + `getIdToken(true)`) e refaz o envio **automaticamente uma vez**.
   - Se o usuário estiver deslogado ou o token tiver sido revogado, a interface exibe exatamente qual etapa falhou e oferece o botão **"Entrar novamente"** sem perder o restante do formulário.

2. **Diferenciação clara de erros no servidor (`/server.ts` -> `verifyFirebaseAdminToken` & `commitBufferToGitHub`):**
   - `FIREBASE_SESSION_EXPIRED` (HTTP 401): sessão/ID token do administrador expirou -> exige novo login.
   - `FIREBASE_SERVER_KEY_INVALID` (HTTP 503): variável `FIREBASE_WEB_API_KEY` inválida/restrita no servidor -> não confunde o usuário pedindo login repetido.
   - `FIREBASE_ADMIN_FORBIDDEN` / `FIREBASE_EMAIL_UNVERIFIED` (HTTP 403): conta sem permissão de administrador ou e-mail não verificado.
   - `GITHUB_TOKEN_INVALID` / `GITHUB_PERMISSION_DENIED` / `GITHUB_REPO_NOT_FOUND`: erro exclusivo do token ou repositório configurado nas variáveis do servidor (`GITHUB_TOKEN`, `GITHUB_OWNER`, `GITHUB_REPO`).

---

## 3. Checklist para Publicação e Sincronização Perfeita

1. **Firebase Auth -> Authorized Domains (Domínios Autorizados):**
   - No Console do Firebase (`Authentication -> Settings -> Authorized domains`), mantenha autorizados tanto o domínio de **Preview** (`ais-dev-...run.app`) quanto o domínio **Oficial** (`ais-pre-...run.app`) para que o login no Painel ADM funcione nos dois endereços.

2. **Variáveis de Ambiente no Servidor de Produção (`.env` / Cloud Run / Hosting):**
   - `GITHUB_TOKEN`: Personal Access Token com permissão de escrita em `contents` no repositório.
   - `GITHUB_OWNER`: usuário ou organização dona do repositório.
   - `GITHUB_REPO`: nome do repositório.
   - `GITHUB_BRANCH`: branch de produção (padrão `main`).
   - `FIREBASE_WEB_API_KEY`: opcional; se omitida, o servidor lê automaticamente o `apiKey` do arquivo `firebase-applet-config.json`.

3. **Como publicar alterações do código no Site Oficial (`ais-pre`):**
   - Alterações de **conteúdo** (textos, fotos, músicas, álbum, presentes, PIX, RSVPs) feitas no **Painel ADM** já aparecem automaticamente no Site Oficial via Firestore e `/site-data/wedding-state.json`.
   - Alterações no **código-fonte** (`src/`, `server.ts`) exigem gerar o build de produção (`npm run build`) ou clicar em **Publish / Deploy** na plataforma após o commit no repositório.
