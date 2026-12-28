// Uso: node scripts/normalizar-dados.js (Node 18+, sem dependências)
import { readFileSync, writeFileSync } from 'node:fs';

function caminho(arquivo) {
  return new URL(`../data/${arquivo}`, import.meta.url);
}

function txt(valor) {
  return String(valor ?? '').trim() || null;
}

// Converte textos como "R$ R$ 79.744,71" em 79744.71
function moeda(valor) {
  const numero = String(valor ?? '').replace(/[^\d,-]/g, '').replace(',', '.');
  if (!numero) return null;
  return Number(numero);
}

function centavos(valor) {
  return Math.round(valor * 100);
}

const bruto = JSON.parse(readFileSync(caminho('obras-original.json'), 'utf8'));

if (bruto.valores !== 'centavos' || !Array.isArray(bruto.dados)) {
  throw new Error('Formato inesperado da exportação');
}

// Lê o CSV do GeoPB (TCE-PB), que usa ";" como separador e pode ter campos entre aspas
function lerCsv(conteudo) {
  const linhas = [[]];
  let campo = '';
  let dentroDeAspas = false;
  const textoCsv = conteudo.replace(/^\uFEFF/, '').replace(/\r/g, '');

  for (let i = 0; i < textoCsv.length; i++) {
    const caractere = textoCsv[i];

    if (dentroDeAspas) {
      if (caractere !== '"') {
        campo += caractere;
      } else if (textoCsv[i + 1] === '"') {
        campo += '"';
        i++;
      } else {
        dentroDeAspas = false;
      }
    } else if (caractere === '"' && !campo) {
      dentroDeAspas = true;
    } else if (caractere === ';' || caractere === '\n') {
      linhas[linhas.length - 1].push(campo);
      campo = '';
      if (caractere === '\n') linhas.push([]);
    } else {
      campo += caractere;
    }
  }

  if (campo || linhas[linhas.length - 1].length) {
    linhas[linhas.length - 1].push(campo);
  } else {
    linhas.pop();
  }

  const cabecalho = linhas[0];
  const registros = linhas.slice(1);

  return registros.map(function (linha) {
    const objeto = {};
    cabecalho.forEach(function (nomeColuna, indice) {
      objeto[nomeColuna] = linha[indice] ?? '';
    });
    return objeto;
  });
}

// Chave do cruzamento: apenas dígitos, sem zeros à esquerda
function chave(valor) {
  return String(valor ?? '').replace(/\D/g, '').replace(/^0+/, '');
}

const geo = new Map();
const linhasGeo = lerCsv(readFileSync(caminho('geopb-cg.csv'), 'utf8'));

for (const linha of linhasGeo) {
  const chaveContrato = chave(linha.numero_contrato);
  if (!chaveContrato) continue;

  if (geo.has(chaveContrato)) {
    console.warn(`GeoPB: contrato ${chaveContrato} repetido, mantida a primeira linha`);
    continue;
  }

  const documentos = {};
  ['projeto_basico_url', 'ordem_servico_url', 'planilha_contratada_url'].forEach(function (campoDoc) {
    const url = txt(linha[campoDoc]);
    if (url) documentos[campoDoc] = url;
  });

  geo.set(chaveContrato, {
    obraId: linha.obra_id,
    situacao: txt(linha.situacao),
    dataPrevisaoConclusao: txt(linha.data_previsao_conclusao),
    tipoObra: txt(linha.tipo_obra_nome),
    urlDetalhes: `https://geopb.tce.pb.gov.br/consulta/detalhes/${linha.obra_id}`,
    documentos: documentos,
  });
}

