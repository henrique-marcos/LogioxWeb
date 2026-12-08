# Logiox — área de gestão (Vue + Vuetify + Supabase)

Hierarquia: **admin (dono)** → **instituições** → **utentes** → **sessões de jogo / relatório**.

```
Admin ──cria──▶ Instituição ──cria──▶ Utente ──joga──▶ game_sessions ──▶ Relatório
```

## O que está neste pacote

| Pasta | Conteúdo |
|---|---|
| `supabase/migrations/001_schema.sql` | Tabelas, RLS, funções, relatório (RPC) |
| `supabase/migrations/002_bootstrap_admin.sql` | Cria o 1.º admin |
| `supabase/functions/manage-users/` | Edge Function que cria contas (única com chave privilegiada) |
| `src/` | Frontend (substitui/acrescenta ao teu `src/`) |
| `unity/` | `LogioxBridge.jslib` + `LogioxBridge.cs` (Unity → site) |
| `tests/` | `npm test` |

Os ficheiros do build Unity **não** vão no pacote: copia-os para `public/games/1.0/Build/` (ver abaixo).

## Como pôr a funcionar

1. **Supabase**: cria o projeto (região UE).
   - Authentication → Providers → Email: **desativa "Allow new users to sign up"** (as contas só se criam pela Edge Function).
   - Authentication → Policies: palavra-passe mínima 8; ativa proteção contra passwords comprometidas se o plano permitir.
2. **SQL Editor**: corre `001_schema.sql` e depois `003_game_version.sql`.
3. **Cria o admin**: segue as instruções no topo de `002_bootstrap_admin.sql`.
4. **Edge Function** (Supabase CLI):
   ```
   supabase link --project-ref <ref>
   supabase functions deploy manage-users
   supabase secrets set ALLOWED_ORIGIN=https://o-teu-dominio.pt
   ```
   (`SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY` já existem no ambiente da função.)
5. **Frontend**: copia `.env.example` para `.env` e preenche URL + chave **anon**.
   `npm install` → `npm run dev`.
6. **Unity**: copia `LogioxBridge.jslib` para `Assets/Plugins/WebGL/` e `LogioxBridge.cs` para `Assets/Scripts/`.
   No fim de cada ronda chama `LogioxBridge.SaveSession("memoria", inicioUtc, pontos, acertos, erros, nivel);`
   Depois faz novo build WebGL.
7. Edita `src/lib/games.js` para dar nomes legíveis às `game_key`.

> O hosting precisa de *fallback* para `index.html` (SPA), porque o router usa URLs sem `#`.

## Visual (baseado na logo)

- A logo está em `public/logo.png` (PNG transparente, funciona em fundo claro e escuro) e `public/favicon.png`.
- As cores vêm da logo e estão em `src/style.css` (`--lx-orange`, `--lx-teal`, `--lx-spectrum`, ...). Muda-as aí para mudar o site todo.
- Barra lateral escura + conteúdo claro; o espetro de cores da logo só aparece em detalhes (linha de topo, indicador do menu, gráfico, barra de progresso).
- **Nunca** adiciones resets globais ao CSS (ex.: `* { margin:0; padding:0 }`): o Vuetify 4 usa `@layer` e isso anula-lhe o espaçamento todo (foi o que deixou a página desformatada). Há um teste que o impede (`npm test`).
- Sem fontes nem scripts externos (RGPD: nada é pedido a servidores de terceiros).

## Versões do jogo (como publicar uma versão nova)

```
public/games/
  versions.json            <- lista + qual é a mais recente
  1.0/Build/LogioxWeb.loader.js, .framework.js, .data, .wasm
  1.1/Build/...            <- nova versão
```

1. Faz o build WebGL no Unity (nome `LogioxWeb`, sem compressão, ou ajusta `buildName` no JSON).
2. Copia a pasta `Build` (e `StreamingAssets`, se existir) para `public/games/<versão>/`.
3. Em `public/games/versions.json` acrescenta `{ "id": "1.1", "label": "Logiox 1.1" }` e muda `"latest": "1.1"`.
4. `npm run check:games` confirma que não falta nenhum ficheiro. Depois, deploy.

- Os **utentes jogam sempre a `latest`**. Para voltar atrás basta mudar `latest`.
- Admin e instituição podem testar outra versão em `/jogo?v=1.0`.
- Cada sessão guarda a `game_version`, para comparares resultados entre versões.
- Nota: os ficheiros de cada versão têm nome fixo; se o browser guardar cache de uma versão, usa um `id` novo em vez de substituir ficheiros.

## Modelo de segurança

- Chave `service_role` **só** na Edge Function; o browser usa a chave `anon` + JWT do utilizador.
- RLS ativo em todas as tabelas; `anon` sem acesso a nada.
- Cada utente só vê as suas sessões; cada instituição só vê os seus utentes; o admin **não** vê utentes nem sessões (só contagens por instituição).
- A instituição de um novo utente vem sempre do utilizador autenticado, nunca do pedido.
- `utente_id` e `institution_id` de cada sessão são definidos por *trigger*: o jogo não os consegue forjar.
- Contas desativadas (ou de instituições desativadas) são bloqueadas no login (*ban*) e nas políticas RLS.
- Login por *nome de utilizador*: internamente vira `username@logiox.invalid` (domínio reservado, nunca recebe email).

### Limites conhecidos
- Pontuações vêm do cliente (Unity WebGL); um utilizador técnico pode enviar valores falsos. Os CHECKs limitam o dano, mas não é anti-batota.
- Não há recuperação de palavra-passe por email: quem gere (admin/instituição) define uma nova.
- Sem limitação de tentativas de login além da do Supabase Auth; considera ativar CAPTCHA.

### RGPD
Dados de desempenho cognitivo podem ser considerados dados de saúde (categoria especial). Recomenda-se: região UE, contrato de subcontratação com as instituições, consentimento a cargo da instituição, e **não usar o campo "notas" para diagnósticos**.

## Testes

`npm test` — lógica, sintaxe, imports, rotas, templates, segurança e consistência SQL↔frontend.
Não substituem testar com um projeto Supabase real (ver lista abaixo).

**Teste manual recomendado antes de usar com utentes reais**
1. Entrar como admin → criar instituição.
2. Entrar como instituição → criar utente.
3. Entrar como utente → jogar uma ronda → ver o relatório.
4. Com a sessão da instituição A, confirmar que não aparecem utentes da B (use 2 instituições).
5. Desativar a instituição → confirmar que utentes e instituição deixam de entrar.
