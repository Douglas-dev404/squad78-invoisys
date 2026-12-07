import { useCallback, useEffect, useMemo, useState } from 'react';
import { carregarFontesDoHistorico } from '../services/historico.service';
import { montarLinhaDoTempo } from '../utils/historico';

const ERRO_PADRAO = 'Não foi possível carregar o histórico.';

/**
 * Carrega exportações e Releases e monta a linha do tempo de ações.
 * @param {{ isAdmin: boolean }} params sem admin, edição, exclusão e processamento ficam de fora
 * @returns {{ eventos: Array, carregando: boolean, erro: string|null,
 *   falhas: { exportacoes: boolean, listaReleases: boolean, releases: string[] }|null, recarregar: Function }}
 */
export function useHistorico({ isAdmin }) {
  const [tentativa, setTentativa] = useState(0);
  const [resultado, setResultado] = useState(null);

  useEffect(() => {
    let cancelado = false;
    carregarFontesDoHistorico()
      .then((fontes) => {
        if (!cancelado) setResultado({ tentativa, fontes, erro: null });
      })
      .catch((err) => {
        if (!cancelado) setResultado({ tentativa, fontes: null, erro: err?.detail || err?.message || ERRO_PADRAO });
      });
    return () => {
      cancelado = true;
    };
  }, [tentativa]);

  const recarregar = useCallback(() => setTentativa((n) => n + 1), []);

  const carregando = resultado === null || resultado.tentativa !== tentativa;
  const fontes = carregando ? null : resultado.fontes;

  const eventos = useMemo(() => (fontes ? montarLinhaDoTempo(fontes, { isAdmin }) : []), [fontes, isAdmin]);

  return {
    eventos,
    carregando,
    erro: carregando ? null : resultado.erro,
    falhas: fontes?.falhas ?? null,
    recarregar,
  };
}
