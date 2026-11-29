# Ambientes: teste (dev) e produção

| | Teste | Produção |
|---|---|---|
| Branch do Git | `dev` (ou qualquer branch que não seja `main`) | `main` |
| Endereço | https://infut-git-dev-david-nunes-ribeiros-projects.vercel.app (só abre com o seu login da Vercel) | https://infut.vercel.app |
| Banco | Cópia isolada do banco no Neon, criada pela integração Neon + Vercel | Banco principal do Neon |
| Quem usa | Você, para conferir antes de publicar | Todos os jogadores |

## Fluxo de trabalho

1. As mudanças são feitas e enviadas para a branch `dev`.
2. A Vercel publica a versão de teste na URL da branch `dev` (Preview), com o banco de teste.
3. Você confere no celular e no computador.
4. Aprovado: `dev` é mesclada na `main`, e a Vercel publica em produção.
5. As migrações SQL (`backend/prisma/sql`) rodam no build de cada ambiente, no banco daquele ambiente: primeiro no teste, depois na produção.

O CI do GitHub (typecheck e testes) roda nas duas branches e nos pull requests.

## Banco de teste (já configurado)

A integração Neon + Vercel está com **"Create Database Branch For Deployment: Preview"** ligada (Vercel › Storage › neon-infut › Projects › infut › Update Project Connection). Cada branch de Preview recebe a sua própria branch do banco no Neon, copiada da produção no momento em que é criada. O que acontece nela não afeta a produção.

Conferido em 29/11/2026: uma conta criada no Preview da `dev` existe lá e não existe na produção.

A URL de Preview é protegida pela Vercel (só abre logado na conta dona do projeto). Para chamar a API de teste pelo terminal: `MSYS_NO_PATHCONV=1 npx vercel curl --deployment <url-do-deploy> /api/health`.

## Rodando no computador

- Backend: `cd backend && npm run dev` (precisa de `DATABASE_URL` de um banco de teste no `backend/.env`; nunca a de produção).
- App web: `cd mobile && npm run web`. Sem `EXPO_PUBLIC_API_URL`, o app usa `http://localhost:3333/api` e avisa no console se o backend local estiver fora do ar.
- Testes: `npm test` dentro de `backend` e de `mobile`.

## Notificações (variáveis de ambiente)

O sino funciona sem configuração nenhuma. O push no celular e o lembrete diário precisam destas variáveis na Vercel:

| Variável | Para quê | Preview | Produção |
| --- | --- | --- | --- |
| `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` | Assinar o Web Push do PWA (gerar com `npx web-push generate-vapid-keys`) | configurada | configurada |
| `VAPID_SUBJECT` | Contato do remetente do push (`https://infut.vercel.app`) | configurada | configurada |
| `CRON_SECRET` | A Vercel envia em `Authorization: Bearer` ao chamar `/api/cron/daily` | configurada | configurada |

O cron está em `vercel.json` (`0 12 * * *` = 9h em Brasília). A Vercel só roda cron em produção; no Preview dá para chamar na mão com `vercel curl` e o header `Authorization: Bearer <CRON_SECRET>`.

No iPhone o push só chega com o app instalado na tela de início (iOS 16.4+). Push no app nativo (Android/iOS pela loja) depende do `projectId` do EAS e das credenciais do Firebase.
