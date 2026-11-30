// Linha do tempo das ações do sistema montada a partir da API atual, sem React.
// A API só tem histórico próprio para exportações (GET /exportacoes); o resto sai do detalhe da Release:
// execuções do pipeline, última decisão de cada versão e itens editados/excluídos (estes sem data nem autor).
// Quando o backend expuser GET /releases/{chave}/historico, só este adaptador precisa mudar.

import { PUBLICO_LABEL } from './revisao.js';
import { formatarData } from './releases.js';

export const TIPOS_EVENTO = {
  envio: {
    label: 'Envio',
    icon: 'send',
    className: 'bg-blue-100 text-blue-800',
    somenteAdmin: false,
  },
  aprovacao: {
    label: 'Aprovação',
    icon: 'check_circle',
    className: 'bg-green-100 text-green-800',
    somenteAdmin: false,
  },
  reprovacao: {
    label: 'Reprovação',
    icon: 'cancel',
    className: 'bg-error-container text-on-error-container',
    somenteAdmin: false,
  },
  edicao: {
    label: 'Edição',
    icon: 'edit',
    className: 'bg-amber-100 text-amber-800',
    somenteAdmin: true,
  },
  exclusao: {
    label: 'Exclusão de item',
    icon: 'remove_circle',
    className: 'bg-surface-container-high text-on-surface-variant',
    somenteAdmin: true,
  },
  processamento: {
    label: 'Processamento',
    icon: 'smart_toy',
    className: 'bg-secondary-container text-on-secondary-container',
    somenteAdmin: true,
  },
};

const ORDEM_TIPOS = ['envio', 'aprovacao', 'reprovacao', 'edicao', 'exclusao', 'processamento'];

const FORMATO_LABEL = { markdown: 'Markdown', html: 'HTML', pdf: 'PDF' };

const EXECUCAO_LABEL = { iniciada: 'Em andamento', concluida: 'Concluída', falhou: 'Falhou' };

/** Tipos que o perfil enxerga, na ordem de exibição. Edição, exclusão e processamento são só do admin. */
export const tiposVisiveis = (isAdmin) =>
  ORDEM_TIPOS.filter((tipo) => isAdmin || !TIPOS_EVENTO[tipo].somenteAdmin);

