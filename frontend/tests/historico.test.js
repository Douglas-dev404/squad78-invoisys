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
const historico = await import('../src/utils/historico.js');
const servico = await import('../src/services/historico.service.js');
const { saveSession } = await import('../src/utils/session.js');

const AGORA = Date.parse('2026-11-30T15:00:00Z');
const horasAtras = (h) => new Date(AGORA - h * 3_600_000).toISOString();

const release = {
  chaveJira: 'REL-1',
  status: 'aguardando_revisao',
  execucoes: [
    { status: 'falhou', modeloLlm: 'gpt', erro: 'timeout', iniciadoEm: horasAtras(30), concluidoEm: horasAtras(29.9) },
    { status: 'concluida', modeloLlm: 'gpt', iniciadoEm: horasAtras(20), concluidoEm: horasAtras(19.9) },
  ],
  versoes: [
    {
      publico: 'cliente',
      status: 'aprovado',
      tituloExecutivo: 'Notas mais rápidas',
      revisadoPor: 'Ana',
      revisadoEm: horasAtras(5),
      itens: [
        { id: 'a', textoEditadoManualmente: 'novo', incluido: true },
        { id: 'b', textoEditadoManualmente: null, incluido: false, motivoExclusao: 'Duplicado' },
        { id: 'c', textoEditadoManualmente: 'outro', incluido: true },
      ],
    },
    { publico: 'suporte', status: 'reprovado', revisadoPor: 'Bia', revisadoEm: horasAtras(3), motivoReprovacao: 'Tom errado', itens: [] },
    { publico: 'interno', status: 'aguardando_revisao', itens: [{ id: 'd', textoEditadoManualmente: null, incluido: true }] },
  ],
};

const exportacao = {
  id: 'e1',
  chaveRelease: 'REL-1',
  tituloExecutivo: null,
  publico: 'cliente',
  formato: 'markdown',
  geradoPor: 'Ana',
  geradoEm: horasAtras(1),
};

test('admin vê todos os tipos derivados da Release', () => {
  const eventos = historico.eventosDaRelease(release, { isAdmin: true });
  const tipos = eventos.map((e) => e.tipo).sort();
  assert.deepEqual(tipos, ['aprovacao', 'edicao', 'exclusao', 'processamento', 'processamento', 'reprovacao']);

  const aprovacao = eventos.find((e) => e.tipo === 'aprovacao');
  assert.equal(aprovacao.usuario, 'Ana');
  assert.equal(aprovacao.publico, 'cliente');
  assert.equal(aprovacao.dataAproximada, false);

  assert.equal(eventos.find((e) => e.tipo === 'reprovacao').detalhe, 'Motivo: Tom errado');

  const edicao = eventos.find((e) => e.tipo === 'edicao');
  assert.equal(edicao.detalhe, '2 itens editados');
  assert.equal(edicao.dataAproximada, true);
  assert.equal(edicao.ocorridoEm, horasAtras(19.9), 'edição usa a última execução concluída como referência');

  assert.equal(eventos.find((e) => e.tipo === 'exclusao').detalhe, '1 item excluído: Duplicado');

  const falhou = eventos.find((e) => e.tipo === 'processamento' && e.falhou);
  assert.match(falhou.detalhe, /Falhou · gpt · timeout/);
});

test('sem admin, edição, exclusão e processamento nem são calculados', () => {
  const tipos = historico.eventosDaRelease(release, { isAdmin: false }).map((e) => e.tipo).sort();
  assert.deepEqual(tipos, ['aprovacao', 'reprovacao']);
  assert.deepEqual(historico.tiposVisiveis(false), ['envio', 'aprovacao', 'reprovacao']);
  assert.equal(historico.tiposVisiveis(true).length, 6);
});

test('filtrarEventos também esconde os tipos restritos de quem não é admin', () => {
  const eventos = historico.montarLinhaDoTempo({ exportacoes: [exportacao], releases: [release] }, { isAdmin: true });
  const opcoes = { agora: AGORA, isAdmin: false };
  const tipos = historico.filtrarEventos(eventos, { ...historico.FILTROS_INICIAIS, periodo: 'all' }, opcoes).map((e) => e.tipo);
  assert.deepEqual([...new Set(tipos)].sort(), ['aprovacao', 'envio', 'reprovacao']);
});

test('linha do tempo junta envios e ordena do mais recente para o mais antigo', () => {
  const eventos = historico.montarLinhaDoTempo({ exportacoes: [exportacao], releases: [release] }, { isAdmin: true });
  assert.equal(eventos[0].tipo, 'envio');
  assert.equal(eventos[0].detalhe, 'Exportado em Markdown');
  assert.equal(eventos[0].exportacaoId, 'e1', 'o envio guarda o id para abrir o conteúdo');
  assert.equal(eventos[0].titulo, 'Notas mais rápidas', 'título do envio vem da Release quando a exportação não traz');
  const tempos = eventos.map((e) => Date.parse(e.ocorridoEm));
  assert.deepEqual(tempos, [...tempos].sort((a, b) => b - a));
});

