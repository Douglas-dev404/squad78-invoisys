import { Link } from 'react-router-dom';
import { TIPOS_EVENTO, dataDoEvento, rotuloPublico } from '../../utils/historico';

const FOCO = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2';

function SeloAcao({ tipo }) {
  const config = TIPOS_EVENTO[tipo];
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-1 text-label-sm font-semibold ${config?.className ?? 'bg-surface-container text-on-surface-variant'}`}>
      <span aria-hidden="true" className="material-symbols-outlined text-[16px]">{config?.icon ?? 'history'}</span>
      {config?.label ?? tipo}
    </span>
  );
}

/**
 * Tabela paginada da linha do tempo de ações.
 * @param {Object} props
 * @param {Array} props.items eventos da página atual
 * @param {number} props.total total de eventos depois dos filtros
 */
export function SentHistoryTable({ items, total, page, pageSize, onPageChange, onVerConteudo, vazio = 'Nenhuma ação encontrada para esses filtros.' }) {
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const start = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const end = Math.min(page * pageSize, total);

  return (
    <section aria-label="Registros do histórico" className="overflow-hidden rounded-xl border border-surface-variant/50 bg-surface-container-lowest shadow-[0px_4px_12px_rgba(27,67,50,0.08)]">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[980px] border-collapse text-left text-body-sm">
          <thead className="bg-surface-bright text-label-sm text-on-surface-variant">
            <tr>
              <th scope="col" className="px-md py-sm font-medium">Data e hora</th>
              <th scope="col" className="px-md py-sm font-medium">Ação</th>
              <th scope="col" className="px-md py-sm font-medium">Release</th>
              <th scope="col" className="px-md py-sm font-medium">Público</th>
              <th scope="col" className="px-md py-sm font-medium">Responsável</th>
              <th scope="col" className="px-md py-sm font-medium">Detalhe</th>
              <th scope="col" className="px-md py-sm text-right font-medium">Ações</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.id} className="border-t border-surface-variant/60 align-top transition-colors hover:bg-secondary-container/5">
                <td className="whitespace-nowrap px-md py-sm text-on-surface-variant">
                  <span className="block">{dataDoEvento(item)}</span>
                  {item.dataAproximada && (
                    <span
                      title="A API não registra a hora desta ação. Ela aconteceu depois da última geração pela IA."
                      className="mt-1 inline-flex rounded-full border border-outline-variant px-2 py-0.5 text-label-sm text-on-surface-variant"
                    >
                      Data aproximada
                    </span>
                  )}
                </td>
                <td className="px-md py-sm">
                  <SeloAcao tipo={item.tipo} />
                </td>
                <td className="min-w-[200px] px-md py-sm">
                  <Link to={`/releases/${encodeURIComponent(item.chaveRelease)}`} className={`rounded font-semibold text-primary hover:underline ${FOCO}`}>
                    {item.chaveRelease}
                  </Link>
                  {item.titulo && <span className="block text-label-sm text-on-surface-variant">{item.titulo}</span>}
                </td>
                <td className="whitespace-nowrap px-md py-sm text-on-surface">{rotuloPublico(item.publico)}</td>
                <td className="whitespace-nowrap px-md py-sm text-on-surface">{item.usuario ?? '—'}</td>
                <td className={`min-w-[200px] max-w-[320px] px-md py-sm ${item.falhou ? 'text-error' : 'text-on-surface-variant'}`}>
                  {item.detalhe || '—'}
                </td>
                <td className="whitespace-nowrap px-md py-sm text-right">
                  {item.tipo === 'envio' && item.exportacaoId && onVerConteudo && (
                    <button
                      type="button"
                      onClick={() => onVerConteudo(item)}
                      aria-label={`Ver conteúdo da exportação de ${item.chaveRelease} (${rotuloPublico(item.publico)})`}
                      className={`inline-flex items-center gap-1 rounded-lg px-sm py-xs font-medium text-primary hover:bg-primary/5 ${FOCO}`}
                    >
                      <span aria-hidden="true" className="material-symbols-outlined text-[18px]">visibility</span>
                      Ver conteúdo
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {items.length === 0 && (
          <div className="px-md py-xl text-center text-body-sm text-on-surface-variant" role="status">
            {vazio}
          </div>
        )}
      </div>

      <div className="flex flex-col gap-sm border-t border-surface-variant/60 px-md py-sm text-body-sm text-on-surface-variant sm:flex-row sm:items-center sm:justify-between">
        <span aria-live="polite">Mostrando {start} a {end} de {total} resultados</span>
        <nav aria-label="Páginas do histórico" className="flex flex-wrap items-center gap-1">
          <button type="button" aria-label="Página anterior" disabled={page === 1} onClick={() => onPageChange(page - 1)} className="rounded-lg p-2 hover:bg-surface-container disabled:cursor-not-allowed disabled:opacity-40">
            <span aria-hidden="true" className="material-symbols-outlined text-[18px]">chevron_left</span>
          </button>
          {Array.from({ length: pageCount }, (_, index) => index + 1).map((pageNumber) => (
            <button
              key={pageNumber}
              type="button"
              aria-label={`Página ${pageNumber}`}
              aria-current={page === pageNumber ? 'page' : undefined}
              onClick={() => onPageChange(pageNumber)}
              className={`h-9 min-w-9 rounded-lg px-2 ${page === pageNumber ? 'bg-primary text-on-primary' : 'hover:bg-surface-container'}`}
            >
              {pageNumber}
            </button>
          ))}
          <button type="button" aria-label="Próxima página" disabled={page === pageCount} onClick={() => onPageChange(page + 1)} className="rounded-lg p-2 hover:bg-surface-container disabled:cursor-not-allowed disabled:opacity-40">
            <span aria-hidden="true" className="material-symbols-outlined text-[18px]">chevron_right</span>
          </button>
        </nav>
      </div>
    </section>
  );
}
