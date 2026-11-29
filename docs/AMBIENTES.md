# Ambientes: teste (dev) e produção

| | Teste | Produção |
|---|---|---|
| Branch do Git | `dev` (ou qualquer branch que não seja `main`) | `main` |
| Endereço | URL de Preview da Vercel (fixa para a branch `dev`) | https://infut.vercel.app |
| Banco | Cópia isolada do banco no Neon, criada pela integração Neon + Vercel | Banco principal do Neon |
| Quem usa | Você, para conferir antes de publicar | Todos os jogadores |

## Fluxo de trabalho

1. As mudanças são feitas e enviadas para a branch `dev`.
2. A Vercel publica a versão de teste na URL da branch `dev` (Preview), com o banco de teste.
3. Você confere no celular e no computador.
4. Aprovado: `dev` é mesclada na `main`, e a Vercel publica em produção.
5. As migrações SQL (`backend/prisma/sql`) rodam no build de cada ambiente, no banco daquele ambiente: primeiro no teste, depois na produção.

O CI do GitHub (typecheck e testes) roda nas duas branches e nos pull requests.

## Configuração única (no painel da Vercel)

Sem ela, as versões de Preview usam o **banco de produção**. Não envie outras branches antes de fazer isto.

1. Vercel › projeto **infut** › aba **Storage**.
2. Abra o banco **Neon** ligado ao projeto.
3. Em **Settings** › **Deployments Configuration** (ou "Preview branching"), marque **Preview** para que cada deploy de Preview ganhe sua própria branch do banco.
4. Salve.

Depois disso, cada deploy de Preview recebe as variáveis `DATABASE_URL`/`POSTGRES_*` apontando para uma branch do Neon criada a partir da produção (com os dados copiados no momento da criação). Mexer nela não afeta a produção.

## Rodando no computador

- Backend: `cd backend && npm run dev` (precisa de `DATABASE_URL` de um banco de teste no `backend/.env`; nunca a de produção).
- App web: `cd mobile && npm run web`. Sem `EXPO_PUBLIC_API_URL`, o app usa `http://localhost:3333/api` e avisa no console se o backend local estiver fora do ar.
- Testes: `npm test` dentro de `backend` e de `mobile`.
