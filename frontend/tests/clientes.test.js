import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

registerHooks({
  load(url, context, nextLoad) {
    const result = nextLoad(url, context);
    return url.endsWith('/config/api.config.js')
      ? { ...result, source: String(result.source).replace('import.meta.env.VITE_API_BASE_URL', 'undefined') }
      : result;
  },
});
const clientes = await import('../src/utils/clientes.js');
const { carregarRelacoesDoPublico, comLimite } = await import('../src/services/clientes.service.js');
const { saveSession } = await import('../src/utils/session.js');
const originalFetch = globalThis.fetch;

const ana = { id: 'd1', nome: 'Ana', email: 'ana@cliente.com', publico: 'cliente', ativo: true };

const release = (chaveJira, status, versoes, criadoEm = '2026-11-01T10:00:00Z') => ({ chaveJira, status, versoes, criadoEm });

test('separarPorSecao: cliente numa seção; comercial, suporte e interno na comunicação interna', () => {
  const secoes = clientes.separarPorSecao([
    { id: 1, nome: 'Zeca', publico: 'cliente' },
    { id: 2, nome: 'Bia', publico: 'suporte' },
    { id: 3, nome: 'Ana', publico: 'cliente' },
    { id: 4, nome: 'Caio', publico: 'interno' },
    { id: 5, nome: 'Duda', publico: 'comercial' },
  ]);
  assert.deepEqual(secoes.clientes.map((d) => d.nome), ['Ana', 'Zeca']);
  assert.deepEqual(secoes.interna.map((d) => d.nome), ['Bia', 'Caio', 'Duda']);
});

test('filtrarDestinatarios: esconde inativos e busca por nome ou e-mail sem acento', () => {
  const lista = [
    { nome: 'João Café', email: 'joao@x.com', ativo: true },
    { nome: 'Maria', email: 'maria@empresa.com', ativo: false },
  ];
  assert.equal(clientes.filtrarDestinatarios(lista).length, 1);
  assert.equal(clientes.filtrarDestinatarios(lista, { inativos: true }).length, 2);
  assert.equal(clientes.filtrarDestinatarios(lista, { busca: 'cafe' })[0].nome, 'João Café');
  assert.equal(clientes.filtrarDestinatarios(lista, { busca: 'EMPRESA', inativos: true })[0].nome, 'Maria');
});

test('releasesDoDestinatario: aplica os quatro status pela versão do público', () => {
  const releases = [
    release('R-ENV', 'aprovado', [{ publico: 'cliente', status: 'aprovado', tituloExecutivo: 'Enviada', revisadoEm: '2026-11-10T10:00:00Z' }]),
    release('R-APR', 'aprovado', [{ publico: 'cliente', status: 'aprovado', revisadoPor: 'Bruno', revisadoEm: '2026-11-09T10:00:00Z' }]),
    release('R-REP', 'aguardando_revisao', [{ publico: 'cliente', status: 'reprovado', motivoReprovacao: 'Tom errado', revisadoEm: '2026-11-08T10:00:00Z' }]),
    release('R-PEN', 'aguardando_revisao', [{ publico: 'cliente', status: 'aguardando_revisao' }], '2026-11-07T10:00:00Z'),
    release('R-NOVA', 'pendente', [], '2026-11-06T10:00:00Z'),
    release('R-FALHOU', 'falhou', []),
    release('R-OUTRO', 'aprovado', [{ publico: 'suporte', status: 'aprovado' }]),
  ];
  const exportacoes = [
    { id: 'e1', chaveRelease: 'R-ENV', publico: 'cliente', geradoPor: 'Ana', geradoEm: '2026-11-11T10:00:00Z', envios: [{ destinatarioId: 'd1', status: 'enviado' }] },
    { id: 'e2', chaveRelease: 'R-APR', publico: 'cliente', geradoEm: '2026-11-10T09:00:00Z', envios: [{ destinatarioId: 'd1', status: 'falhou', erro: 'Caixa cheia' }] },
    { id: 'e3', chaveRelease: 'R-APR', publico: 'cliente', geradoEm: '2026-11-10T08:00:00Z', envios: [{ destinatarioId: 'outro', status: 'enviado' }] },
  ];

  const relacoes = clientes.releasesDoDestinatario(ana, releases, exportacoes);
  const porChave = Object.fromEntries(relacoes.map((r) => [r.chaveRelease, r]));

  assert.deepEqual(relacoes.map((r) => r.chaveRelease), ['R-ENV', 'R-APR', 'R-REP', 'R-PEN', 'R-NOVA']);
  assert.equal(porChave['R-ENV'].status, 'enviada');
  assert.equal(porChave['R-ENV'].data, '2026-11-11T10:00:00Z');
  assert.equal(porChave['R-APR'].status, 'aprovada', 'envio para outra pessoa não conta');
  assert.equal(porChave['R-APR'].detalhe, 'Último envio falhou: Caixa cheia');
  assert.equal(porChave['R-APR'].envioFalhou, true);
  assert.equal(porChave['R-REP'].status, 'reprovada');
  assert.equal(porChave['R-REP'].detalhe, 'Motivo: Tom errado');
  assert.equal(porChave['R-PEN'].status, 'pendente');
  assert.equal(porChave['R-NOVA'].detalhe, 'Ainda não processada');
  assert.ok(!porChave['R-FALHOU'] && !porChave['R-OUTRO']);

  assert.deepEqual(clientes.contarPorStatus(relacoes), { pendente: 2, aprovada: 1, enviada: 1, reprovada: 1 });
});

