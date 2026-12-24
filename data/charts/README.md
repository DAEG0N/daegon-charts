# Charts congelados (histórico publicado)

Histórico publicado dos charts do daegon-charts em JSON, para o site e para o
gerador automático a partir de 2027 consumirem sem depender da planilha.
Exportado em 24/12/2026, somente leitura, das abas dos charts da planilha do
site. Nenhum ID de planilha, chave ou scrobble bruto entra nestes arquivos,
só os agregados já publicados nos charts.

Cobertura: sábados de 24/06/2017 a 19/12/2026 (última semana publicada no
momento da exportação). A semana de 26/12/2026 ainda é feita com planilha e
02/01/2027 é a primeira automática; o estado inicial abaixo já está pronto
para rolar por essas duas semanas.

## Layout

```
data/charts/
  manifest.json            catálogo: charts, datas, arquivos, contagens
  validation.json          validações executadas na exportação
  state.json               índice do estado inicial
  state/<slug>.json        acumulados por item, por chart
  building.json            exemplo provisório da semana em formação
  history/<slug>/<ano>.json  semanas e entradas, por chart e ano (2017–2026)
```

Charts (slug, aba de origem, tamanho nominal):

| slug | chart | aba | tamanho |
|---|---|---|---|
| `daegon-100` | Daegon 100 | Hot 100 Songs | 100 |
| `top-100-albums` | Top 100 Albums | Top 100 Albums | 100 |
| `artist-50` | Artist 50 | Top 50 Artists | 50 |
| `radio-songs` | Radio Songs | Top 40 Radio | 40 |
| `streaming-songs` | Streaming Songs | Streaming Songs | 50 |
| `digital-songs-sales` | Digital Songs Sales | Digital Songs Sales | 50 |
| `top-streaming-albums` | Top Streaming Albums | Top Streaming Albums | 50 |
| `top-album-sales` | Top Album Sales | Top Album Sales | 50 |

## Decisão de divisão e tamanhos medidos

Um arquivo por chart e ano: a página de um chart carrega só o ano da semana
exibida, e o gerador lê só `state/` mais a semana nova. Tamanhos reais da
exportação de 24/12/2026 (bytes exatos por arquivo estão no `manifest.json`,
que é a fonte autoritativa; estes números são o retrato desta exportação):

- `history/`: 80 arquivos, 46.892.373 bytes no total (5.614.445 em gzip).
  Maior arquivo: `history/daegon-100/2022.json`, 1.359.462 bytes. Anos
  completos do Daegon 100 ficam entre 1,27 e 1,36 MB; Top 100 Albums entre
  1,03 e 1,12 MB; charts de 50 posições entre 0,42 e 0,55 MB; Radio Songs
  perto de 0,32 MB. 2017 e 2019 são menores (ano parcial e hiato, abaixo).
- `state/`: 8 arquivos, 6.090.248 bytes (1.103.807 em gzip). Maior:
  `state/daegon-100.json`, 1.598.082 bytes, 6.900 itens.
- `manifest.json`: 61.124 bytes (inclui a lista de datas de cada chart, para
  o seletor de semana não precisar abrir os arquivos de histórico).
- `building.json`: 84.413 bytes. `state.json`: 1.110 bytes.
  `validation.json`: 7.079 bytes.
- Total: 92 JSONs, 53.136.347 bytes brutos, 6.737.457 em gzip.

JSON é compacto (sem indentação) porque é dado de máquina; o formato abaixo
é o contrato.

## Formato do histórico (`format_version: 1`)

`history/<slug>/<ano>.json`:

```json
{
  "format_version": 1,
  "chart": "daegon-100",
  "title": "Daegon 100",
  "year": 2026,
  "weeks": [
    {"date": "2026-12-19", "entries": [ /* entradas da semana */ ]}
  ]
}
```

Entrada (campos ausentes quando não se aplicam ao chart ou não há valor):

| campo | tipo | significado |
|---|---|---|
| `rank` | int | posição na semana |
| `title` | string | música ou álbum (ausente no Artist 50) |
| `artist` | string | artista, como publicado |
| `album` | string | álbum da música, quando a aba tem essa coluna |
| `movement` | string | marca publicada na aba (`NEW`, `RE`, `0`, setas...), preservada como veio; o site pode derivar a própria a partir de `last_week` |
| `last_week` | int ou null | posição na semana anterior; null em estreia/reentrada |
| `peak` | int | melhor posição até aquela semana, como publicado |
| `weeks` | int | semanas acumuladas até aquela semana, como publicado |
| `weeks_at_1` | int | semanas no nº 1 até ali; ausente significa 0 |
| `metrics` | objeto | componentes da semana: `sales`, `streams`, `airplay`, `spins`, `audience` conforme o chart; no Artist 50, `songs_points`/`albums_points`/`radio_points` |
| `points` | número | Daegon 100 e Artist 50 (Artist Points 0-100) |
| `units` | número | Daegon 100 e Top 100 Albums |
| `totals` | objeto | acumulados publicados até ali: `units`, `sales`, `streams` ou `points` (Artist 50) conforme o chart |
| `certification` | string | certificação publicada (símbolos de disco/diamante); ausente quando não há |