export function normalizar(valor) {
  return String(valor ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLocaleLowerCase('pt-BR');
}

const plural = (n, singular, pluralTexto) => `${n} ${n === 1 ? singular : pluralTexto}`;

const tempo = (iso) => {
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : null;
};

/** Exportações (GET /exportacoes) viram eventos de envio do comunicado. */
export function eventosDeExportacoes(exportacoes = []) {
  return exportacoes.map((exportacao) => ({
    id: `envio-${exportacao.id}`,
    tipo: 'envio',
    exportacaoId: exportacao.id,
    chaveRelease: exportacao.chaveRelease,
    titulo: exportacao.tituloExecutivo ?? null,
    publico: exportacao.publico ?? null,
    usuario: exportacao.geradoPor ?? null,
    ocorridoEm: exportacao.geradoEm ?? null,
    dataAproximada: false,
    detalhe: `Exportado em ${FORMATO_LABEL[exportacao.formato] ?? exportacao.formato ?? '—'}`,
  }));
}

/**
 * Reprocessar substitui o texto gerado (e as edições), então tudo que foi editado ou excluído
 * aconteceu depois da última execução concluída. É a melhor data que a API permite.
 */
function referenciaDaRevisao(execucoes = []) {
  const datas = execucoes
    .filter((execucao) => execucao.status === 'concluida')
    .map((execucao) => execucao.concluidoEm ?? execucao.iniciadoEm)
    .filter((iso) => tempo(iso) !== null)
    .sort((a, b) => tempo(b) - tempo(a));
  return datas[0] ?? null;
}

/**
 * Eventos derivados do detalhe de uma Release (GET /releases/{chave}).
 * @param {Object} release
 * @param {{ isAdmin?: boolean }} [opcoes] sem admin, nem calcula edição, exclusão e processamento
 */
export function eventosDaRelease(release, { isAdmin = false } = {}) {
  if (!release?.chaveJira) return [];
  const chave = release.chaveJira;
  const versoes = release.versoes ?? [];
  const execucoes = release.execucoes ?? [];
  const tituloRelease = versoes.find((versao) => versao.tituloExecutivo)?.tituloExecutivo ?? null;
  const referencia = referenciaDaRevisao(execucoes);
  const eventos = [];

  if (isAdmin) {
    for (const execucao of execucoes) {
      const status = EXECUCAO_LABEL[execucao.status] ?? execucao.status;
      const partes = [status, execucao.modeloLlm, execucao.erro].filter(Boolean);
      eventos.push({
        id: `processamento-${chave}-${execucao.iniciadoEm}`,
        tipo: 'processamento',
        chaveRelease: chave,
        titulo: tituloRelease,
        publico: null,
        usuario: null,
        ocorridoEm: execucao.iniciadoEm ?? null,
        dataAproximada: false,
        falhou: execucao.status === 'falhou',
        detalhe: partes.join(' · '),
      });
    }
  }

  for (const versao of versoes) {
    const titulo = versao.tituloExecutivo ?? tituloRelease;
    const base = { chaveRelease: chave, titulo, publico: versao.publico ?? null };

    if (versao.status === 'aprovado' || versao.status === 'reprovado') {
      const aprovado = versao.status === 'aprovado';
      const temData = tempo(versao.revisadoEm) !== null;
      eventos.push({
        ...base,
        id: `${aprovado ? 'aprovacao' : 'reprovacao'}-${chave}-${versao.publico}`,
        tipo: aprovado ? 'aprovacao' : 'reprovacao',
        usuario: versao.revisadoPor ?? null,
        ocorridoEm: temData ? versao.revisadoEm : referencia,
        dataAproximada: !temData,
        detalhe: aprovado ? 'Versão aprovada' : `Motivo: ${versao.motivoReprovacao?.trim() || 'não informado'}`,
      });
    }

    if (!isAdmin) continue;
    const itens = versao.itens ?? [];

    const editados = itens.filter((item) => item.textoEditadoManualmente != null);
    if (editados.length > 0) {
      eventos.push({
        ...base,
        id: `edicao-${chave}-${versao.publico}`,
        tipo: 'edicao',
        usuario: null,
        ocorridoEm: referencia,
        dataAproximada: true,
        quantidade: editados.length,
        detalhe: plural(editados.length, 'item editado', 'itens editados'),
      });
    }

    const excluidos = itens.filter((item) => item.incluido === false);
    if (excluidos.length > 0) {
      const motivos = [...new Set(excluidos.map((item) => item.motivoExclusao?.trim()).filter(Boolean))];
      eventos.push({
        ...base,
        id: `exclusao-${chave}-${versao.publico}`,
        tipo: 'exclusao',
        usuario: null,
        ocorridoEm: referencia,
        dataAproximada: true,
        quantidade: excluidos.length,
        detalhe: [plural(excluidos.length, 'item excluído', 'itens excluídos'), motivos.join('; ')]
          .filter(Boolean)
          .join(': '),
      });
    }
  }

  return eventos;
}

/** Mais recente primeiro; eventos sem data vão para o fim. */
export function ordenarEventos(eventos) {
  return [...eventos].sort((a, b) => {
    const ta = tempo(a.ocorridoEm);
    const tb = tempo(b.ocorridoEm);
    if (ta === null && tb === null) return 0;
    if (ta === null) return 1;
    if (tb === null) return -1;
    return tb - ta;
  });
}

/**
 * Junta exportações e Releases numa linha do tempo só.
 * @param {{ exportacoes?: Array, releases?: Array }} fontes
 * @param {{ isAdmin?: boolean }} [opcoes]
 */
export function montarLinhaDoTempo({ exportacoes = [], releases = [] } = {}, { isAdmin = false } = {}) {
  const titulos = new Map(
    releases
      .map((release) => [release.chaveJira, release.versoes?.find((v) => v.tituloExecutivo)?.tituloExecutivo])
      .filter(([, titulo]) => titulo),
  );
  const envios = eventosDeExportacoes(exportacoes).map((evento) => ({
    ...evento,
    titulo: evento.titulo ?? titulos.get(evento.chaveRelease) ?? null,
  }));
  const daReleases = releases.flatMap((release) => eventosDaRelease(release, { isAdmin }));
  return ordenarEventos([...envios, ...daReleases]);
}

export const FILTROS_INICIAIS = { busca: '', periodo: '30', tipo: 'all', publico: 'all' };

/**
 * @param {Array} eventos
 * @param {{ busca?: string, periodo?: string, tipo?: string, publico?: string }} filtros
 * @param {{ agora?: number, isAdmin?: boolean }} [opcoes]
 */
export function filtrarEventos(eventos, filtros = FILTROS_INICIAIS, { agora = Date.now(), isAdmin = false } = {}) {
  const visiveis = new Set(tiposVisiveis(isAdmin));
  const busca = normalizar((filtros.busca ?? '').trim());
  const periodo = filtros.periodo ?? 'all';
  const corte = periodo === 'all' ? null : agora - Number(periodo) * 86_400_000;
  const tipo = filtros.tipo ?? 'all';
  const publico = filtros.publico ?? 'all';

  return eventos.filter((evento) => {
    if (!visiveis.has(evento.tipo)) return false;
    if (busca && !normalizar(`${evento.chaveRelease} ${evento.titulo ?? ''}`).includes(busca)) return false;
    if (corte !== null) {
      const t = tempo(evento.ocorridoEm);
      if (t === null || t < corte) return false;
    }
    if (tipo !== 'all' && evento.tipo !== tipo) return false;
    if (publico !== 'all' && evento.publico !== publico) return false;
    return true;
  });
}

/** Quantos eventos de cada tipo visível (para os chips de contagem). */
export function contarPorTipo(eventos, isAdmin = false) {
  const contagem = Object.fromEntries(tiposVisiveis(isAdmin).map((tipo) => [tipo, 0]));
  for (const evento of eventos) {
    if (evento.tipo in contagem) contagem[evento.tipo] += 1;
  }
  return contagem;
}

/** "30/11/2026 14:05" ou "Depois de 30/11/2026 14:05" quando a API não registra a data da ação. */
export function dataDoEvento(evento) {
  if (tempo(evento.ocorridoEm) === null) return 'Data não registrada';
  const data = formatarData(evento.ocorridoEm);
  return evento.dataAproximada ? `Depois de ${data}` : data;
}

export const rotuloPublico = (publico) => (publico ? PUBLICO_LABEL[publico] ?? publico : '—');

// Planilhas executam células que começam com = + - @ (injeção de fórmula).
function celulaCsv(valor) {
  let texto = String(valor ?? '');
  if (/^[=+\-@\t\r]/.test(texto)) texto = `'${texto}`;
  return /[;"\n\r]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto;
}

/** CSV com ";" (padrão do Excel em pt-BR). */
export function eventosParaCsv(eventos) {
  const cabecalho = ['Data e hora', 'Ação', 'Release', 'Título', 'Público', 'Responsável', 'Detalhe'];
  const linhas = eventos.map((evento) => [
    dataDoEvento(evento),
    TIPOS_EVENTO[evento.tipo]?.label ?? evento.tipo,
    evento.chaveRelease,
    evento.titulo ?? '',
    rotuloPublico(evento.publico),
    evento.usuario ?? '—',
    evento.detalhe ?? '',
  ]);
  return [cabecalho, ...linhas].map((linha) => linha.map(celulaCsv).join(';')).join('\r\n');
}
