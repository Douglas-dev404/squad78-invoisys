import { useEffect, useMemo, useRef, useState } from 'react';
import { Layout } from '../../components/Layout/Layout';
import { Button } from '../../components/Button/Button';
import { ExportacaoModal } from '../../components/ExportacaoModal/ExportacaoModal';
import { SentHistoryFilters } from '../../components/SentHistoryFilters/SentHistoryFilters';
import { SentHistoryTable } from '../../components/SentHistoryTable/SentHistoryTable';
import { useAuth } from '../../hooks/useAuth';
import { useHistorico } from '../../hooks/useHistorico';
import { buscarExportacao } from '../../services/exportacoes.service';
import { mensagemDeErro } from '../../utils/revisao';
import {
  FILTROS_INICIAIS,
  TIPOS_EVENTO,
  contarPorTipo,
  eventosParaCsv,
  filtrarEventos,
  tiposVisiveis,
} from '../../utils/historico';

const PAGE_SIZE = 10;
const CARD_CLASS =
  'rounded-xl border border-surface-variant/50 bg-surface-container-lowest shadow-[0px_4px_12px_rgba(27,67,50,0.08)]';

function baixarCsv(eventos) {
  // BOM para o Excel abrir os acentos certos.
  const blob = new Blob([`﻿${eventosParaCsv(eventos)}`], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `historico-acoes-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function Carregando() {
  return (
    <div role="status" aria-live="polite" className={`${CARD_CLASS} space-y-sm p-md`}>
      {[...Array(6)].map((_, i) => (
        <div key={i} className="h-10 animate-pulse rounded-lg bg-surface-container" />
      ))}
      <span className="sr-only">Carregando histórico…</span>
    </div>
  );
}

function AvisoParcial({ falhas }) {
  const partes = [];
  if (falhas.exportacoes) partes.push('os envios (exportações) não carregaram');
  if (falhas.listaReleases) partes.push('a lista de Releases não carregou');
  if (falhas.releases.length > 0) {
    const n = falhas.releases.length;
    partes.push(`${n} ${n === 1 ? 'Release não carregou' : 'Releases não carregaram'} (${falhas.releases.join(', ')})`);
  }
  if (partes.length === 0) return null;
  return (
    <div role="status" className="mb-md flex items-start gap-xs rounded-xl border border-amber-300 bg-amber-50 p-sm text-body-sm text-amber-900">
      <span aria-hidden="true" className="material-symbols-outlined text-[20px]">warning</span>
      <p>Histórico incompleto: {partes.join('; ')}. Tente atualizar.</p>
    </div>
  );
}

function ChipsDeContagem({ contagem, tipoAtivo, onSelecionar }) {
  return (
    <div role="group" aria-label="Ações por tipo" className="mb-md flex flex-wrap gap-xs">
      {Object.entries(contagem).map(([tipo, quantidade]) => {
        const ativo = tipoAtivo === tipo;
        return (
          <button
            key={tipo}
            type="button"
            aria-pressed={ativo}
            onClick={() => onSelecionar(ativo ? 'all' : tipo)}
            className={`inline-flex items-center gap-1 rounded-full border px-sm py-1 text-label-sm transition-colors ${
              ativo
                ? 'border-primary bg-primary text-on-primary'
                : 'border-outline-variant bg-surface-container-lowest text-on-surface hover:bg-surface-container'
            }`}
          >
            <span aria-hidden="true" className="material-symbols-outlined text-[16px]">{TIPOS_EVENTO[tipo].icon}</span>
            {TIPOS_EVENTO[tipo].label}
            <span className={`font-semibold ${ativo ? '' : 'text-primary'}`}>{quantidade}</span>
          </button>
        );
      })}
    </div>
  );
}

export function SentHistoryPage() {
  const { isAdmin } = useAuth();
  const { eventos, carregando, erro, falhas, recarregar } = useHistorico({ isAdmin });
  const [filters, setFilters] = useState(FILTROS_INICIAIS);
  const [page, setPage] = useState(1);
  const tipos = tiposVisiveis(isAdmin);
  const [previa, setPrevia] = useState(null);
  const leitura = useRef(null);

  useEffect(() => () => leitura.current?.abort(), []);

  const fecharPrevia = () => {
    leitura.current?.abort();
    leitura.current = null;
    setPrevia(null);
  };

  // Abre o conteúdo de um envio (GET /exportacoes/{id}) no mesmo modal da revisão.
  const verConteudo = async (evento) => {
    leitura.current?.abort();
    const controller = new AbortController();
    leitura.current = controller;
    setPrevia({ evento, exportacao: null, carregando: true, erro: null });
    try {
      const detalhe = await buscarExportacao(evento.exportacaoId, { signal: controller.signal });
      if (!controller.signal.aborted) setPrevia({ evento, exportacao: detalhe, carregando: false, erro: null });
    } catch (err) {
      if (!controller.signal.aborted) {
        setPrevia({ evento, exportacao: null, carregando: false, erro: mensagemDeErro(err, 'Não foi possível abrir o conteúdo.') });
      }
    }
  };

  // Os chips contam o que os outros filtros deixam, sem o filtro de ação (para mostrar o que cada clique traria).
  const semFiltroDeTipo = useMemo(
    () => filtrarEventos(eventos, { ...filters, tipo: 'all' }, { isAdmin }),
    [eventos, filters, isAdmin],
  );
  const filtrados = useMemo(
    () => (filters.tipo === 'all' ? semFiltroDeTipo : semFiltroDeTipo.filter((e) => e.tipo === filters.tipo)),
    [semFiltroDeTipo, filters.tipo],
  );

  const onFilterChange = (name, value) => {
    setFilters((current) => ({ ...current, [name]: value }));
    setPage(1);
  };

  let conteudo;
  if (carregando) {
    conteudo = <Carregando />;
  } else if (erro) {
    conteudo = (
      <div role="alert" className="flex flex-col items-start gap-sm rounded-xl border border-error bg-error-container p-md sm:flex-row sm:items-center sm:justify-between">
        <p className="text-body-md text-on-error-container">{erro}</p>
        <Button onClick={recarregar}>Tentar novamente</Button>
      </div>
    );
  } else {
    conteudo = (
      <>
        <AvisoParcial falhas={falhas} />
        <ChipsDeContagem contagem={contarPorTipo(semFiltroDeTipo, isAdmin)} tipoAtivo={filters.tipo} onSelecionar={(tipo) => onFilterChange('tipo', tipo)} />
        <SentHistoryTable
          items={filtrados.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)}
          total={filtrados.length}
          page={page}
          pageSize={PAGE_SIZE}
          onPageChange={setPage}
          onVerConteudo={verConteudo}
          vazio={eventos.length === 0 ? 'Nenhuma ação registrada ainda.' : undefined}
        />
        {isAdmin && (
          <p className="mt-sm text-label-sm text-on-surface-variant">
            Edições e exclusões de itens não têm hora registrada na API: aparecem com a data da última geração pela IA.
            Aprovações e reprovações mostram a decisão mais recente de cada público.
          </p>
        )}
      </>
    );
  }

  return (
    <Layout>
      <div className="mx-auto w-full max-w-[1280px]">
        <header className="mb-lg flex flex-col gap-sm lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h2 className="mb-xs font-headline-lg text-headline-lg text-on-surface">Histórico de ações</h2>
            <p className="max-w-2xl text-body-sm text-on-surface-variant">
              {isAdmin
                ? 'Envios, aprovações, reprovações, edições, exclusões e processamentos das Releases.'
                : 'Envios, aprovações e reprovações dos comunicados das Releases.'}
            </p>
          </div>
          <div className="flex gap-xs self-start lg:self-auto">
            <button
              type="button"
              onClick={recarregar}
              disabled={carregando}
              className="inline-flex h-10 items-center justify-center gap-xs rounded-lg border border-outline-variant px-sm text-body-sm font-medium text-on-surface hover:bg-surface-container disabled:opacity-60"
            >
              <span aria-hidden="true" className="material-symbols-outlined text-[18px]">refresh</span>
              Atualizar
            </button>
            <button
              type="button"
              onClick={() => baixarCsv(filtrados)}
              disabled={carregando || Boolean(erro) || filtrados.length === 0}
              className="inline-flex h-10 items-center justify-center gap-xs rounded-lg border border-outline-variant px-sm text-body-sm font-medium text-on-surface hover:bg-surface-container disabled:cursor-not-allowed disabled:opacity-60"
            >
              <span aria-hidden="true" className="material-symbols-outlined text-[18px]">download</span>
              Exportar log
            </button>
          </div>
        </header>

        <SentHistoryFilters
          filters={filters}
          tipos={tipos}
          onChange={onFilterChange}
          onClear={() => { setFilters(FILTROS_INICIAIS); setPage(1); }}
        />
        {conteudo}
      </div>

      {previa && (
        <ExportacaoModal
          chave={previa.evento.chaveRelease}
          publico={previa.evento.publico}
          exportacao={previa.exportacao}
          exportando={previa.carregando}
          bloqueado={false}
          erro={previa.erro}
          textoCarregando="Carregando o conteúdo…"
          onClose={fecharPrevia}
        />
      )}
    </Layout>
  );
}