Números já vêm convertidos do formato pt-BR da planilha (`28.000` vira
`28000`). As colunas de variação percentual dos componentes não foram
exportadas porque são deriváveis da semana anterior. A data fica uma vez por
semana e o chart uma vez por arquivo, sem duplicação por entrada.

## Manifesto (`manifest.json`)

`format_version`, `generated_at`, `first_date`/`last_date` gerais,
`next_chart_date` (2026-12-26), `first_automatic_date` (2027-01-02),
`state_index`, `building_file`, `validation_file`, `history_layout`,
`pre_2017_extension` e `charts[]`. Cada chart traz `slug`, `title`, `kind`
(`song`/`album`/`artist`), `size`, `source_tab`, `first_date`, `last_date`,
`weeks`, `entries`, `dates` (todas as semanas disponíveis, ISO),
`history_files[]` (path, ano, semanas, entradas, bytes), `state_file` e
`state_items`.

## Estado inicial (`state.json` + `state/<slug>.json`)

Acumulados por item até 19/12/2026, derivados do histórico inteiro, para o
gerador rolar sem recontar história. `state.json` é o índice (path, itens,
bytes e `as_of` por chart). Cada `state/<slug>.json` tem `as_of`,
`next_chart_date`, `first_automatic_date` e `items[]`:

| campo | significado |
|---|---|
| `title`, `artist`, `album` | identificação como na última aparição (`title` ausente no Artist 50; `album` é o último álbum publicado da música) |
| `peak`, `peak_date` | melhor posição (menor entre o publicado e o observado) e primeira data em que o item ocupou essa posição no histórico |
| `weeks` | semanas acumuladas publicadas na última aparição (conferiu com a contagem de entradas em 100% dos itens, ver validações) |
| `weeks_at_1` | semanas no nº 1 acumuladas |
| `first_date`, `last_date`, `last_rank` | estreia, última aparição e posição nela |
| `totals` | últimos acumulados publicados (`units`/`sales`/`streams`) |
| `certification` | última certificação publicada, quando há |

Itens por chart: daegon-100 6.900; digital-songs-sales 7.196;
streaming-songs 4.116; top-100-albums 3.345; top-album-sales 3.244;
top-streaming-albums 1.557; artist-50 1.294; radio-songs 1.034.

Como rolar: ao fechar uma semana nova, para cada entrada o gerador procura o
item por título+artista (só artista no Artist 50), soma 1 em `weeks` (e em
`weeks_at_1` se rank 1), atualiza `peak`/`peak_date`, `last_date`,
`last_rank`, `totals` e `certification`, e cria item novo para estreias.
`last_week` da semana nova é `last_rank` somente se `last_date` for a semana
imediatamente anterior; senão é estreia (`first_date` igual à semana nova)
ou reentrada. A semana de 26/12/2026, ainda feita com planilha, precisa ser
aplicada ao estado antes de gerar 02/01/2027.

## Building (`building.json`)

Semana em formação, para a página building. O arquivo atual é um **exemplo
provisório** (`status: "example_provisional"`, `provisional: true`) gerado da
última semana oficial, só para a página funcionar já: posições, componentes,
points e units são os de 19/12/2026, com `movement: 0`. Não é previsão. O
gerador substitui o arquivo a cada coleta durante a semana de contagem,
mantendo o formato e trocando `status` para o valor que ele adotar
(ex.: `"building"`), com `provisional: true` até o fechamento.

Campos do arquivo: `format_version`, `status`, `provisional`, `note`,
`based_on_last_official`, `chart_date` (sábado da semana em formação),
`tracking_window` (`start`, `end`, `rule`: sexta a quinta, publica no
sábado), `closes_at` (fim da quinta de contagem, com fuso), `publishes_on`,
`first_automatic_date`, `generated_at` e `charts[]` com `chart`, `title` e
`entries[]`. Cada entrada:

