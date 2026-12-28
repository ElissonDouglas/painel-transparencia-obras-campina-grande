import { texto, moeda, data, esc, link, semAcento, tituloCard, tituloLocal, agruparOrgao } from './utils.js';
import { indexar, filtrar } from './filters.js';

function $(id) {
  return document.getElementById(id);
}

const PAGINA = 30;
let obras = [];
let resultado = [];
let visiveis = PAGINA;
let titulosRepetidos = new Set();

function plural(quantidade, singular, pluralTexto) {
  return `${quantidade} ${quantidade === 1 ? singular : pluralTexto}`;
}

function outrasObras(quantidade) {
  if (quantidade === 1) return 'outra obra';
  return `outras ${quantidade} obras`;
}

// Mostra o total em milhões/bilhões no destaque do cabeçalho
function valorResumido(valor) {
  if (valor >= 1000000000) {
    const bilhoes = (valor / 1000000000).toLocaleString('pt-BR', {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    });
    return `R$ ${bilhoes} ${bilhoes === '1,0' ? 'bilhão' : 'bilhões'}`;
  }

  if (valor >= 1000000) {
    const milhoes = (valor / 1000000).toLocaleString('pt-BR', {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    });
    return `R$ ${milhoes} ${milhoes === '1,0' ? 'milhão' : 'milhões'}`;
  }

  return moeda(valor);
}

// Cor semântica do selo conforme a situação informada pelo GeoPB
function classeStatusGeo(situacao) {
  const valor = semAcento(situacao);

  if (!valor || valor.includes('sem conclusao') || valor.includes('nao informado')) {
    return 'status-neutro';
  }

  // Atrasada só fica vermelho quando vem explicitamente do GeoPB
  if (valor.includes('atras')) return 'status-atrasada';
  if (valor.includes('execu')) return 'status-execucao';
  if (valor.includes('conclu') || valor.includes('finalizada por conclusao')) return 'status-concluida';

  // Inclui "Finalizada Administrativa ou Judicialmente"
  return 'status-neutro';
}

// Monta o selo do GeoPB usado no modal (com o resumo completo quando há várias situações)
function selosGeo(obra, resumir) {
  if (!obra.situacoesGeoPB.length) return '';

  if (resumir && obra.situacoesGeoPB.length > 1) {
    const resumo = obra.resumoGeoPB;
    const situacoes = resumo.porSituacao
      .map(function (item) {
        return `${item.contratos}× “${esc(item.situacao)}”`;
      })
      .join(' · ');

    let compartilhado = '';
    if (resumo.outrasObrasComContratoCompartilhado > 0) {
      compartilhado = ` — contratos compartilhados com ${outrasObras(resumo.outrasObrasComContratoCompartilhado)}`;
    }

    return `<span class="selo geo resumo status-neutro">GeoPB (TCE-PB): ${obra.situacoesGeoPB.length} situações em contratos diferentes — ${situacoes}${compartilhado} (ver detalhes)</span>`;
  }

  const sufixo = obra.possuiContratoCompartilhado ? ' (contrato compartilhado)' : '';
  return obra.situacoesGeoPB
    .map(function (situacao) {
      return `<span class="selo geo ${classeStatusGeo(situacao)}">Situação GeoPB (TCE-PB): ${esc(situacao)}${sufixo}</span>`;
    })
    .join('');
}

// Versão curta do selo do GeoPB para os cards
function selosGeoCard(obra) {
  if (!obra.situacoesGeoPB.length) return '';

  if (obra.situacoesGeoPB.length > 1) {
    return `<span class="selo geo status-neutro">GeoPB: ${obra.situacoesGeoPB.length} situações diferentes</span>`;
  }

  return `<span class="selo geo ${classeStatusGeo(obra.situacoesGeoPB[0])}">GeoPB: ${esc(obra.situacoesGeoPB[0])}</span>`;
}

