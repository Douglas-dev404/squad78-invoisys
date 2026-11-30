import { buscarExportacao, listarExportacoes } from './exportacoes.service.js';
import { buscarRelease, listarReleases } from './releases.service.js';

const MAX_RELEASES = 30;
const MAX_EXPORTACOES = 50;
const CONCORRENCIA = 4;

/** Roda `fn` sobre cada item com no máximo `limite` chamadas ao mesmo tempo, no formato de Promise.allSettled. */
export async function comLimite(itens, limite, fn) {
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

async function releasesComDetalhe() {
  const lista = await listarReleases();
  const recentes = [...(Array.isArray(lista) ? lista : [])]
    .sort((a, b) => Date.parse(b.criadoEm) - Date.parse(a.criadoEm))
    .slice(0, MAX_RELEASES);
  const resultados = await comLimite(recentes, CONCORRENCIA, (release) => buscarRelease(release.chaveJira));
  return {
    releases: resultados.flatMap((r, i) =>
      r.status === 'fulfilled' && r.value ? [{ criadoEm: recentes[i].criadoEm, ...r.value }] : [],
    ),
    falhas: recentes.filter((_, i) => resultados[i].status === 'rejected').map((release) => release.chaveJira),
  };
}

async function exportacoesComEnvios(publico) {
  const pagina = await listarExportacoes({ pagina: 1, tamanho: MAX_EXPORTACOES, publico });
  const itens = pagina?.itens ?? [];
  const resultados = await comLimite(itens, CONCORRENCIA, (item) => buscarExportacao(item.id));
  return {
    exportacoes: resultados.flatMap((r, i) =>
      r.status === 'fulfilled' && r.value ? [{ ...itens[i], ...r.value, envios: r.value.envios ?? [] }] : [],
    ),
    falhas: resultados.filter((r) => r.status === 'rejected').length,
  };
}

/**
 * Releases e exportações (com envios) do público de um destinatário.
 * Falha parcial volta em `falhas`; só lança se as duas fontes falharem.
 * @returns {Promise<{ releases: Array, exportacoes: Array,
 *   falhas: { listaReleases: boolean, releases: string[], exportacoes: boolean, envios: number } }>}
 */
export async function carregarRelacoesDoPublico(publico) {
  const [releases, exportacoes] = await Promise.allSettled([releasesComDetalhe(), exportacoesComEnvios(publico)]);
  if (releases.status === 'rejected' && exportacoes.status === 'rejected') throw releases.reason;
  return {
    releases: releases.status === 'fulfilled' ? releases.value.releases : [],
    exportacoes: exportacoes.status === 'fulfilled' ? exportacoes.value.exportacoes : [],
    falhas: {
      listaReleases: releases.status === 'rejected',
      releases: releases.status === 'fulfilled' ? releases.value.falhas : [],
      exportacoes: exportacoes.status === 'rejected',
      envios: exportacoes.status === 'fulfilled' ? exportacoes.value.falhas : 0,
    },
  };
}
