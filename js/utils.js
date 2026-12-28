const NAO_INFORMADO = 'Não informado pela fonte';

// Retorna o texto original ou o aviso padrão quando o campo está vazio
export function texto(valor) {
  return valor || NAO_INFORMADO;
}

export function moeda(valor) {
  if (valor === null) return NAO_INFORMADO;
  return valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export function data(valor) {
  if (!valor) return NAO_INFORMADO;
  const partes = valor.split('-');
  return partes.reverse().join('/');
}

// Remove acentos e deixa tudo em minúsculas para facilitar a busca
export function semAcento(valor) {
  return String(valor ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

// Escapa caracteres especiais antes de colocar texto no HTML
export function esc(valor) {
  return String(valor).replace(/[&<>"']/g, function (caractere) {
    return `&#${caractere.charCodeAt(0)};`;
  });
}

// Só cria link para endereços http/https
export function link(url, rotulo) {
  if (!/^https?:\/\//.test(url ?? '')) return '';
  return `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(rotulo)}</a>`;
}

// Junta "Prefeitura Municipal" com "Prefeitura Municipal de Campina Grande" no filtro e na exibição
export function agruparOrgao(orgao) {
  if (!orgao) return orgao;

  const normalizado = semAcento(orgao).trim();
  if (normalizado === 'prefeitura municipal' || normalizado === 'prefeitura municipal de campina grande') {
    return 'Prefeitura Municipal de Campina Grande';
  }

  return orgao;
}

const SIGLAS = new Set([
  'ad', 'adm', 'bndes', 'br', 'caps', 'cbuq', 'cei', 'cnpj', 'codecom', 'cpf', 'cras',
  'creas', 'emef', 'emei', 'emlur', 'fnde', 'fgts', 'iphan', 'iptu', 'itbi', 'ldb',
  'ong', 'osc', 'pac', 'pb', 'pne', 'procon', 'sad', 'samu', 'secob', 'srp', 'sus',
  'ubs', 'upa', 'upae', 'usf',
]);

const NUMEROS_ROMANOS = new Set(['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x', 'xi', 'xii']);

const CONECTORES = new Set([
  'a', 'as', 'ao', 'aos', 'ate', 'com', 'da', 'das', 'de', 'do', 'dos', 'e', 'em',
  'entre', 'na', 'nas', 'no', 'nos', 'o', 'os', 'para', 'por', 'sem', 'sob', 'sobre',
]);

function formatarPedaco(parte, primeira) {
  if (!parte) return parte;
  if (/^\d+$/.test(parte)) return parte;

  const minuscula = parte.toLocaleLowerCase('pt-BR');
  const chave = semAcento(minuscula);

  if (SIGLAS.has(chave)) return minuscula.toUpperCase();
  if (NUMEROS_ROMANOS.has(chave)) return minuscula.toUpperCase();
  if (!primeira && CONECTORES.has(chave)) return minuscula;
  if (chave === 'nº' || chave === 'n°') return minuscula;

  return minuscula.charAt(0).toLocaleUpperCase('pt-BR') + minuscula.slice(1);
}

// Formata uma palavra mantendo pontuação, siglas, romanos e abreviações
function formatarPalavra(palavra, primeira) {
  // Abreviações com ponto, como "e.m.e.f." ou "e."
  if (/^(?:[a-zà-ÿ]\.)+$/i.test(palavra)) return palavra.toUpperCase();

  const prefixo = palavra.match(/^[^\p{L}\p{N}]*/u)[0];
  const resto = palavra.slice(prefixo.length);
  const sufixo = resto.match(/[^\p{L}\p{N}]*$/u)[0];
  const nucleo = resto.slice(0, resto.length - sufixo.length);

  if (!nucleo) return palavra;

  const partes = nucleo.split(/([\/-])/u).map(function (parte) {
    if (parte === '/' || parte === '-') return parte;
    return formatarPedaco(parte, primeira);
  });

  return prefixo + partes.join('') + sufixo;
}

// Coloca nomes próprios com maiúscula, preservando siglas, romanos e conectivos
function formatarTitulo(texto) {
  const palavras = String(texto ?? '').replace(/\s+/g, ' ').trim().split(' ');
  let forcarMaiuscula = true;

  const formatadas = palavras.map(function (palavra) {
    if (/^[-–—|:;]+$/.test(palavra)) {
      forcarMaiuscula = true;
      return palavra;
    }

    const formatada = formatarPalavra(palavra, forcarMaiuscula);
    forcarMaiuscula = /[:;!?]$/.test(palavra);
    return formatada;
  });

  return formatadas.join(' ');
}

const PREFIXOS_TITULO = [
  /^objeto\s*:\s*/,
  // "Concorrência, ... cujo objeto é a contratação de empresa..."
  /^.*?\bcujo objeto (?:e|eh)\s+(?:a\s+)?/,
  // "Contratação de empresa especializada ... para ..."
  /^contratacao de empresa(?: especializada)?(?: de engenharia(?: especializada)?)?(?: em [^,;]+?)?(?:, por meio de [^,]+?,)?\s+para\s+(?:a\s+)?/,
  /^contratacao de empresa(?: especializada)?(?: de engenharia(?: especializada)?)?(?:\s+em\s+)?/,
  // "Execução de obra de ...", "Execução da ...", "Execução de ..."
  /^execucao (?:de|da|do|dos|das) obras? (?:de|da|do|dos|das) /,
  /^execucao (?:de|da|do|dos|das) /,
];

const FINAIS_TITULO = [
  /,?\s*(?:no|do|em)\s+munic[ií]pio\s+de\s+campina\s+grande(?:\s*[-\/–]\s*pb)?(?:\s*,?\s*estado\s+da\s+para[ií]ba)?\s*\.?\s*$/i,
  /,?\s*(?:na|da|em)\s+cidade\s+de\s+campina\s+grande(?:\s*[-\/–]\s*pb)?(?:\s*,?\s*estado\s+da\s+para[ií]ba)?\s*\.?\s*$/i,
  /,?\s*(?:em|de)\s+campina\s+grande(?:\s*[-\/–]\s*pb)?(?:\s*,?\s*estado\s+da\s+para[ií]ba)?\s*\.?\s*$/i,
  /,?\s*estado\s+da\s+para[ií]ba\s*\.?\s*$/i,
  // Trechos finais de endereço/empresa que já aparecem em outros campos
  /,?\s*localizad[ao]\s+.*$/i,
  /,?\s*com\s+localiza[cç][aã]o\s+na\s+.*$/i,
  /,?\s*compreendendo\s+.*$/i,
  /,?\s*junto\s+(?:à|a)\s+empresa\s+.*$/i,
];

// Tira expressões burocráticas do começo e finais de localização apenas na exibição do card
export function tituloCard(objetoCompleto) {
  const original = String(objetoCompleto ?? '').replace(/\s+/g, ' ').trim();
  if (!original) return '';

  let titulo = original.normalize('NFC');

  for (let rodada = 0; rodada < 5; rodada++) {
    const comparacao = semAcento(titulo);
    let removeu = false;

    for (const prefixo of PREFIXOS_TITULO) {
      const encontrado = comparacao.match(prefixo);
      if (encontrado && encontrado[0].length < titulo.length) {
        titulo = titulo.slice(encontrado[0].length).trim();
        removeu = true;
        break;
      }
    }

    if (!removeu) break;
  }

  const comparacaoSemPrefixo = semAcento(titulo);

  // Título repetido de infraestrutura: resume antes de acrescentar a rua
  if (
    comparacaoSemPrefixo.startsWith('infraestrutura e mobilidade urbana, compreendendo os servicos de pavimentacao') &&
    comparacaoSemPrefixo.includes('drenagem')
  ) {
    return 'Pavimentação e drenagem';
  }

  for (const final of FINAIS_TITULO) {
    titulo = titulo.replace(final, '').trim();
  }

  // Remove menção ao município quando ela aparece no meio do título
  titulo = titulo.replace(
    /,?\s*(?:no|do)\s+munic[ií]pio\s+de\s+campina\s+grande(?:\s*[-\/–]\s*pb)?/gi,
    ''
  );

  titulo = titulo.replace(/^[,;:\s-]+/, '').replace(/[,;\s-]+$/, '').trim();
  if (!titulo) return formatarTitulo(original);

  // Se ainda ficou muito longo, fica com o primeiro trecho completo antes da pausa
  if (titulo.length > 130) {
    const pausa = titulo.search(/[;,]/);
    if (pausa >= 45) titulo = titulo.slice(0, pausa).trim();
  }

  return formatarTitulo(titulo);
}

// Pega a primeira parte do endereço para diferenciar títulos repetidos
export function tituloLocal(localizacao) {
  let local = String(localizacao ?? '').replace(/\s+/g, ' ').trim();
  if (!local) return '';

  const partes = local.split(',').map(function (parte) {
    return parte.trim();
  }).filter(Boolean);

  let primeiraParte = partes[0] || '';
  // Em endereços muito curtos ("Sítios Jorge"), usa também o trecho seguinte
  if (partes.length > 1 && primeiraParte.split(/\s+/).length <= 2) {
    primeiraParte = `${primeiraParte}, ${partes[1]}`;
  }

  local = primeiraParte.replace(/[.;]+$/g, '').trim();
  local = local.replace(/^rua\s*[:.]\s*/i, 'Rua ');
  local = local.replace(/^r\.\s*/i, 'R. ');

  const normalizado = semAcento(local).replace(/[^a-z0-9]+/g, ' ').trim();
  if (!normalizado || normalizado === 'campina grande' || normalizado === 'campina grande pb') return '';

  return formatarTitulo(local);
}
