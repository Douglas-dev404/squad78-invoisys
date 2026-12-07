import { useCallback, useEffect, useMemo, useState } from 'react';
import { carregarRelacoesDoPublico } from '../services/clientes.service';
import { listarDestinatarios } from '../services/destinatarios.service';
import { releasesDoDestinatario } from '../utils/clientes';
import { mensagemDeErro } from '../utils/revisao';

/**
 * Um destinatário e as Releases relacionadas a ele. Não existe GET /destinatarios/{id}:
 * ele sai da lista (com inativos). As informações aparecem antes das Releases terminarem de carregar.
 * @param {string} id
 */
export function useCliente(id) {
  const [tentativa, setTentativa] = useState(0);
  const [estado, setEstado] = useState({ pedido: null });
  const pedido = `${id}|${tentativa}`;

  useEffect(() => {
    let cancelado = false;
    const atualizar = (parcial) => {
      if (!cancelado) setEstado((atual) => ({ ...(atual.pedido === pedido ? atual : {}), pedido, ...parcial }));
    };

    (async () => {
      let destinatario;
      try {
        const lista = await listarDestinatarios({ incluirInativos: true });
        destinatario = (Array.isArray(lista) ? lista : []).find((d) => String(d.id) === String(id)) ?? null;
      } catch (err) {
        atualizar({ destinatario: null, erro: mensagemDeErro(err, 'Não foi possível carregar o cliente.') });
        return;
      }
      atualizar({ destinatario, erro: null, fontes: null, erroRelacoes: null });
      if (!destinatario) return;

      try {
        const fontes = await carregarRelacoesDoPublico(destinatario.publico);
        atualizar({ fontes });
      } catch (err) {
        atualizar({ erroRelacoes: mensagemDeErro(err, 'Não foi possível carregar as Releases deste cliente.') });
      }
    })();

    return () => {
      cancelado = true;
    };
  }, [id, pedido]);

  const recarregar = useCallback(() => setTentativa((n) => n + 1), []);
  const atual = estado.pedido === pedido ? estado : {};
  const carregando = atual.destinatario === undefined && !atual.erro;
  const destinatario = atual.destinatario ?? null;
  const fontes = atual.fontes ?? null;

  const relacoes = useMemo(
    () => (destinatario && fontes ? releasesDoDestinatario(destinatario, fontes.releases, fontes.exportacoes) : []),
    [destinatario, fontes],
  );

  return {
    destinatario,
    carregando,
    naoEncontrado: atual.destinatario === null && !atual.erro,
    erro: atual.erro ?? null,
    relacoes,
    carregandoRelacoes: Boolean(destinatario) && !fontes && !atual.erroRelacoes,
    erroRelacoes: atual.erroRelacoes ?? null,
    falhas: fontes?.falhas ?? null,
    recarregar,
  };
}
