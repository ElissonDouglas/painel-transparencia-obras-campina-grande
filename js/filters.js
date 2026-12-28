import { semAcento, agruparOrgao } from './utils.js';

// Monta um texto único de cada obra para a busca textual
export function indexar(obras) {
  obras.forEach(function (obra) {
    const empresas = obra.contratos.map(function (contrato) {
      return contrato.empresaContratada;
    });

    const partes = [
      obra.obraId,
      `${obra.numero}/${obra.ano}`,
      obra.objetoCompleto,
      obra.descricaoOriginal,
      obra.localizacao,
      ...empresas,
    ];

    obra.busca = semAcento(partes.join(' '));
  });
}

// Cria a função de comparação usada na ordenação.
// Valores ausentes vão sempre para o final da lista.
function criarComparador(campo, direcao) {
  return function (a, b) {
    const valorA = a[campo];
    const valorB = b[campo];

    if (valorA === valorB) return 0;
    if (valorA === null) return 1;
    if (valorB === null) return -1;

    if (typeof valorA === 'string') {
      return direcao * valorA.localeCompare(valorB, 'pt-BR');
    }

    return direcao * (valorA - valorB);
  };
}

const ORDENS = {
  recentes: criarComparador('dataInicio', -1),
  antigas: criarComparador('dataInicio', 1),
  nome: criarComparador('objetoCompleto', 1),
  valor: criarComparador('valorExibicao', -1),
};

export function filtrar(obras, filtros) {
  const termos = semAcento(filtros.busca).split(/\s+/).filter(Boolean);

  const resultado = obras.filter(function (obra) {
    const encontrouTodos = termos.every(function (termo) {
      return obra.busca.includes(termo);
    });

    if (!encontrouTodos) return false;
    if (filtros.situacao && obra.situacaoOriginal !== filtros.situacao) return false;
    if (filtros.ano && String(obra.ano) !== filtros.ano) return false;
    if (filtros.orgao && agruparOrgao(obra.orgao) !== filtros.orgao) return false;

    if (filtros.geopb) {
      if (filtros.geopb === 'com') {
        if (!obra.temGeoPB) return false;
      } else if (filtros.geopb === 'multi') {
        if (obra.situacoesGeoPB.length <= 1) return false;
      } else if (!obra.situacoesGeoPB.includes(filtros.geopb)) {
        return false;
      }
    }

    return true;
  });

  return resultado.sort(ORDENS[filtros.ordem]);
}