test('eventos sem data vão para o fim', () => {
  const ordenados = historico.ordenarEventos([
    { id: 'x', ocorridoEm: null },
    { id: 'y', ocorridoEm: horasAtras(2) },
  ]);
  assert.deepEqual(ordenados.map((e) => e.id), ['y', 'x']);
  assert.equal(historico.dataDoEvento({ ocorridoEm: null }), 'Data não registrada');
});

test('filtros: busca sem acento, período, ação e público', () => {
  const eventos = historico.montarLinhaDoTempo({ exportacoes: [exportacao], releases: [release] }, { isAdmin: true });
  const filtrar = (f) => historico.filtrarEventos(eventos, { ...historico.FILTROS_INICIAIS, periodo: 'all', ...f }, { agora: AGORA, isAdmin: true });

  assert.equal(filtrar({ busca: 'RAPIDAS' }).length, eventos.length);
  assert.equal(filtrar({ busca: 'nada' }).length, 0);
  const ultimoDia = filtrar({ periodo: '1' });
  assert.equal(ultimoDia.length, eventos.length - 1, 'só a execução de 30 h atrás fica de fora');
  assert.ok(!ultimoDia.some((e) => e.falhou));
  assert.deepEqual(filtrar({ tipo: 'reprovacao' }).map((e) => e.publico), ['suporte']);
  assert.ok(filtrar({ publico: 'cliente' }).every((e) => e.publico === 'cliente'));
});

test('contarPorTipo só conta os tipos visíveis', () => {
  const eventos = historico.montarLinhaDoTempo({ exportacoes: [exportacao], releases: [release] }, { isAdmin: true });
  assert.deepEqual(historico.contarPorTipo(eventos, false), { envio: 1, aprovacao: 1, reprovacao: 1 });
  assert.equal(historico.contarPorTipo(eventos, true).processamento, 2);
});

test('CSV usa ";", escapa aspas e neutraliza fórmulas', () => {
  const csv = historico.eventosParaCsv([
    { tipo: 'reprovacao', chaveRelease: 'REL-1', titulo: 'Diz "oi"; tchau', publico: 'suporte', usuario: '=HYPERLINK()', ocorridoEm: horasAtras(1), detalhe: 'x' },
  ]);
  const [cabecalho, linha] = csv.split('\r\n');
  assert.equal(cabecalho, 'Data e hora;Ação;Release;Título;Público;Responsável;Detalhe');
  assert.match(linha, /;Reprovação;REL-1;"Diz ""oi""; tchau";Suporte;'=HYPERLINK\(\);x$/);
});

let fetchOriginal;
beforeEach(() => {
  fetchOriginal = globalThis.fetch;
  globalThis.localStorage = new Map();
  globalThis.localStorage.getItem = (k) => globalThis.localStorage.get(k) ?? null;
  globalThis.localStorage.setItem = (k, v) => globalThis.localStorage.set(k, v);
  globalThis.localStorage.removeItem = (k) => globalThis.localStorage.delete(k);
  saveSession({ token: 't', expiraEm: new Date(Date.now() + 3_600_000).toISOString(), usuario: { id: 1 } });
});
afterEach(() => {
  globalThis.fetch = fetchOriginal;
});

const json = (corpo, status = 200) => new Response(JSON.stringify(corpo), { status, headers: { 'Content-Type': 'application/json' } });

test('carregarFontesDoHistorico pagina exportações e reporta Release que falhou', async () => {
  const pedidos = [];
  globalThis.fetch = async (url) => {
    const caminho = new URL(url).pathname + new URL(url).search;
    pedidos.push(caminho);
    if (caminho.startsWith('/api/v1/exportacoes')) {
      const pagina = Number(new URL(url).searchParams.get('pagina'));
      const itens = pagina === 1 ? Array.from({ length: 100 }, (_, i) => ({ id: `e${i}` })) : [{ id: 'ultima' }];
      return json({ itens, total: 101, pagina, tamanho: 100 });
    }
    if (caminho === '/api/v1/releases') {
      return json([
        { chaveJira: 'OK', criadoEm: horasAtras(1) },
        { chaveJira: 'QUEBRADA', criadoEm: horasAtras(2) },
      ]);
    }
    if (caminho === '/api/v1/releases/OK') return json({ chaveJira: 'OK', versoes: [], execucoes: [] });
    return json({ detail: 'erro' }, 500);
  };

  const fontes = await servico.carregarFontesDoHistorico();
  assert.equal(fontes.exportacoes.length, 101);
  assert.deepEqual(fontes.releases.map((r) => r.chaveJira), ['OK']);
  assert.deepEqual(fontes.falhas, { exportacoes: false, listaReleases: false, releases: ['QUEBRADA'] });
  assert.equal(pedidos.filter((p) => p.startsWith('/api/v1/exportacoes')).length, 2);
});

test('carregarFontesDoHistorico só lança quando as duas fontes falham', async () => {
  globalThis.fetch = async () => json({ detail: 'fora do ar' }, 500);
  await assert.rejects(servico.carregarFontesDoHistorico(), /fora do ar/);
});