// Remove acentos; "PREOS" cobre o "Ç" perdido na exportação
function mencionaSRP(textoOriginal) {
  const textoSemAcento = String(textoOriginal ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase();

  return /REGISTRO DE PREC?OS|\bSRP\b/.test(textoSemAcento);
}

const obras = new Map();

for (const registro of bruto.dados) {
  const obraId = `${registro.ano}-${registro.numero}`;

  if (!obras.has(obraId)) {
    obras.set(obraId, {
      obraId: obraId,
      ano: registro.ano,
      numero: registro.numero,
      descricaoOriginal: txt(registro.descricao),
      objetoCompleto: txt(registro.detalhe_secob_objeto) ?? txt(registro.descricao),
      orgao: txt(registro.detalhe_secob_orgao) ?? txt(registro.instituicao),
      localizacao: txt(registro.localizacao),
      dataInicio: txt(registro.inicio),
      dataPrevisao: txt(registro.previsao),
      dataConclusao: txt(registro.conclusao),
      situacaoOriginal: txt(registro.situacao),
      urlTransparencia: txt(registro.fonte),
      contratos: [],
    });
  }

  const atos = (registro.detalhe_secob_atos ?? []).map(function (ato) {
    return {
      numero: txt(ato.numero),
      data: txt(ato.data_citada),
      fiscalAto: txt(ato.fiscal_ato),
      urlPdf: txt(ato.fonte),
    };
  });

  const contrato = {
    numeroContrato: txt(registro.contrato),
    numeroLicitacao: txt(registro.licitacao),
    empresaContratada: txt(registro.contratado) ?? txt(registro.detalhe_secob_contratada),
    fiscal: txt(registro.detalhe_secob_fiscal),
    valorInformado: registro.detalhe_valor_contrato_informado === 'Sim',
    valorContrato: registro.detalhe_valor_contrato_informado === 'Sim' ? registro.valor / 100 : null,
    valorAtualizado: moeda(registro.detalhe_secob_valor_atualizado),
    vigencia: txt(registro.detalhe_secob_vigencias),
    publicacao: txt(registro.detalhe_secob_publicacao),
    dataDistrato: txt(registro.detalhe_secob_distrato),
    urlSecob: txt(registro.detalhe_secob_fonte),
    geopb: geo.get(chave(registro.contrato)) ?? null,
    atos: atos,
  };

  // Linhas sem nenhum dado contratual não viram um "contrato vazio".
  if (
    contrato.numeroContrato ||
    contrato.numeroLicitacao ||
    contrato.empresaContratada ||
    contrato.valorContrato !== null ||
    contrato.urlSecob
  ) {
    obras.get(obraId).contratos.push(contrato);
  }
}

// Contratos únicos: o mesmo contrato pode aparecer em várias obras
const unicos = new Map();
const usos = new Map();
const obrasPorContrato = new Map();

obras.forEach(function (obra) {
  obra.contratos.forEach(function (contrato) {
    if (!contrato.numeroContrato) return;

    usos.set(contrato.numeroContrato, (usos.get(contrato.numeroContrato) ?? 0) + 1);

    if (!obrasPorContrato.has(contrato.numeroContrato)) {
      obrasPorContrato.set(contrato.numeroContrato, new Set());
    }
    obrasPorContrato.get(contrato.numeroContrato).add(obra.obraId);

    if (contrato.valorContrato !== null) {
      unicos.set(contrato.numeroContrato, contrato.valorContrato);
    }
  });
});

// Resumo neutro por contrato: quantidade em cada situação do GeoPB,
// fichas distintas e outras obras que compartilham os mesmos contratos.
function resumoGeoPB(obra) {
  const porSituacao = new Map();
  const semGeoPB = [];
  const fichas = new Set();
  let contratosComGeoPB = 0;

  obra.contratos.forEach(function (contrato) {
    if (!contrato.geopb) {
      if (contrato.numeroContrato) semGeoPB.push(contrato.numeroContrato);
      return;
    }

    contratosComGeoPB++;
    if (contrato.geopb.obraId) fichas.add(contrato.geopb.obraId);
    if (!contrato.geopb.situacao) return;

    if (!porSituacao.has(contrato.geopb.situacao)) {
      porSituacao.set(contrato.geopb.situacao, {
        situacao: contrato.geopb.situacao,
        contratos: 0,
        numerosContrato: [],
      });
    }

    const item = porSituacao.get(contrato.geopb.situacao);
    item.contratos++;
    if (contrato.numeroContrato) item.numerosContrato.push(contrato.numeroContrato);
  });

  const outras = new Set();
  obra.contratos.forEach(function (contrato) {
    if (!contrato.numeroContrato) return;

    const ids = obrasPorContrato.get(contrato.numeroContrato) ?? [];
    ids.forEach(function (id) {
      if (id !== obra.obraId) outras.add(id);
    });
  });

  const situacoes = Array.from(porSituacao.values()).sort(function (a, b) {
    if (b.contratos !== a.contratos) return b.contratos - a.contratos;
    return a.situacao.localeCompare(b.situacao, 'pt-BR');
  });

  return {
    totalContratos: obra.contratos.length,
    contratosComGeoPB: contratosComGeoPB,
    fichasDistintas: fichas.size,
    outrasObrasComContratoCompartilhado: outras.size,
    porSituacao: situacoes,
    contratosSemGeoPB: semGeoPB,
  };
}

const lista = Array.from(obras.values()).map(function (obra) {
  const valores = obra.contratos
    .filter(function (contrato) {
      return contrato.valorContrato !== null;
    })
    .map(function (contrato) {
      return centavos(contrato.valorContrato);
    });

  let valorExibicao = null;
  if (valores.length) {
    let soma = 0;
    valores.forEach(function (valor) {
      soma += valor;
    });
    valorExibicao = soma / 100;
  }

  return {
    ...obra,
    prazoUltrapassadoNaColeta: Boolean(obra.dataPrevisao && !obra.dataConclusao && obra.dataPrevisao < bruto.coleta),
    possuiMultiplosContratos: obra.contratos.length > 1,
    mencionaRegistroDePrecos: mencionaSRP(`${obra.descricaoOriginal} ${obra.objetoCompleto}`),
    situacoesGeoPB: [...new Set(
      obra.contratos
        .map(function (contrato) {
          return contrato.geopb?.situacao;
        })
        .filter(Boolean)
    )],
    temGeoPB: obra.contratos.some(function (contrato) {
      return contrato.geopb;
    }),
    possuiContratoCompartilhado: obra.contratos.some(function (contrato) {
      return usos.get(contrato.numeroContrato) > 1;
    }),
    possuiDistrato: obra.contratos.some(function (contrato) {
      return contrato.dataDistrato;
    }),
    possuiAtosPdf: obra.contratos.some(function (contrato) {
      return contrato.atos.length;
    }),
    valorExibicao: valorExibicao,
    resumoGeoPB: resumoGeoPB(obra),
  };
});

const totalObrasComGeoPB = lista.filter(function (obra) {
  return obra.temGeoPB;
}).length;

const totalContratosComGeoPB = Array.from(usos.keys()).filter(function (numero) {
  return geo.has(chave(numero));
}).length;

const conclusoes = lista
  .map(function (obra) {
    return obra.dataConclusao;
  })
  .filter(Boolean)
  .sort();

const ultimaConclusaoRegistrada = conclusoes.length
  ? conclusoes[conclusoes.length - 1]
  : null;

let valorTotalCentavos = 0;
unicos.forEach(function (valor) {
  valorTotalCentavos += centavos(valor);
});

const meta = {
  dataColetaGeoPB: '2026-12-28',
  totalObrasComGeoPB: totalObrasComGeoPB,
  totalContratosComGeoPB: totalContratosComGeoPB,
  ultimaConclusaoRegistrada: ultimaConclusaoRegistrada,
  municipio: 'Campina Grande/PB',
  dataColeta: bruto.coleta,
  fontePrimaria: 'Portal da Transparência de Campina Grande',
  fonteComplementar: 'Portal de Obras SECOB',
  totalRegistrosBrutos: bruto.dados.length,
  totalObrasUnicas: lista.length,
  totalContratosUnicos: usos.size,
  valorTotalContratosUnicos: valorTotalCentavos / 100,
};

writeFileSync(caminho('obras-normalizado.json'), JSON.stringify({ meta: meta, obras: lista }));
console.log(meta);
