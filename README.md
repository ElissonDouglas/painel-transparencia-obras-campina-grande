# Obras públicas de Campina Grande

Painel aberto para consultar as obras públicas de Campina Grande (PB) sem precisar garimpar planilhas e portais diferentes. A ideia é simples: reunir em um só lugar o que a Prefeitura informa no Portal da Transparência, o que aparece no Portal de Obras da SECOB e o que o TCE-PB registra no GeoPB — deixando claro de onde veio cada informação e o que a fonte não diz.

O projeto é acadêmico e independente (Atividade Extensionista do curso de ADS da UNINTER). **Não tem nenhum vínculo com a Prefeitura de Campina Grande ou com o TCE-PB.**

> **Site publicado:** https://transparencia-obras-campina-grande.vercel.app/

## Prints do painel

**Tela inicial (desktop)** — cabeçalho com o total contratado, busca e lista de obras:

<p align="center">
  <img src="docs/screenshots/desktop-inicio.png" alt="Tela inicial do painel no desktop, com o valor total contratado de R$ 973,2 milhões, busca e os primeiros cards de obras" width="900">
</p>

**Detalhes de uma obra (desktop)** — modal com o objeto completo, situação nas fontes, valores, contratos e links oficiais:

<p align="center">
  <img src="docs/screenshots/desktop-detalhes.png" alt="Modal de detalhes da obra 423/2026 com situação, órgão, datas, valor e botão para copiar o link" width="900">
</p>

**No celular** — a mesma tela inicial e o modal de detalhes, adaptados para telas pequenas:

<p align="center">
  <img src="docs/screenshots/mobile-inicio.png" alt="Tela inicial do painel no celular" width="240">
  &nbsp;&nbsp;
  <img src="docs/screenshots/mobile-detalhes.png" alt="Modal de detalhes de uma obra no celular" width="240">
</p>

## O que dá para fazer no painel

- **Buscar** por nome da rua, bairro, escola, empresa ou palavra do objeto (a busca ignora acentos e maiúsculas).
- **Filtrar** por situação informada pela Prefeitura, ano, órgão e situação no GeoPB, além de ordenar por data de início, nome ou valor.
- **Entender os números**: o total contratado soma cada contrato uma única vez, mesmo quando ele aparece em várias obras. Existe também um resumo do GeoPB por contrato, para obras que têm mais de um contrato vinculado.
- **Abrir os detalhes** de cada obra: objeto completo, localização, datas, valores, contratos, fiscais, documentos e links para as fichas oficiais no GeoPB e na SECOB.
- **Compartilhar uma obra**: o botão *Copiar link desta obra* gera um endereço com `?obra=...` que abre direto o modal daquela obra.
- **Baixar documentos** disponibilizados pelo GeoPB (projeto básico, ordem de serviço e planilha contratada), quando existirem.

## De onde vêm os dados

| Fonte | O que fornece | Data da coleta |
| :--- | :--- | :--- |
| Portal da Transparência de Campina Grande | Cadastro municipal das obras, situação, datas, valores e contratos | 21/12/2026 |
| Portal de Obras da SECOB | Objeto mais completo, empresa contratada, fiscal, distratos, portarias e valores atualizados (quando houver) | 21/12/2026 |
| GeoPB (TCE-PB) | Situação das obras e documentos, cruzados pelo **número do contrato** | 28/12/2026 |

O retrato atual da base tem:

- **1.229 obras únicas**, agrupadas a partir de 1.600 registros brutos (o mesmo contrato pode aparecer em várias obras, principalmente em atas de registro de preços).
- **394 contratos únicos**, que somam **R$ 973.238.422,88** em valores contratados.
- **511 obras** com situação “Concluída” na Prefeitura e **704 obras** com prazo previsto ultrapassado e sem conclusão informada.
- **96 obras** (94 contratos) com correspondência no GeoPB.
- A conclusão mais recente registrada pela Prefeitura é de **27/12/2021**.

Esses números mudam sempre que a base é atualizada — os valores acima são só um retrato da coleta atual.

## Como rodar na sua máquina

Você precisa de **Node.js 18+** (somente para regerar os dados) e de um servidor HTTP simples para abrir o site. Python 3 ou a extensão Live Server do VS Code funcionam bem.

```bash
# 1. (Opcional) regerar o JSON normalizado a partir das bases brutas
node scripts/normalizar-dados.js

# 2. Subir um servidor local na raiz do projeto
python -m http.server 8000
# ou, no Linux/macOS: python3 -m http.server 8000
```

Depois abra **http://localhost:8000** no navegador.

> Não abra o `index.html` direto pelo `file://`: o painel usa módulos ES e `fetch` para carregar o JSON, e isso é bloqueado nesse modo.

