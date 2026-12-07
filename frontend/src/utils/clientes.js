// Seção "Clientes": destinatários de e-mail só para conferência, sem React.
// A API não liga destinatário a Release diretamente; a relação sai da versão do público dele
// (GET /releases/{chave}) e dos envios gravados em cada exportação (GET /exportacoes/{id}).

import { PUBLICO_LABEL } from './revisao.js';

export const SECOES_CLIENTES = [
  {
    id: 'clientes',
    titulo: 'Clientes',
    descricao: 'Quem recebe a versão Cliente dos comunicados.',
    publicos: ['cliente'],
  },
  {
    id: 'interna',
    titulo: 'Comunicação interna',
    descricao: 'Times da empresa: Comercial, Suporte e Interno.',
    publicos: ['comercial', 'suporte', 'interno'],
  },
];

export const STATUS_RELACAO = {
  pendente: { label: 'Pendente', icon: 'schedule', className: 'bg-amber-100 text-amber-800' },
  aprovada: { label: 'Aprovada', icon: 'check_circle', className: 'bg-green-100 text-green-800' },
  enviada: { label: 'Enviada', icon: 'mark_email_read', className: 'bg-blue-100 text-blue-800' },
  reprovada: { label: 'Reprovada', icon: 'cancel', className: 'bg-error-container text-on-error-container' },
};

export const ORDEM_STATUS = ['pendente', 'aprovada', 'enviada', 'reprovada'];

export const rotuloPublico = (publico) => PUBLICO_LABEL[publico] ?? publico ?? '—';

export function normalizar(valor) {
  return String(valor ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLocaleLowerCase('pt-BR');
}

const tempo = (iso) => {
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : null;
};

/** Sem `inativos`, esconde os desativados. A busca olha nome e e-mail, sem acento. */
export function filtrarDestinatarios(destinatarios = [], { busca = '', inativos = false } = {}) {
  const termo = normalizar(busca.trim());
  return destinatarios.filter(
    (d) => (inativos || d.ativo !== false) && (!termo || normalizar(`${d.nome} ${d.email}`).includes(termo)),
  );
}

/** `{ clientes: [...], interna: [...] }`, por nome. */
export function separarPorSecao(destinatarios = []) {
  const porNome = [...destinatarios].sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'pt-BR'));
  return Object.fromEntries(
    SECOES_CLIENTES.map((secao) => [secao.id, porNome.filter((d) => secao.publicos.includes(d.publico))]),
  );
}

const maisRecentePrimeiro = (a, b) => (tempo(b.geradoEm) ?? 0) - (tempo(a.geradoEm) ?? 0);

/**
 * Releases relacionadas a um destinatário, com o status da relação:
 * enviada (houve envio "enviado" para ele) > aprovada > reprovada > pendente.
 * Release que falhou sem gerar a versão do público dele fica de fora.
 * @param {{ id: string, email: string, publico: string }} destinatario
 * @param {Array} releases detalhes de GET /releases/{chave}, com `criadoEm` da lista
 * @param {Array} exportacoes detalhes de GET /exportacoes/{id}, com `envios`
 */
export function releasesDoDestinatario(destinatario, releases = [], exportacoes = []) {
  if (!destinatario) return [];
  const doPublico = exportacoes.filter((e) => e.publico === destinatario.publico).sort(maisRecentePrimeiro);
  const envioPara = (exportacao) => (exportacao.envios ?? []).find((envio) => envio.destinatarioId === destinatario.id);

  const relacoes = [];
  for (const release of releases) {
    const chave = release.chaveJira;
    if (!chave) continue;
    const versao = (release.versoes ?? []).find((v) => v.publico === destinatario.publico);
    const titulo = versao?.tituloExecutivo ?? null;
    const daRelease = doPublico.filter((e) => e.chaveRelease === chave);
    const enviada = daRelease.find((e) => envioPara(e)?.status === 'enviado');
    const ultimaFalha = daRelease.find((e) => envioPara(e) && envioPara(e).status !== 'enviado');
    const base = { chaveRelease: chave, titulo: titulo ?? enviada?.tituloExecutivo ?? null };

    if (enviada) {
      relacoes.push({
        ...base,
        status: 'enviada',
        data: enviada.geradoEm,
        detalhe: enviada.geradoPor ? `Enviada por ${enviada.geradoPor}` : 'Enviada por e-mail',
      });
    } else if (versao?.status === 'aprovado') {
      const erro = ultimaFalha ? envioPara(ultimaFalha).erro : null;
      relacoes.push({
        ...base,
        status: 'aprovada',
        data: versao.revisadoEm ?? release.criadoEm ?? null,
        detalhe: ultimaFalha
          ? `Último envio falhou${erro ? `: ${erro}` : ''}`
          : `Aprovada${versao.revisadoPor ? ` por ${versao.revisadoPor}` : ''}, ainda não enviada`,
        envioFalhou: Boolean(ultimaFalha),
      });
    } else if (versao?.status === 'reprovado') {
      relacoes.push({
        ...base,
        status: 'reprovada',
        data: versao.revisadoEm ?? release.criadoEm ?? null,
        detalhe: `Motivo: ${versao.motivoReprovacao?.trim() || 'não informado'}`,
      });
    } else if (versao?.status === 'aguardando_revisao') {
      relacoes.push({ ...base, status: 'pendente', data: release.criadoEm ?? null, detalhe: 'Aguardando revisão' });
    } else if (!versao && (release.status === 'pendente' || release.status === 'processando')) {
      relacoes.push({
        ...base,
        status: 'pendente',
        data: release.criadoEm ?? null,
        detalhe: release.status === 'processando' ? 'Comunicado sendo gerado pela IA' : 'Ainda não processada',
      });
    }
  }

  return relacoes.sort((a, b) => {
    const ta = tempo(a.data);
    const tb = tempo(b.data);
    if (ta === null) return tb === null ? 0 : 1;
    if (tb === null) return -1;
    return tb - ta;
  });
}

export function contarPorStatus(relacoes = []) {
  const contagem = Object.fromEntries(ORDEM_STATUS.map((status) => [status, 0]));
  for (const relacao of relacoes) {
    if (relacao.status in contagem) contagem[relacao.status] += 1;
  }
  return contagem;
}
