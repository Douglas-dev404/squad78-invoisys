import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../../components/Button/Button';
import { Layout } from '../../components/Layout/Layout';
import { useClientes } from '../../hooks/useClientes';
import { SECOES_CLIENTES, filtrarDestinatarios, rotuloPublico, separarPorSecao } from '../../utils/clientes';

const CARD_CLASS =
  'rounded-xl border border-surface-variant/50 bg-surface-container-lowest shadow-[0px_4px_12px_rgba(27,67,50,0.08)]';
const FOCO = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2';

const iniciais = (nome) =>
  String(nome ?? '')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((parte) => parte[0]?.toUpperCase() ?? '')
    .join('') || '?';

function CardCliente({ destinatario, mostrarPublico }) {
  const inativo = destinatario.ativo === false;
  return (
    <li>
      <Link
        to={`/clientes/${encodeURIComponent(destinatario.id)}`}
        className={`${CARD_CLASS} flex h-full items-start gap-sm p-sm transition-colors sm:p-md hover:border-primary/40 hover:bg-secondary-container/5 ${FOCO} ${
          inativo ? 'opacity-70' : ''
        }`}
      >
        <span
          aria-hidden="true"
          className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-primary-container font-label-md text-label-md text-on-primary sm:h-11 sm:w-11"
        >
          {iniciais(destinatario.nome)}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-body-md text-body-md font-semibold text-on-surface [overflow-wrap:anywhere]">{destinatario.nome}</span>
          <span className="block font-body-sm text-body-sm text-on-surface-variant [overflow-wrap:anywhere]">{destinatario.email}</span>
          <span className="mt-xs flex flex-wrap gap-xs">
            {mostrarPublico && (
              <span className="rounded-full bg-secondary-container px-2 py-0.5 text-label-sm text-on-secondary-container">
                {rotuloPublico(destinatario.publico)}
              </span>
            )}
            {inativo && (
              <span className="rounded-full border border-outline-variant px-2 py-0.5 text-label-sm text-on-surface-variant">
                Inativo
              </span>
            )}
          </span>
        </span>
        <span aria-hidden="true" className="material-symbols-outlined self-center text-[20px] text-on-surface-variant">
          chevron_right
        </span>
      </Link>
    </li>
  );
}

function Secao({ secao, itens, filtrando }) {
  const idTitulo = `secao-${secao.id}`;
  return (
    <section aria-labelledby={idTitulo} className="mb-lg">
      <div className="mb-sm flex flex-wrap items-baseline gap-xs">
        <h3 id={idTitulo} className="font-headline-sm text-headline-sm text-on-surface">{secao.titulo}</h3>
        <span className="rounded-full bg-surface-container px-2 py-0.5 text-label-sm text-on-surface-variant">{itens.length}</span>
        <p className="w-full font-body-sm text-body-sm text-on-surface-variant">{secao.descricao}</p>
      </div>
      {itens.length === 0 ? (
        <p role="status" className={`${CARD_CLASS} p-md text-center font-body-sm text-body-sm text-on-surface-variant`}>
          {filtrando ? 'Ninguém desta seção corresponde à busca.' : 'Nenhum destinatário cadastrado nesta seção.'}
        </p>
      ) : (
        <ul className="grid grid-cols-1 gap-sm sm:grid-cols-2 xl:grid-cols-3">
          {itens.map((d) => (
            <CardCliente key={d.id} destinatario={d} mostrarPublico={secao.publicos.length > 1} />
          ))}
        </ul>
      )}
    </section>
  );
}

function Carregando() {
  return (
    <div role="status" aria-live="polite" className="grid grid-cols-1 gap-sm sm:grid-cols-2 xl:grid-cols-3">
      {[...Array(6)].map((_, i) => (
        <div key={i} className={`${CARD_CLASS} h-24 animate-pulse bg-surface-container`} />
      ))}
      <span className="sr-only">Carregando clientes…</span>
    </div>
  );
}

export function ClientesPage() {
  const { destinatarios, carregando, erro, recarregar } = useClientes();
  const [busca, setBusca] = useState('');
  const [inativos, setInativos] = useState(false);

  const secoes = useMemo(
    () => separarPorSecao(filtrarDestinatarios(destinatarios, { busca, inativos })),
    [destinatarios, busca, inativos],
  );

  let conteudo;
  if (carregando) {
    conteudo = <Carregando />;
  } else if (erro) {
    conteudo = (
      <div role="alert" className="flex flex-col items-start gap-sm rounded-xl border border-error bg-error-container p-md sm:flex-row sm:items-center sm:justify-between">
        <p className="font-body-md text-body-md text-on-error-container">{erro}</p>
        <Button onClick={recarregar}>Tentar novamente</Button>
      </div>
    );
  } else {
    conteudo = SECOES_CLIENTES.map((secao) => (
      <Secao key={secao.id} secao={secao} itens={secoes[secao.id]} filtrando={Boolean(busca.trim())} />
    ));
  }

  return (
    <Layout>
      <div className="mx-auto w-full max-w-[1280px]">
        <header className="mb-lg flex flex-col gap-sm lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h2 className="mb-xs font-headline-lg text-headline-lg text-on-surface">Clientes</h2>
            <p className="max-w-2xl text-body-sm text-on-surface-variant">
              Quem recebe os comunicados por e-mail, para conferência. Clique num card para ver as Releases da pessoa.
              O cadastro fica em{' '}
              <Link to="/destinatarios" className={`rounded text-primary hover:underline ${FOCO}`}>Destinatários</Link>.
            </p>
          </div>
        </header>

        <div className="mb-lg flex flex-col gap-sm sm:flex-row sm:items-center sm:justify-between">
          <label className="block w-full max-w-md">
            <span className="sr-only">Buscar por nome ou e-mail</span>
            <span className="flex h-10 items-center gap-xs rounded-lg border border-outline-variant bg-surface-container-lowest px-3 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/15">
              <span aria-hidden="true" className="material-symbols-outlined text-[18px] text-on-surface-variant">search</span>
              <input
                type="search"
                value={busca}
                onChange={(event) => setBusca(event.target.value)}
                placeholder="Buscar por nome ou e-mail"
                maxLength={200}
                className="min-w-0 w-full border-0 bg-transparent p-0 text-body-sm text-on-surface placeholder:text-on-surface-variant focus:ring-0"
              />
            </span>
          </label>
          <label className="flex cursor-pointer items-center gap-xs font-body-sm text-body-sm text-on-surface-variant">
            <input type="checkbox" checked={inativos} onChange={(event) => setInativos(event.target.checked)} className="h-4 w-4 accent-primary" />
            Mostrar inativos
          </label>
        </div>

        {conteudo}
      </div>
    </Layout>
  );
}