## Atualizar a base de dados

1. Substitua `data/obras-original.json` pela nova exportação do Portal da Transparência.
2. Substitua `data/geopb-cg.csv` pela nova exportação do GeoPB filtrada para Campina Grande (arquivo `;` em UTF-8).
3. Se a data de coleta do GeoPB mudar, ajuste `dataColetaGeoPB` em `scripts/normalizar-dados.js` (a data municipal vem do próprio JSON).
4. Rode `node scripts/normalizar-dados.js` para gerar `data/obras-normalizado.json`.
5. Abra o site localmente, confira os números do cabeçalho e os filtros, e só então faça o commit.

## Estrutura do projeto

```text
painel-obras/
├── index.html                  # Página única: cabeçalho, filtros, lista e modal de detalhes
├── vercel.json                 # Configuração para o deploy na Vercel
├── package.json                # Apenas { "type": "module" } para o Node tratar os .js como módulos
├── css/
│   └── style.css               # Estilos, selos, modal e ajustes para celular
├── js/
│   ├── app.js                  # Renderização, selos, modal, URL compartilhável e eventos
│   ├── filters.js              # Busca sem acento, filtros e ordenação
│   └── utils.js                # Moeda, data, escape de HTML, títulos dos cards e agrupamento de órgãos
├── scripts/
│   └── normalizar-dados.js     # Lê as bases brutas e monta o JSON consumido pelo site
├── data/
│   ├── obras-original.json     # Exportação bruta do Portal da Transparência
│   ├── geopb-cg.csv            # Exportação bruta do GeoPB (TCE-PB)
│   └── obras-normalizado.json  # Base tratada, é o arquivo que o site carrega
├── public/
│   ├── favicon.png             # Ícone do site
│   └── og-preview.png          # Imagem de preview ao compartilhar o link
├── docs/
│   ├── dicionario-dados.md     # Mapeamento dos campos e regras de normalização
│   └── screenshots/            # Prints usados neste README
└── HANDOFF.md                  # Contexto de desenvolvimento (documento de apoio)
```

O frontend nunca lê as bases brutas: ele consome apenas `data/obras-normalizado.json`.

## Publicação

### GitHub Pages

Em **Settings > Pages**, escolha **Deploy from a branch**, branch `main` e pasta `/(root)`. O site fica disponível em https://elissondouglas.github.io/painel-transparencia-obras-campina-grande/.

### Vercel

Basta importar o repositório com o preset **Other**. O `vercel.json` já deixa explícito que a saída é a raiz do projeto:

```json
{
  "framework": null,
  "outputDirectory": "."
}
```

Isso é necessário porque a Vercel usa `public/` como diretório de saída padrão quando essa pasta existe. Como `public/` guarda apenas o favicon e a imagem de preview, sem essa configuração o `index.html` e o restante do site ficariam de fora do deploy.

## Cuidados com os dados

Estas regras são o coração do projeto e não devem ser quebradas em alterações futuras:

- **Nada de dados inventados.** Campo sem informação aparece como “Não informado pela fonte”.
- **Nada de conclusões por conta própria.** O painel nunca rotula uma obra como “Atrasada”, “Paralisada” ou “Abandonada”. O texto da situação é sempre o original da fonte (`situacaoOriginal`).
- **Prazo vencido não é atraso.** Como a Prefeitura não registra conclusões desde 27/12/2021, obras com previsão vencida aparecem apenas com o aviso neutro “Prazo previsto ultrapassado”.
- **As fontes podem discordar.** Quando a Prefeitura e o GeoPB dizem coisas diferentes sobre a mesma obra, o card mostra o selo “Fontes divergem”. “Finalizada Administrativa ou Judicialmente” não é tratada como “Concluída”.
- **Valor vinculado não é custo da obra.** Em obras com vários contratos ou contratos compartilhados com outras obras, o valor exibido é a soma dos contratos vinculados, não o custo exclusivo daquela obra — e a interface avisa isso.
- **Nomes de fiscais são mantidos** por serem dados públicos de portaria; a base não contém CPF, e-mail ou telefone.

## Limitações conhecidas

- A base municipal está defasada: a última conclusão registrada é de 27/12/2021, então a situação de muitas obras pode não refletir o que acontece hoje.
- O cruzamento com o GeoPB é feito pelo número do contrato. Em contratos compartilhados, a ficha do GeoPB pode se referir a outra obra.
- O link do Portal da Transparência é o mesmo para todos os registros, porque o portal não oferece uma ficha por obra.
- A base não traz latitude e longitude preenchidas, então o painel ainda não tem mapa.
- O GeoPB é tratado por contrato: uma obra com vários contratos pode aparecer com mais de uma situação, e o painel explica isso no card e no modal.