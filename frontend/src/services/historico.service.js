import { api } from './http.js';
import { buscarRelease, listarReleases } from './releases.service.js';

const TAMANHO_PAGINA_EXPORTACOES = 100;
const MAX_PAGINAS_EXPORTACOES = 5;
const MAX_RELEASES = 30;
const CONCORRENCIA = 4;

/**
 * Histórico de exportações, mais recente primeiro.
 * @returns {Promise<{ itens: Array<{ id, chaveRelease, tituloExecutivo, publico, formato, geradoPor, geradoEm }>,
 *   total: number, pagina: number, tamanho: number }>}
 */
export function listarExportacoes({ pagina = 1, tamanho = 20, publico, busca } = {}) {
  const query = new URLSearchParams({ pagina: String(pagina), tamanho: String(tamanho) });
  if (publico) query.set('publico', publico);
  if (busca?.trim()) query.set('busca', busca.trim());
  return api.get(`/exportacoes?${query}`);
}

async function todasAsExportacoes() {
  const itens = [];
  for (let pagina = 1; pagina <= MAX_PAGINAS_EXPORTACOES; pagina += 1) {
    const resposta = await listarExportacoes({ pagina, tamanho: TAMANHO_PAGINA_EXPORTACOES });
    const daPagina = resposta?.itens ?? [];
    itens.push(...daPagina);
    if (daPagina.length < TAMANHO_PAGINA_EXPORTACOES || itens.length >= (resposta?.total ?? 0)) break;
  }
  return itens;
}

/** Roda `fn` sobre cada item com no máximo `limite` chamadas ao mesmo tempo, no formato de Promise.allSettled. */
async function comLimite(itens, limite, fn) {
  const resultados = new Array(itens.length);
  let proximo = 0;
  const trabalhador = async () => {
    while (proximo < itens.length) {
      const indice = proximo;
      proximo += 1;
      try {
        resultados[indice] = { status: 'fulfilled', value: await fn(itens[indice]) };
      } catch (reason) {
        resultados[indice] = { status: 'rejected', reason };
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(limite, itens.length) }, trabalhador));
  return resultados;
}

async function detalhesDasReleases() {
  const lista = await listarReleases();
  const recentes = [...(Array.isArray(lista) ? lista : [])]
    .sort((a, b) => Date.parse(b.criadoEm) - Date.parse(a.criadoEm))
    .slice(0, MAX_RELEASES);
  const resultados = await comLimite(recentes, CONCORRENCIA, (release) => buscarRelease(release.chaveJira));
  return {
    releases: resultados.filter((r) => r.status === 'fulfilled' && r.value).map((r) => r.value),
    falhas: recentes.filter((_, i) => resultados[i].status === 'rejected').map((release) => release.chaveJira),
  };
}

/**
 * Tudo o que a linha do tempo precisa. Falhas parciais não derrubam a tela: voltam em `falhas`.
 * Só lança se as duas fontes (exportações e Releases) falharem.
 * @returns {Promise<{ exportacoes: Array, releases: Array,
 *   falhas: { exportacoes: boolean, listaReleases: boolean, releases: string[] } }>}
 */
export async function carregarFontesDoHistorico() {
  const [exportacoes, releases] = await Promise.allSettled([todasAsExportacoes(), detalhesDasReleases()]);
  if (exportacoes.status === 'rejected' && releases.status === 'rejected') throw exportacoes.reason;
  return {
    exportacoes: exportacoes.status === 'fulfilled' ? exportacoes.value : [],
    releases: releases.status === 'fulfilled' ? releases.value.releases : [],
    falhas: {
      exportacoes: exportacoes.status === 'rejected',
      listaReleases: releases.status === 'rejected',
      releases: releases.status === 'fulfilled' ? releases.value.falhas : [],
    },
  };
}
