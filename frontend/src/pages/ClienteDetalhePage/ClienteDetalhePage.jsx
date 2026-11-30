import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Button } from '../../components/Button/Button';
import { Layout } from '../../components/Layout/Layout';
import { useCliente } from '../../hooks/useCliente';
import { ORDEM_STATUS, STATUS_RELACAO, contarPorStatus, rotuloPublico } from '../../utils/clientes';
import { formatarData } from '../../utils/releases';

const CARD_CLASS =
  'rounded-xl border border-surface-variant/50 bg-surface-container-lowest shadow-[0px_4px_12px_rgba(27,67,50,0.08)]';
const FOCO = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2';

function Voltar() {
  return (
    <Link to="/clientes" className={`inline-block rounded font-label-md text-label-md text-primary hover:underline ${FOCO}`}>
      ← Voltar para Clientes
    </Link>
  );
}

function SeloStatus({ status }) {
  const config = STATUS_RELACAO[status];
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-1 text-label-sm font-semibold ${config.className}`}>
      <span aria-hidden="true" className="material-symbols-outlined text-[16px]">{config.icon}</span>
      {config.label}
    </span>
  );
}

function Informacoes({ destinatario }) {
  const campos = [
    ['Nome', destinatario.nome],
    ['E-mail', destinatario.email],
    ['Público', rotuloPublico(destinatario.publico)],
    ['Situação', destinatario.ativo === false ? 'Inativo (não aparece na lista de envio)' : 'Ativo'],
    ['Cadastrado em', destinatario.criadoEm ? formatarData(destinatario.criadoEm) : '—'],
  ];
  return (
    <section aria-label="Informações do cliente" className={`${CARD_CLASS} p-md`}>
      <h2 className="mb-sm font-headline-sm text-headline-sm text-on-surface">Informações</h2>
      <dl className="grid grid-cols-1 gap-sm sm:grid-cols-[max-content_1fr] sm:gap-x-lg">
        {campos.map(([rotulo, valor]) => (
          <div key={rotulo} className="contents">
            <dt className="font-label-md text-label-md text-on-surface-variant">{rotulo}</dt>
            <dd className="min-w-0 font-body-md text-body-md text-on-surface [overflow-wrap:anywhere]">{valor}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function AvisoParcial({ falhas }) {
  if (!falhas) return null;
  const partes = [];
  if (falhas.listaReleases) partes.push('a lista de Releases não carregou');
  if (falhas.releases.length > 0) partes.push(`não carregou: ${falhas.releases.join(', ')}`);
  if (falhas.exportacoes) partes.push('os envios por e-mail não carregaram (nenhuma aparece como Enviada)');
  if (falhas.envios > 0) partes.push(`${falhas.envios} envio(s) não carregaram`);
  if (partes.length === 0) return null;
  return (
    <div role="status" className="mb-sm flex items-start gap-xs rounded-xl border border-amber-300 bg-amber-50 p-sm text-body-sm text-amber-900">
      <span aria-hidden="true" className="material-symbols-outlined text-[20px]">warning</span>
      <p>Dados incompletos: {partes.join('; ')}.</p>
    </div>
  );
}

function Releases({ relacoes, carregando, erro, falhas, onRecarregar }) {
  const [filtro, setFiltro] = useState('all');
  const contagem = contarPorStatus(relacoes);
  const visiveis = filtro === 'all' ? relacoes : relacoes.filter((r) => r.status === filtro);

  let corpo;
  if (carregando) {
    corpo = (
      <div role="status" aria-live="polite" className="space-y-sm">
        {[...Array(4)].map((_, i) => (
          <div key={i} className="h-14 animate-pulse rounded-lg bg-surface-container" />
        ))}
        <span className="sr-only">Carregando Releases…</span>
      </div>
    );
  } else if (erro) {
    corpo = (
      <div role="alert" className="flex flex-col items-start gap-sm rounded-xl border border-error bg-error-container p-md sm:flex-row sm:items-center sm:justify-between">
        <p className="text-body-md text-on-error-container">{erro}</p>
        <Button onClick={onRecarregar}>Tentar novamente</Button>
      </div>
    );
  } else if (visiveis.length === 0) {
    corpo = (
      <p role="status" className="py-md text-center font-body-sm text-body-sm text-on-surface-variant">
        {relacoes.length === 0 ? 'Nenhuma Release relacionada a este público ainda.' : 'Nenhuma Release com este status.'}
      </p>
    );
  } else {
    corpo = (
      <ul className="divide-y divide-surface-variant/60">
        {visiveis.map((r) => (
          <li key={r.chaveRelease} className="flex flex-col gap-xs py-sm sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <Link to={`/releases/${encodeURIComponent(r.chaveRelease)}`} className={`rounded font-semibold text-primary hover:underline ${FOCO}`}>
                {r.chaveRelease}
              </Link>
              {r.titulo && <p className="font-body-sm text-body-sm text-on-surface">{r.titulo}</p>}
              <p className={`font-body-sm text-body-sm ${r.envioFalhou ? 'text-error' : 'text-on-surface-variant'}`}>{r.detalhe}</p>
            </div>
            <div className="flex flex-shrink-0 items-center gap-sm sm:flex-col sm:items-end">
              <SeloStatus status={r.status} />
              <span className="whitespace-nowrap font-body-sm text-body-sm text-on-surface-variant">
                {r.data ? formatarData(r.data) : '—'}
              </span>
            </div>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <section aria-labelledby="titulo-releases" className={`${CARD_CLASS} p-md`}>
      <h2 id="titulo-releases" className="mb-sm font-headline-sm text-headline-sm text-on-surface">Releases relacionadas</h2>
      <AvisoParcial falhas={falhas} />
      {!carregando && !erro && (
        <div role="group" aria-label="Filtrar por status" className="mb-sm flex flex-wrap gap-xs">
          {ORDEM_STATUS.map((status) => {
            const ativo = filtro === status;
            return (
              <button
                key={status}
                type="button"
                aria-pressed={ativo}
                onClick={() => setFiltro(ativo ? 'all' : status)}
                className={`inline-flex items-center gap-1 rounded-full border px-sm py-1 text-label-sm transition-colors ${
                  ativo ? 'border-primary bg-primary text-on-primary' : 'border-outline-variant text-on-surface hover:bg-surface-container'
                }`}
              >
                <span aria-hidden="true" className="material-symbols-outlined text-[16px]">{STATUS_RELACAO[status].icon}</span>
                {STATUS_RELACAO[status].label}
                <span className={`font-semibold ${ativo ? '' : 'text-primary'}`}>{contagem[status]}</span>
              </button>
            );
          })}
        </div>
      )}
      {corpo}
      <p className="mt-sm text-label-sm text-on-surface-variant">
        Considera as 30 Releases mais recentes e a versão do público deste cliente.
      </p>
    </section>
  );
}

export function ClienteDetalhePage() {
  const { id } = useParams();
  const cliente = useCliente(id);

  let conteudo;
  if (cliente.carregando) {
    conteudo = (
      <div role="status" aria-live="polite" className={`${CARD_CLASS} h-48 animate-pulse bg-surface-container`}>
        <span className="sr-only">Carregando cliente…</span>
      </div>
    );
  } else if (cliente.erro) {
    conteudo = (
      <div role="alert" className="flex flex-col items-start gap-sm rounded-xl border border-error bg-error-container p-md sm:flex-row sm:items-center sm:justify-between">
        <p className="text-body-md text-on-error-container">{cliente.erro}</p>
        <Button onClick={cliente.recarregar}>Tentar novamente</Button>
      </div>
    );
  } else if (cliente.naoEncontrado) {
    conteudo = (
      <section role="status" className={`${CARD_CLASS} p-xl text-center`}>
        <h2 className="font-headline-md text-headline-md text-primary">Cliente não encontrado</h2>
        <p className="mt-xs font-body-md text-body-md text-on-surface-variant">Ele pode ter sido removido do cadastro.</p>
      </section>
    );
  } else {
    const { destinatario } = cliente;
    conteudo = (
      <>
        <div className="mb-lg flex flex-wrap items-center gap-sm">
          <h1 className="font-headline-lg text-headline-lg text-primary">{destinatario.nome}</h1>
          <span className="rounded-full bg-secondary-container px-2 py-1 text-label-sm text-on-secondary-container">
            {rotuloPublico(destinatario.publico)}
          </span>
          {destinatario.ativo === false && (
            <span className="rounded-full border border-outline-variant px-2 py-1 text-label-sm text-on-surface-variant">Inativo</span>
          )}
        </div>
        <div className="grid gap-lg lg:grid-cols-[360px_minmax(0,1fr)]">
          <Informacoes destinatario={destinatario} />
          <Releases
            relacoes={cliente.relacoes}
            carregando={cliente.carregandoRelacoes}
            erro={cliente.erroRelacoes}
            falhas={cliente.falhas}
            onRecarregar={cliente.recarregar}
          />
        </div>
      </>
    );
  }

  return (
    <Layout>
      <div className="mx-auto w-full max-w-[1280px]">
        <div className="mb-sm">
          <Voltar />
        </div>
        {conteudo}
      </div>
    </Layout>
  );
}