test('releasesDoDestinatario: exportação de outro público não marca como enviada', () => {
  const relacoes = clientes.releasesDoDestinatario(
    ana,
    [release('R1', 'aprovado', [{ publico: 'cliente', status: 'aprovado' }])],
    [{ id: 'x', chaveRelease: 'R1', publico: 'suporte', envios: [{ destinatarioId: 'd1', status: 'enviado' }] }],
  );
  assert.equal(relacoes[0].status, 'aprovada');
});

test('comLimite nunca passa do limite de chamadas simultâneas', async () => {
  let emAndamento = 0;
  let pico = 0;
  const resultados = await comLimite([1, 2, 3, 4, 5, 6, 7], 3, async (n) => {
    emAndamento += 1;
    pico = Math.max(pico, emAndamento);
    await new Promise((r) => setTimeout(r, 5));
    emAndamento -= 1;
    if (n === 4) throw new Error('falhou');
    return n * 2;
  });
  assert.equal(pico, 3);
  assert.equal(resultados[3].status, 'rejected');
  assert.equal(resultados[6].value, 14);
});

beforeEach(() => {
  const storage = new Map();
  globalThis.localStorage = {
    getItem: (key) => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
    removeItem: (key) => storage.delete(key),
  };
  saveSession({ token: 't', expiraEm: new Date(Date.now() + 3_600_000).toISOString(), usuario: { id: 1 } });
});

afterEach(() => {
  globalThis.fetch = originalFetch;
});

const json = (corpo, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { 'Content-Type': 'application/json' } });

test('carregarRelacoesDoPublico: filtra exportações pelo público e reporta o que falhou', async () => {
  const pedidos = [];
  globalThis.fetch = async (url) => {
    const { pathname, search } = new URL(url);
    pedidos.push(pathname + search);
    if (pathname === '/api/v1/releases') return json([{ chaveJira: 'OK', criadoEm: '2026-11-02T00:00:00Z' }, { chaveJira: 'RUIM', criadoEm: '2026-11-01T00:00:00Z' }]);
    if (pathname === '/api/v1/releases/OK') return json({ chaveJira: 'OK', status: 'aprovado', versoes: [] });
    if (pathname === '/api/v1/exportacoes') return json({ itens: [{ id: 'e1', chaveRelease: 'OK', publico: 'cliente' }, { id: 'e2' }], total: 2 });
    if (pathname === '/api/v1/exportacoes/e1') return json({ id: 'e1', envios: [{ destinatarioId: 'd1', status: 'enviado' }] });
    return json({ detail: 'erro' }, 500);
  };

  const fontes = await carregarRelacoesDoPublico('cliente');
  assert.ok(pedidos.some((p) => p.startsWith('/api/v1/exportacoes?') && p.includes('publico=cliente')));
  assert.equal(fontes.releases[0].criadoEm, '2026-11-02T00:00:00Z', 'criadoEm da lista entra no detalhe');
  assert.deepEqual(fontes.falhas, { listaReleases: false, releases: ['RUIM'], exportacoes: false, envios: 1 });
  assert.equal(fontes.exportacoes[0].chaveRelease, 'OK');
  assert.equal(fontes.exportacoes[0].envios[0].status, 'enviado');
});

test('carregarRelacoesDoPublico: só lança quando as duas fontes falham', async () => {
  globalThis.fetch = async () => json({ detail: 'fora do ar' }, 500);
  await assert.rejects(carregarRelacoesDoPublico('cliente'), /fora do ar/);
});
