# Frontend — InvoiSys

Interface web onde o revisor vai **ver, editar, aprovar e exportar** os comunicados
gerados pela IA. Stack: **React 19 + Vite 8 + Tailwind CSS 3**, lint com **oxlint**.

> **Estado atual:** telas de **login**, **recuperação de senha** e **confirmação de
> envio**, ainda sem integração com o backend (serviços com mock e latência simulada).
> A **tela de revisão**, requisito obrigatório do enunciado, ainda não existe (ver
> [roadmap](#o-que-falta-até-a-entrega)).

```bash
npm ci
npm run dev       # http://localhost:5173
npm run lint      # oxlint (o CI roda)
npm run build     # build de produção (o CI roda)
```

Configuração: copie `.env.example` → `.env`.

| Variável | Padrão | Para quê |
|---|---|---|
| `VITE_API_BASE_URL` | `http://localhost:8080/api/v1` | base de todas as chamadas à API |

---

## Arquitetura em camadas

O front segue uma separação estrita, para que trocar mock por API real mexa em **um
arquivo por domínio**:

```
pages/  ──►  hooks/  ──►  services/  ──►  config/api.config.js ──► backend
  │            │              └── hoje: data/*.mock.js (latência simulada)
  └──► components/ (visuais, sem estado de servidor)
```

| Camada | Pasta | Responsabilidade | Exemplo |
|---|---|---|---|
| **Página** | [`src/pages/`](src/pages/) | Orquestra hooks + componentes + validação de formulário. Uma por tela | `LoginPage` usa `useAuth`, `useHeroHighlights`, `validateLoginForm` |
| **Hook** | [`src/hooks/`](src/hooks/) | Estado de servidor: expõe `{ data, loading, error, ...ações }` | `useAuth` → `{ user, loading, error, login, logout, clearError }` |
| **Serviço** | [`src/services/`](src/services/) | Única camada que "fala com a API". **Assinaturas já definitivas**; o corpo hoje é mock, com o `fetch` real comentado como `TODO` | `auth.service.js`: `login`, `requestPasswordReset`, `resendPasswordReset`, `logout`, `getCurrentUser` |
| **Config** | [`src/config/api.config.js`](src/config/api.config.js) | `API_BASE_URL`, timeout e mapa `ENDPOINTS` | `ENDPOINTS.AUTH.LOGIN` |
| **Componente** | [`src/components/`](src/components/) | Visual e reutilizável, sem chamada de rede | `Button`, `InputField`, `Alert`, `LoginForm`, `HeroSection` |
| **Mock** | [`src/data/`](src/data/) | Formato de resposta que o backend deve devolver | `auth.mock.js`, `branding.mock.js` |
| **Utils** | [`src/utils/`](src/utils/) | Constantes de UI (`UI_STRINGS`) e validadores | `isValidEmail`, `validateLoginForm` |

### Fluxo de telas atual

```
LoginPage ──"Esqueci minha senha"──► ForgotPasswordPage ──enviar──► EmailConfirmationPage
    ▲                                        │                              │
    └────────────── voltar ──────────────────┴──────────── voltar ──────────┘
```

Navegação hoje é por estado local em [`App.jsx`](src/App.jsx) (`currentScreen`); há
`TODO` para trocar por `react-router-dom`.

### Contrato que o front já espera do backend

| Endpoint (em `api.config.js`) | Usado por | Existe no backend? |
|---|---|---|
| `POST /auth/login` → `{ user, token }` | `auth.service.login` | ❌ Fase 3 |
| `GET /auth/me` | `getCurrentUser` | ❌ Fase 3 |
| `POST /auth/logout` | `logout` | ❌ Fase 3 |
| `POST /auth/forgot-password` → `{ message, expiresInMinutes }` | `requestPasswordReset` | ❌ Fase 3 |
| `POST /auth/resend-forgot-password` | `resendPasswordReset` | ❌ Fase 3 |
| `GET /branding/highlights` | `branding.service.getHeroHighlights` | ❌ entidade + repository prontos, falta endpoint |

O formato exato esperado está nos mocks de [`src/data/`](src/data/).

---

## O que falta até a entrega

| # | Item | Depende de |
|---|---|---|
| 1 | **CORS** no backend (sem isso o browser bloqueia `:5173` → `:8080`) | backend, Fase 3 |
| 2 | Trocar mocks de `auth.service`/`branding.service` por `fetch` real; guardar token (preferir cookie HttpOnly) | endpoints `/auth/*`, `/branding/highlights` |
| 3 | `react-router-dom` + rota protegida | — |
| 4 | **Lista de Releases** (`GET /releases`) + botão "processar" (`POST /releases/{chave}/processar`) | #21 |
| 5 | **Tela de revisão**: versão por público, itens agrupados por categoria, edição inline (`TextoFinal`), excluir/reincluir com motivo, aprovar/reprovar (motivo obrigatório)/reabrir | #22, #23 |
| 6 | Exportar Markdown (download/preview) | #24 |
| 7 | Dashboard e gestão de usuários (em desenvolvimento) | — |
| 8 | Histórico de envios (em desenvolvimento) | #24 |
| 9 | Testes (Vitest + Testing Library; Playwright no fluxo de revisão) | — |

### Convenções para telas novas

- Toda chamada de rede num `*.service.js`, com o endpoint em `api.config.js`.
- Todo estado de servidor num hook `use*` que expõe `data/loading/error`.
- Toda tela trata os quatro estados: **carregando, erro (com "tentar novamente"), vazio,
  sucesso**.
- Textos de UI em `UI_STRINGS`, não literais espalhados.
- Categorias e status chegam da API como `snake_case` (`nova_funcionalidade`,
  `aguardando_revisao`). Mapeie para rótulo de exibição num lugar só.

## Como chamar a API

Novos serviços usam `api` de `src/services/http.js`. Passe caminhos relativos à base
`VITE_API_BASE_URL`, começando com `/` (não passe os valores absolutos de `ENDPOINTS`).
Não chame `fetch` em telas: o cliente centraliza JSON, token, timeout e ProblemDetails.
A integração dos serviços e telas que ainda usam mocks fica nas respectivas issues.

```js
import { api } from './services/http.js';

const releases = await api.get('/releases');
```

```js
import { api, ApiError } from './services/http.js';

try {
  const releases = await api.get('/releases?status=aguardando_revisao');
  setReleases(releases);
} catch (err) {
  if (err instanceof ApiError) {
    setErro(err.detail);
    setErrosPorCampo(err.errors);
  } else {
    throw err;
  }
}
```

`api.post(path, body, opts)`, `api.patch(path, body, opts)` e
`api.delete(path, opts)` seguem o mesmo tratamento. Resposta 204 retorna `null`.
As opções são `{ auth: true, timeoutMs: API_TIMEOUT_MS, signal }` por padrão.
Use `{ auth: false }` no login e na recuperação de senha. Cancelamento pelo `signal`
propaga o motivo original; timeout e falha de rede geram `ApiError` com status 0.

A sessão é gravada por `saveSession({ token, expiraEm, usuario })`, de
`src/utils/session.js`, na chave `invoisys.session`. `expiraEm` é uma data ISO;
`getSession()` descarta sessões expiradas e `clearSession()` remove a sessão.
Falhas de acesso ao localStorage são toleradas. Em 401 autenticado o cliente limpa a
sessão e emite `invoisys:unauthorized`; o roteamento trata a navegação para login.
A aprovação humana continua obrigatória no backend antes de qualquer exportação.

Testes do cliente e da sessão (sem dependências novas): `node --test tests/*.test.js`.

## Roteamento (F-02)

BrowserRouter mantém URLs, voltar/avançar e links diretos. Rotas protegidas consultam a sessão da F-01; /usuarios e /usuarios/novo exigem papel admin e mostram Sem permissão para os demais. O controle definitivo de autorização permanece na API. As rotas de Releases e redefinição reservam espaço para F-04/F-06 e F-13. O servidor estático deve servir index.html para rotas da SPA; public/_redirects registra a regra para a configuração do Render (B-03).

## Autenticação real (F-03)

AuthProvider restaura a sessão por GET /auth/me antes de mostrar rotas, mantém o token Bearer da F-01 e encerra a sessão no logout, 401, expiração ou remoção em outra aba. Falha de rede na restauração oferece nova tentativa sem autorizar telas privadas. Login traduz usuario para o formato visual, envia senha e trata 401, 422 por campo e 429. Recuperação usa respostas uniformes, mensagem e validade retornadas pela API. Não há credenciais fixas no frontend. Perfil e barra superior mostram a identidade autenticada.

Dependências para integração: PR #93 (HTTP), F-02 (rotas), PR #97 (login/me/logout) e PR #58 (recuperação). Os dois PRs de autenticação ainda precisam ser integrados pelo responsável no backend.

O mock de identidade continua apenas porque profile.mock.js ainda o importa. As credenciais, o token e a resposta de recuperação simulados foram removidos. Os erros por campo aceitam camelCase e PascalCase, como retornado pelo PR #97 atual. Os módulos de dashboard, histórico e administração mantêm seus dados simulados até as respectivas issues; o perfil autenticado usa /auth/me.

## Destaques do login (F-05)

GET /branding/highlights é público e usa o cliente HTTP da F-01 sem Bearer. O service converte titulo/descricao/icone em title/description/icon. Falha da API retorna os destaques locais sem alerta visual; o motivo é registrado por console.warn. Lista vazia do servidor é respeitada. O hook cancela atualizações de componentes desmontados e inicializa o estado de carregamento. getBrandInfo e MOCK_BRAND_INFO foram removidos após busca de referências. A integração com banco depende do PR #94 (B-04).

## Ações da revisão (F-07, F-08, F-09) — prontas para a tela de detalhe (F-06)

Não há página nem rota nesta entrega: as peças abaixo são montadas pela tela de detalhe da Release (#69).

| Peça | Arquivo | O que faz |
|---|---|---|
| Regras | [`utils/revisao.js`](src/utils/revisao.js) | `acoesDaVersao(versao, statusRelease)` diz o que o status permite (espelha o domínio, a UI nunca oferece um 409). `substituirItem`, `nomeArquivoExportacao(chave, publico, formato)`, `erroDoCampo` |
| Services | [`services/releases.service.js`](src/services/releases.service.js) | `editarItem`, `excluirItem`, `reincluirItem`, `aprovarVersao`, `reprovarVersao`, `reabrirVersao`, `exportarComunicado` |
| Item (F-07) | `useRevisaoItem` + [`ItemRevisavel`](src/components/ItemRevisavel/ItemRevisavel.jsx) | Editar (textarea, contador, Esc cancela, Ctrl+Enter salva), excluir com motivo opcional, reincluir. `salvando`/`erro` por item; o item devolvido pela API substitui o da lista, sem novo GET |
| Versão (F-08) | `useRevisaoVersao` + [`BarraRevisao`](src/components/BarraRevisao/BarraRevisao.jsx) | Aprovar, reprovar (motivo obrigatório), reabrir e reprocessar com confirmação; chama `recarregar()` depois de cada sucesso |
| Exportação (F-09) | `useExportacao` + [`ExportacaoModal`](src/components/ExportacaoModal/ExportacaoModal.jsx) | Aberto pela `BarraRevisao` quando a versão está aprovada; abrir já gera o Markdown. O seletor Markdown/HTML exporta de novo e só fica no formato novo quando a API responde: se falhar, volta ao formato da prévia mostrada, com o erro, e dá para tentar outra vez. Prévia em texto puro (Markdown) ou `<iframe sandbox>` (HTML), Copiar, Baixar `<chave>-<publico>.md` ou `.html` (UTF-8) |

| Status da versão | Barra mostra | Itens editáveis |
|---|---|---|
| `aguardando_revisao` | Aprovar (desabilitado sem item incluído), Reprovar, Reprocessar com IA | sim |
| `aprovado` | Reabrir, Exportar Markdown | não ("Reabra para editar") |
| `reprovado` | Reprocessar com IA (reprovar → reprocessar; a API recusa reabrir) | não (o reprocessamento apagaria as edições) |

Como a tela de detalhe usa:

```jsx
const { release, recarregar } = useRelease(chave);               // F-06
const [itens, setItens] = useState(versao.itens);
const revisaoItem = useRevisaoItem({ chave, onItemAtualizado: (i) => setItens((l) => substituirItem(l, i)) });
const acoes = acoesDaVersao(versao, release.status);

<BarraRevisao chave={chave} versao={versao} statusRelease={release.status} recarregar={recarregar} />
{itens.map((item) => (
  <ItemRevisavel key={item.id} item={item} podeEditar={acoes.editarItens} revisao={revisaoItem}>
    {/* conteúdo do card: textoFinal, selo "Editado", riscado se excluído, chips das origens */}
  </ItemRevisavel>
))}
```

## Destinatários (F-18, #147)

Tela `/destinatarios` (item **Destinatários** do menu), para qualquer usuário logado: a API não
restringe a admin, porque quem envia a Release também mantém a lista.

| Peça | Arquivo | O que faz |
|---|---|---|
| Service | [`services/destinatarios.service.js`](src/services/destinatarios.service.js) | `listarDestinatarios({ publico, incluirInativos })`, `cadastrarDestinatario`, `alterarDestinatario` (PUT), `desativarDestinatario`, `reativarDestinatario` |
| Regras | [`utils/destinatarios.js`](src/utils/destinatarios.js) | `lerFiltrosDestinatarios` (URL), `validarDestinatario` (mesmas regras do validator da API), textos da tela |
| Estado | [`hooks/useDestinatarios.js`](src/hooks/useDestinatarios.js) | filtros na URL (`?publico=cliente&inativos=1`), lista, `salvar`, `mudarSituacao`; recarrega depois de cada ação |
| Tela | [`DestinatariosPage`](src/pages/DestinatariosPage/DestinatariosPage.jsx) + [`DestinatarioModal`](src/components/DestinatarioModal/DestinatarioModal.jsx) | tabela (nome, e-mail, público, situação), filtro por público, "Mostrar inativos", modal de novo/editar, desativar com confirmação. 409 (e-mail já no público) e `errors.<campo>` aparecem embaixo do campo |

## Clientes (conferência)

Telas `/clientes` e `/clientes/:id` (item **Clientes** do menu), só leitura: o cadastro continua em
`/destinatarios`. Os cards ficam em duas seções, **Clientes** (público `cliente`) e **Comunicação
interna** (`comercial`, `suporte`, `interno`). O detalhe mostra os dados do destinatário e as Releases
relacionadas, com o status **Pendente**, **Aprovada**, **Enviada** ou **Reprovada**.

| Peça | Arquivo | O que faz |
|---|---|---|
| Regras | [`utils/clientes.js`](src/utils/clientes.js) | `separarPorSecao`, `filtrarDestinatarios` (busca por nome/e-mail, inativos), `releasesDoDestinatario` (status da relação), `contarPorStatus` |
| Service | [`services/clientes.service.js`](src/services/clientes.service.js) | `carregarRelacoesDoPublico(publico)`: detalhe das 30 Releases mais recentes e das 50 últimas exportações do público (com `envios`), 4 chamadas por vez; falha parcial volta em `falhas` |
| Estado | [`hooks/useClientes.js`](src/hooks/useClientes.js), [`hooks/useCliente.js`](src/hooks/useCliente.js) | lista com inativos; detalhe achado na lista (não há `GET /destinatarios/{id}`) e Releases carregadas depois |
| Telas | [`ClientesPage`](src/pages/ClientesPage/ClientesPage.jsx), [`ClienteDetalhePage`](src/pages/ClienteDetalhePage/ClienteDetalhePage.jsx) | cards com busca e "Mostrar inativos"; detalhe com informações, chips por status que filtram e link para cada Release |

A relação vem da versão do público do destinatário: **Enviada** se alguma exportação da Release tem
envio `enviado` para ele; senão o status da versão (`aprovado` → Aprovada, com aviso se o último envio
falhou; `reprovado` → Reprovada; `aguardando_revisao` → Pendente). Release `pendente`/`processando`
sem versão também conta como Pendente; a que falhou sem gerar a versão fica de fora.

## Enviar por e-mail (F-19, #148)

Na tela da Release, a `BarraRevisao` mostra **Enviar por e-mail** ao lado de Exportar. Com a versão
aguardando revisão o botão fica desabilitado ("Aprove a versão antes de enviar."); reprovada, some.

| Peça | Arquivo | O que faz |
|---|---|---|
| Service | [`services/exportacoes.service.js`](src/services/exportacoes.service.js) | `enviarRelease(chave, { publico, destinatarioIds })` → `POST /releases/{chave}/enviar` |
| Modal | [`EnvioEmailModal`](src/components/EnvioEmailModal/EnvioEmailModal.jsx) | lista só os destinatários **ativos do público da versão** (checkbox + "Selecionar todos"); lista vazia leva a `/destinatarios?publico=<publico>`; mostra o assunto (título executivo); confirmação; durante o envio não fecha; resultado por destinatário e **"Tentar de novo para os que falharam"** (reenvia só esses ids) |
| Histórico | [`ExportacaoModal`](src/components/ExportacaoModal/ExportacaoModal.jsx) | "Ver conteúdo" de uma exportação enviada mostra **Enviado para** com nome, e-mail e status (`ListaDeEnvios`) |
| Regras | [`utils/destinatarios.js`](src/utils/destinatarios.js) | `resumirEnvio(envios)` separa enviados de falhas e devolve os ids que falharam |

A prévia do HTML que vai no e-mail é a mesma do botão **Exportar** (formato HTML).
