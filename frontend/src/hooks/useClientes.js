import { useCallback, useEffect, useState } from 'react';
import { listarDestinatarios } from '../services/destinatarios.service';
import { mensagemDeErro } from '../utils/revisao';

const ERRO_LISTA = 'Não foi possível carregar os clientes.';

/** Todos os destinatários (ativos e inativos); a tela filtra. */
export function useClientes() {
  const [tentativa, setTentativa] = useState(0);
  const [resultado, setResultado] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    listarDestinatarios({ incluirInativos: true }, { signal: controller.signal })
      .then((itens) => {
        if (!controller.signal.aborted) {
          setResultado({ tentativa, itens: Array.isArray(itens) ? itens : [], erro: null });
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted) setResultado({ tentativa, itens: [], erro: mensagemDeErro(err, ERRO_LISTA) });
      });
    return () => controller.abort();
  }, [tentativa]);

  const recarregar = useCallback(() => setTentativa((n) => n + 1), []);
  const carregando = resultado === null || resultado.tentativa !== tentativa;

  return {
    destinatarios: carregando ? [] : resultado.itens,
    carregando,
    erro: carregando ? null : resultado.erro,
    recarregar,
  };
}