| campo | significado |
|---|---|
| `position` | posição provisória |
| `title`, `artist`, `album` | identificação (`title` ausente no Artist 50) |
| `last_week` | posição na última semana oficial, ou null |
| `movement` | `last_week - position` (positivo subiu); null em estreia/reentrada provisória |
| `peak`, `weeks`, `weeks_at_1` | acumulados já incluindo a semana em formação |
| `components` | componentes parciais da semana (`sales`, `streams`, `airplay`, `spins`, `audience` conforme o chart) |
| `points`, `units` | quando o chart tem |

No exemplo, `chart_date` é 2026-12-26, contagem de 18 a 24/12/2026,
fechamento 2026-12-24T23:59:59-03:00 e publicação em 26/12/2026. Os 8 charts
estão incluídos com o tamanho cheio (100/100/50/40/50/50/50/50).

## Histórico 2000–2017: ponto de extensão

Não incluído. Na fonte acessível em 24/12/2026 não há aba semanal anterior a
24/06/2017: as 8 abas dos charts começam nessa data, e as abas auxiliares
mais antigas (`Geral`, a partir de 18/06/2017, e `Geral_Albuns`, a partir de
24/06/2017) são recortes parciais do mesmo período, não o histórico
2000–2017. Se essa fonte aparecer, o caminho sem quebrar nada é: adicionar
`history/<slug>/<ano>.json` para anos anteriores a 2017 no mesmo formato,
registrar os arquivos e datas no `manifest.json` (campo
`pre_2017_extension` marca o status) e recalcular `state/` com o script de
exportação, porque peak, weeks e totais dos itens antigos mudam.

## Validações executadas (detalhe em `validation.json`)

- Semanas e entradas por chart: daegon-100 484/48.400; top-100-albums
  483/47.869; artist-50 484/24.187; radio-songs 484/19.360;
  streaming-songs 484/24.200; digital-songs-sales 484/24.151;
  top-streaming-albums 483/24.134; top-album-sales 483/23.059.
- Todas as datas são sábados, de 2017-06-24 a 2026-12-19 nos 8 charts.
- Zero duplicatas de data+rank e zero semanas com rank faltando na sequência
  (toda semana é 1..N contínuo). Zero linhas com erro de parse.
- Última semana confere com o publicado: os nº 1 de 19/12/2026 exportados
  batem com a cauda local das abas (Daegon 100 e Radio e Streaming:
  "hate that i made you love me", Ariana Grande; Top 100 Albums e Top Album
  Sales: "you seem pretty sad for a girl so in love", Olivia Rodrigo;
  Artist 50: Ariana Grande; Digital: "stupid song", Olivia Rodrigo; Top
  Streaming Albums: "WOR$T GIRL IN AMERICA", Slayyyter), com a mesma
  contagem de entradas por chart.
- Estado: em todos os itens dos 8 charts, o `weeks` publicado na última
  aparição é igual à contagem de entradas do item no histórico exportado
  (0 divergências), então o estado pode rolar sem ajuste.

Achados preservados como publicados, sem correção silenciosa:

- Hiato no começo de 2019: não há semana de 26/01 a 13/04/2019 (12 sábados)
  em nenhum chart. Os charts de álbuns (top-100-albums,
  top-streaming-albums, top-album-sales) também não têm 19/01/2019
  (13 sábados faltantes), e digital-songs-sales tem só 1 entrada em
  19/01/2019. É o que a fonte tem; se foi pausa real dos charts, está certo.
- Semanas iniciais menores que o tamanho nominal: artist-50 com 37 em
  24/06/2017, top-streaming-albums com 34 na mesma data, top-100-albums com
  menos de 100 em 20 semanas iniciais e top-album-sales com menos de 50 em
  90 semanas (crescendo de 15 até 50). Preservado como publicado.

## Como reexportar

Script: `tools/chart-automation/export_history.py` (somente leitura da fonte,
não publica). O ID da planilha não fica no script nem nos JSONs; ele entra
pela variável de ambiente na hora de rodar:

```
DAEGON_SHEETS_ID=<id> python3 tools/chart-automation/export_history.py
```

Alternativa offline, com dumps locais completos das abas no formato
`{"header": [...], "rows": [[...]]}`:

```
python3 tools/chart-automation/export_history.py --source-dir <dir>
```

Ele regera `history/`, `state/`, `state.json`, `building.json`,
`manifest.json` e `validation.json` neste diretório (ou em `--out`). Este
README é manual e não é sobrescrito; se reexportar depois de uma semana
nova, atualize os números daqui ou confie no `manifest.json`.
