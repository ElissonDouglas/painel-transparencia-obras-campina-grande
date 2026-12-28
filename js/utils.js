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

const PREFIXOS_TITULO = [
  /^contratacao de empresa(?: especializada)?(?:, por meio de sistema de registro de precos,)? para (?:a )?execucao (?:da obra|de obra|de obras|das obras) de /,
];

// Tira expressões burocráticas do começo e aplica sentence case apenas na exibição do card
export function tituloCard(objetoCompleto) {
  let titulo = String(objetoCompleto ?? '').replace(/\s+/g, ' ').trim();
  if (!titulo) return titulo;

  const tituloNormalizado = titulo.normalize('NFC');
  const comparacao = semAcento(tituloNormalizado);

  for (const prefixo of PREFIXOS_TITULO) {
    const encontrado = comparacao.match(prefixo);
    if (encontrado) {
      titulo = tituloNormalizado.slice(encontrado[0].length).trim();
      break;
    }
  }

  if (!titulo) return titulo;

  titulo = titulo.toLowerCase();
  return titulo.charAt(0).toUpperCase() + titulo.slice(1);
}