// Agrupa situações equivalentes das duas fontes para comparar sem contradição
function grupoSituacao(situacao) {
  const valor = semAcento(situacao);

  if (!valor) return '';
  // Ausência de conclusão informada não é uma situação que possa divergir
  if (valor.includes('sem conclusao') || valor.includes('nao informado')) return '';
  // Encerrada na Justiça não é o mesmo que concluída
  if (valor.includes('finalizada administrativa') || valor.includes('judicialmente')) return 'finalizada_administrativa';
  if (valor.includes('conclu') || valor.includes('finalizada por conclusao')) return 'concluida';
  if (valor.includes('execu') || valor.includes('andamento')) return 'execucao';
  if (valor.includes('atras')) return 'atrasada';
  if (valor.includes('paralis')) return 'paralisada';
  if (valor.includes('abandon')) return 'abandonada';

  return valor;
}

// Só compara quando o GeoPB tem uma situação única; com várias, cada uma é de um contrato diferente
function fontesDivergem(obra) {
  if (obra.situacoesGeoPB.length !== 1) return false;

  const grupoMunicipal = grupoSituacao(obra.situacaoOriginal);
  const grupoGeo = grupoSituacao(obra.situacoesGeoPB[0]);
  if (!grupoMunicipal || !grupoGeo) return false;

  return grupoMunicipal !== grupoGeo;
}

function selosCard(obra) {
  const selos = [];

  // Com cruzamento no GeoPB, a situação dele é o selo principal do card
  if (obra.situacoesGeoPB.length > 0) {
    selos.push(selosGeoCard(obra));

    if (fontesDivergem(obra)) {
      selos.push('<span class="selo divergencia" title="A situação informada pela Prefeitura é diferente da situação do GeoPB">Fontes divergem</span>');
    } else if (obra.possuiDistrato) {
      selos.push('<span class="selo">Contrato com distrato</span>');
    }

    return selos.join('');
  }

  if (obra.prazoUltrapassadoNaColeta) {
    selos.push('<span class="selo status-neutro">Prazo previsto ultrapassado</span>');
  }
  if (obra.possuiDistrato) {
    selos.push('<span class="selo">Contrato com distrato</span>');
  }

  return selos.join('');
}

function selosDetalhe(obra) {
  const selos = [];

  if (obra.prazoUltrapassadoNaColeta) {
    selos.push('<span class="selo status-neutro">Prazo previsto ultrapassado — situação não atualizada na fonte</span>');
  }
  if (obra.possuiDistrato) selos.push('<span class="selo">Possui contrato com distrato</span>');
  if (obra.possuiMultiplosContratos) selos.push('<span class="selo">Múltiplos contratos vinculados</span>');
  if (obra.mencionaRegistroDePrecos) selos.push('<span class="selo">SRP (Sistema de Registro de Preços)</span>');

  return selos.join('') + selosGeo(obra, true);
}

function rotuloValor(obra) {
  if (obra.possuiMultiplosContratos || obra.possuiContratoCompartilhado) {
    return 'Contratos vinculados (não é o custo só desta obra)';
  }
  return 'Valor contratado';
}

const DOCS = {
  projeto_basico_url: 'Projeto básico',
  ordem_servico_url: 'Ordem de serviço',
  planilha_contratada_url: 'Planilha contratada',
};

function botao(url, rotulo) {
  if (!/^https?:\/\//.test(url ?? '')) return '';
  return `<p><a class="botao" href="${esc(url)}" target="_blank" rel="noopener">${rotulo}</a></p>`;
}

function campos(pares) {
  const linhas = pares
    .map(function (par) {
      return `<dt>${par[0]}</dt><dd>${esc(par[1])}</dd>`;
    })
    .join('');

  return `<dl>${linhas}</dl>`;
}

function geopb(dadosGeo) {
  if (!dadosGeo) return '';

  const dados = campos([
    ['Situação GeoPB (TCE-PB)', texto(dadosGeo.situacao)],
    ['Tipo de obra', texto(dadosGeo.tipoObra)],
    ['Previsão de conclusão no GeoPB', data(dadosGeo.dataPrevisaoConclusao)],
  ]);

  const documentos = Object.entries(dadosGeo.documentos)
    .map(function (documento) {
      const chave = documento[0];
      const url = documento[1];
      if (!DOCS[chave]) return '';
      return botao(url, `Baixar ${DOCS[chave]}`);
    })
    .join('');

  return `${dados}
  ${botao(dadosGeo.urlDetalhes, 'Ver ficha oficial no GeoPB')}
  ${documentos}`;
}

function resumoGeo(obra) {
  if (!obra.temGeoPB) return '';

  const resumo = obra.resumoGeoPB;
  const temMultiplas = resumo.porSituacao.length > 1;
  const compartilhado = resumo.outrasObrasComContratoCompartilhado > 0;

  if (!temMultiplas && !compartilhado) return '';

  const licitacoes = [
    ...new Set(
      obra.contratos
        .map(function (contrato) { return contrato.numeroLicitacao; })
        .filter(Boolean)
    ),
  ];

  const semGeo = Math.max(0, resumo.totalContratos - resumo.contratosComGeoPB);

  const itens = resumo.porSituacao.map(function (itemSituacao) {
    const numeros = itemSituacao.numerosContrato ?? [];
    let detalhe = '';

    if (numeros.length > 0 && numeros.length <= 3) {
      detalhe = ` — ${numeros.map(esc).join(', ')}`;
    } else if (numeros.length > 3) {
      detalhe = ` <details><summary>ver números dos contratos</summary><p>${numeros.map(esc).join(', ')}</p></details>`;
    }

    return `<li>${plural(itemSituacao.contratos, 'contrato', 'contratos')}: “${esc(itemSituacao.situacao)}”${detalhe}</li>`;
  });

  if (semGeo > 0) {
    const numerosSemGeo = resumo.contratosSemGeoPB ?? [];
    let textoNumeros = '';
    if (numerosSemGeo.length > 0) {
      textoNumeros = `: ${numerosSemGeo.map(esc).join(', ')}`;
    }
    itens.push(`<li>${plural(semGeo, 'contrato', 'contratos')} sem correspondência no GeoPB${textoNumeros}</li>`);
  }

  let textoFichas = '';
  if (resumo.fichasDistintas > 0) {
    const rotuloFichas = resumo.fichasDistintas === 1
      ? '1 ficha'
      : `${resumo.fichasDistintas} fichas distintas`;
    textoFichas = `, em ${rotuloFichas}`;
  }

  let textoLicitacao = '';
  if (licitacoes.length > 0) {
    const rotuloLicitacao = licitacoes.length === 1 ? 'licitação' : 'licitações';
    textoLicitacao = ` (${rotuloLicitacao} ${esc(licitacoes.join(', '))})`;
  }

  const avisoMulti = temMultiplas
    ? '<p>As situações são de contratos diferentes vinculados à obra, não de uma mesma ficha do GeoPB.</p>'
    : '';
  const avisoCompartilhado = compartilhado
    ? `<p>Contratos compartilhados com ${outrasObras(resumo.outrasObrasComContratoCompartilhado)}: a situação e a ficha do GeoPB podem se referir a outra delas.</p>`
    : '';

  return `<div class="aviso resumo-geo">
    <p><strong>Resumo do GeoPB (TCE-PB) por contrato</strong></p>
    <p>Esta obra tem ${plural(resumo.totalContratos, 'contrato vinculado', 'contratos vinculados')}${textoLicitacao}; ${plural(resumo.contratosComGeoPB, 'contrato tem', 'contratos têm')} correspondência no GeoPB${textoFichas}.</p>
    <ul>${itens.join('')}</ul>
    ${avisoMulti}
    ${avisoCompartilhado}
  </div>`;
}

function identificarTitulosRepetidos() {
  const contagem = new Map();

  obras.forEach(function (obra) {
    const titulo = tituloCard(texto(obra.objetoCompleto));
    contagem.set(titulo, (contagem.get(titulo) || 0) + 1);
  });

  titulosRepetidos = new Set();
  contagem.forEach(function (quantidade, titulo) {
    if (quantidade > 1) titulosRepetidos.add(titulo);
  });
}

function tituloDoCard(obra) {
  const titulo = tituloCard(texto(obra.objetoCompleto));
  if (!titulosRepetidos.has(titulo)) return titulo;

  const local = tituloLocal(obra.localizacao);
  return local ? `${titulo}: ${local}` : titulo;
}

function item(obra) {
  const titulo = esc(tituloDoCard(obra));
  const tituloCompleto = esc(texto(obra.objetoCompleto));
  return `<li class="card-obra">
  <div class="card-conteudo">
    <h2 class="card-titulo" title="${tituloCompleto}">${titulo}</h2>
    <p class="card-local">Obra ${obra.numero}/${obra.ano}. ${esc(texto(obra.localizacao))}</p>
    <p class="card-selos">${selosCard(obra)}</p>
  </div>
  <dl class="card-dados">
    <dt>Situação na fonte</dt><dd>${esc(texto(obra.situacaoOriginal))}</dd>
    <dt>${rotuloValor(obra)}</dt><dd>${moeda(obra.valorExibicao)}</dd>
  </dl>
  <button type="button" class="botao-detalhes" data-id="${obra.obraId}" aria-label="Ver detalhes da obra ${obra.numero}/${obra.ano}">Ver detalhes da obra</button>
</li>`;
}

function contrato(dadosContrato) {
  const dados = [
    ['Empresa', texto(dadosContrato.empresaContratada)],
    ['Licitação', texto(dadosContrato.numeroLicitacao)],
    ['Valor do contrato', moeda(dadosContrato.valorContrato)],
    ['Valor atualizado (SECOB)', moeda(dadosContrato.valorAtualizado)],
    ['Fiscal', texto(dadosContrato.fiscal)],
    ['Vigência', texto(dadosContrato.vigencia)],
    ['Publicação', texto(dadosContrato.publicacao)],
  ];

  if (dadosContrato.dataDistrato) {
    dados.push(['Distrato', dadosContrato.dataDistrato]);
  }

  const atos = dadosContrato.atos
    .map(function (ato) {
      const titulo = `Portaria ${ato.numero ?? ''} (PDF)`;
      return `<li>${link(ato.urlPdf, titulo)} ${esc(ato.data ?? '')}</li>`;
    })
    .join('');

  return `<section>
  <h3>Contrato ${esc(texto(dadosContrato.numeroContrato))}</h3>
  ${campos(dados)}
  ${geopb(dadosContrato.geopb)}
  <p>${link(dadosContrato.urlSecob, 'Ficha na SECOB')}</p>
  <ul>${atos}</ul>
</section>`;
}

// Monta o endereço compartilhável da obra, mantendo o restante da URL
function urlDaObra(obraId) {
  const url = new URL(window.location.href);
  url.searchParams.set('obra', obraId);
  url.hash = '';
  return url;
}

async function copiarLinkObra(botao) {
  const url = urlDaObra(botao.dataset.id);
  const textoBotao = botao.querySelector('.botao-copiar-texto');

  try {
    await navigator.clipboard.writeText(url.toString());
    textoBotao.textContent = 'Link copiado!';
  } catch (erro) {
    textoBotao.textContent = 'Não foi possível copiar';
  }

  setTimeout(function () {
    textoBotao.textContent = 'Copiar link desta obra';
  }, 2000);
}

function abrir(obra, coleta) {
  const dados = campos([
    ['Situação na fonte', texto(obra.situacaoOriginal)],
    ['Órgão', agruparOrgao(texto(obra.orgao))],
    ['Localização', texto(obra.localizacao)],
    ['Início', data(obra.dataInicio)],
    ['Previsão', data(obra.dataPrevisao)],
    ['Conclusão', data(obra.dataConclusao)],
    [rotuloValor(obra), moeda(obra.valorExibicao)],
    ['Descrição original', texto(obra.descricaoOriginal)],
    ['Data da coleta', data(coleta)],
  ]);

  const linkTransparencia = link(obra.urlTransparencia, 'Consulta de obras no Portal da Transparência');
  const textoGeo = obra.temGeoPB
    ? '<p>Cruzamento feito pelo número do contrato. Confira se o objeto da ficha do GeoPB é o desta obra.</p>'
    : botao('https://geopb.tce.pb.gov.br/painel', 'Consultar no GeoPB');
  const contratos = obra.contratos.map(contrato).join('') || '<p>Nenhum contrato informado pela fonte.</p>';

  $('detalhe-corpo').innerHTML = `
    <h2 id="detalhe-titulo">Obra ${obra.numero}/${obra.ano}</h2>
    <p>${esc(texto(obra.objetoCompleto))}</p>
    <p>
      <button type="button" class="botao-copiar" data-id="${esc(obra.obraId)}">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <circle cx="18" cy="5" r="3"></circle>
          <circle cx="6" cy="12" r="3"></circle>
          <circle cx="18" cy="19" r="3"></circle>
          <line x1="8.59" y1="13.51" x2="15.42" y2="17.49"></line>
          <line x1="15.41" y1="6.51" x2="8.59" y2="10.49"></line>
        </svg>
        <span class="botao-copiar-texto">Copiar link desta obra</span>
      </button>
    </p>
    <p class="nota-termos"><strong>GeoPB:</strong> painel de obras do TCE-PB, cruzado pelo número do contrato. <strong>Distrato:</strong> registro de encerramento antecipado do contrato. <strong>Situação na fonte:</strong> texto original da Prefeitura, sem interpretação nossa.</p>
    <p>${selosDetalhe(obra)}</p>
    ${resumoGeo(obra)}
    ${dados}
    <p>${linkTransparencia}</p>
    ${textoGeo}
    ${contratos}`;

  history.replaceState(null, '', urlDaObra(obra.obraId));
  $('detalhe').showModal();
  // Sempre começa do topo, mesmo ao abrir outra obra depois de rolar
  $('detalhe-corpo').scrollTop = 0;
}

function desenhar() {
  $('lista').innerHTML = resultado.slice(0, visiveis).map(item).join('');

  if (resultado.length === 1) {
    $('contagem').textContent = '1 obra encontrada';
  } else if (resultado.length) {
    $('contagem').textContent = `${resultado.length.toLocaleString('pt-BR')} obras encontradas`;
  } else {
    $('contagem').textContent = 'Nenhuma obra encontrada. Tente outro termo ou limpe os filtros.';
  }

  $('mais').hidden = visiveis >= resultado.length;
}

function atualizarResumoFiltros(filtros) {
  const campos = ['busca', 'situacao', 'ano', 'orgao', 'geopb'];
  const ativos = campos.filter(function (campo) {
    return String(filtros[campo] ?? '').trim() !== '';
  }).length;

  if (ativos > 0) {
    $('resumo-filtros').textContent = `Filtrar e ordenar (${ativos} ${ativos === 1 ? 'ativo' : 'ativos'})`;
  } else {
    $('resumo-filtros').textContent = 'Filtrar e ordenar';
  }
}

function aplicar() {
  const dadosFormulario = new FormData($('filtros'));
  const filtros = Object.fromEntries(dadosFormulario);
  atualizarResumoFiltros(filtros);
  resultado = filtrar(obras, filtros);
  visiveis = PAGINA;
  desenhar();
}

function opcoes(nome, valores, contar) {
  const select = $('filtros').elements[nome];

  valores.forEach(function (valor) {
    const rotulo = contar ? `${valor} (${contar(valor)})` : valor;
    select.append(new Option(rotulo, valor));
  });
}

function rotularOpcao(nome, valor, rotulo) {
  const select = $('filtros').elements[nome];
  const opcao = Array.from(select.options).find(function (itemOpcao) {
    return itemOpcao.value === valor;
  });

  if (opcao) opcao.textContent = rotulo;
}

function valoresUnicos(campo, transformar) {
  const valores = obras
    .map(function (obra) {
      const valor = obra[campo];
      return transformar ? transformar(valor) : valor;
    })
    .filter(Boolean);

  return [...new Set(valores)].sort();
}

async function iniciar() {
  try {
    const resposta = await fetch('data/obras-normalizado.json');
    if (!resposta.ok) throw new Error(resposta.status);

    const json = await resposta.json();
    const meta = json.meta;
    obras = json.obras;
    indexar(obras);
    identificarTitulosRepetidos();

    opcoes('situacao', valoresUnicos('situacaoOriginal'));
    opcoes('ano', valoresUnicos('ano').reverse());
    opcoes('orgao', valoresUnicos('orgao', agruparOrgao));

    const situacoesGeo = [...new Set(
      obras.flatMap(function (obra) {
        return obra.situacoesGeoPB;
      })
    )].sort();

    opcoes('geopb', situacoesGeo, function (situacao) {
      return obras.filter(function (obra) {
        return obra.situacoesGeoPB.includes(situacao);
      }).length;
    });

    const totalComGeo = obras.filter(function (obra) {
      return obra.temGeoPB;
    }).length;
    const totalMultiGeo = obras.filter(function (obra) {
      return obra.situacoesGeoPB.length > 1;
    }).length;

    rotularOpcao('geopb', 'com', `Com dados do GeoPB (${totalComGeo})`);
    rotularOpcao('geopb', 'multi', `Com múltiplas situações no GeoPB (${totalMultiGeo})`);

    $('coleta').textContent = data(meta.dataColeta);
    $('coleta-geopb').textContent = data(meta.dataColetaGeoPB);
    $('ultima-conclusao').textContent = data(meta.ultimaConclusaoRegistrada);
    $('total').textContent = valorResumido(meta.valorTotalContratosUnicos);
    $('total-exato').textContent = `Valor exato: ${moeda(meta.valorTotalContratosUnicos)}`;

    const totalConcluidas = obras.filter(function (obra) {
      return obra.situacaoOriginal === 'Concluída';
    }).length;
    const totalPrazo = obras.filter(function (obra) {
      return obra.prazoUltrapassadoNaColeta;
    }).length;
    const formatarNumero = function (valor) {
      return valor.toLocaleString('pt-BR');
    };

    $('indicadores').innerHTML = [
      [formatarNumero(meta.totalObrasUnicas), 'obras'],
      [formatarNumero(meta.totalContratosUnicos), 'contratos únicos'],
      [formatarNumero(totalConcluidas), 'com situação “Concluída”'],
      [formatarNumero(totalPrazo), 'com prazo previsto ultrapassado e sem conclusão informada'],
    ]
      .map(function (indicador) {
        return `<li><strong>${indicador[0]}</strong> ${indicador[1]}</li>`;
      })
      .join('');

    $('filtros').addEventListener('input', aplicar);
    $('filtros').addEventListener('submit', function (evento) {
      evento.preventDefault();
    });
    $('filtros').addEventListener('reset', function () {
      setTimeout(aplicar);
    });

    $('mais').addEventListener('click', function () {
      visiveis += PAGINA;
      desenhar();
    });

    $('lista').addEventListener('click', function (evento) {
      const botaoClicado = evento.target.closest('button[data-id]');
      if (!botaoClicado) return;

      const obraEncontrada = obras.find(function (obra) {
        return obra.obraId === botaoClicado.dataset.id;
      });

      abrir(obraEncontrada, meta.dataColeta);
    });

    $('detalhe').addEventListener('click', function (evento) {
      const modal = $('detalhe');

      // Clique no fundo escuro (fora do retângulo do modal) fecha
      if (evento.target === modal) {
        const retangulo = modal.getBoundingClientRect();
        const fora = evento.clientX < retangulo.left || evento.clientX > retangulo.right ||
          evento.clientY < retangulo.top || evento.clientY > retangulo.bottom;

        if (fora) {
          modal.close();
          return;
        }
      }

      const botaoClicado = evento.target.closest('.botao-copiar');
      if (!botaoClicado) return;

      copiarLinkObra(botaoClicado);
    });

    // Ao fechar o modal (botão, Esc ou clique fora), tira o ?obra da URL
    $('detalhe').addEventListener('close', function () {
      const url = new URL(window.location.href);
      if (!url.searchParams.has('obra')) return;

      url.searchParams.delete('obra');
      history.replaceState(null, '', url);
    });

    aplicar();

    // Se a página foi aberta com ?obra=..., abre o modal dessa obra
    const obraIdUrl = new URLSearchParams(window.location.search).get('obra');
    if (obraIdUrl) {
      const obraInicial = obras.find(function (obra) {
        return obra.obraId === obraIdUrl;
      });

      if (obraInicial) abrir(obraInicial, meta.dataColeta);
    }
  } catch (erro) {
    console.error(erro);
    $('contagem').textContent = 'Não foi possível carregar os dados. Abra o projeto por um servidor local (não por file://) e recarregue.';
  }
}

iniciar();
