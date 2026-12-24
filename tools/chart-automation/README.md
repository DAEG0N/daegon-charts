# Automação dos charts (tools/chart-automation)

Gerador e coletor dos charts do daegon-charts a partir de 2027, em Python
somente com a biblioteca padrão. Dormente até a primeira semana automática
(chart datado de sábado, 02/01/2027). Nada aqui publica nem commita: os
comandos escrevem arquivos locais e o workflow decide o que commitar.

## Regras

- Contagem **sexta a quinta**, fechamento quinta 23:59 America/Maceio,
  chart datado e publicado no **sábado** seguinte.
- **Sales** = scrobbles dos últimos 7 dias (a semana de contagem);
  **Streaming** = scrobbles dos últimos 28 dias (janela móvel de 4
  semanas). 1 scrobble = 1M nas unidades do chart.
- Points da música = `3·Sales + 2·Streaming + Airplay`;
  Units da música = `Sales + Streaming`;
  Units de álbum = `Sales + Streaming/2`. Artist 50 = Artist Points 0-100 derivados dos charts gerados: músicas peso 55 (pontos do Daegon 100), álbuns peso 35 (units do Top 100 Albums), rádio peso 10 (audiência do Radio Songs), cada componente normalizado pelo maior da semana, featured com metade, só quem está em pelo menos um dos três charts. Histórico inteiro recalculado em 24/12/2026 (`recalculate_artist_50.py`), legado em `data/charts/legacy/`.
- Single sem álbum vinculado fica fora dos charts de álbum (conta nos
  charts de música e no artista). EP conta como álbum.
- **Cadastro dinâmico:** uma faixa lançada como single pode depois ser
  vinculada a um álbum anunciado (ex.: "hate that i made you love me" em
  maio, álbum "petal" depois). A partir do vínculo ela conta para os
  charts de álbum. Semanas já publicadas nunca são reescritas.
- **Pré-venda:** todos os scrobbles das faixas do álbum feitos antes da
  data de lançamento entram no Sales da **primeira semana** do álbum no
  chart, uma única vez. O streaming do álbum conta só scrobbles a partir
  do lançamento dentro da janela de 28 dias. A pré-venda entra no Artist 50 só via units do álbum na estreia, sem bônus próprio. A pré-venda só dispara para álbum genuinamente novo (lançamento
  até 21 dias antes do fechamento e álbum ainda não visto no histórico);
  fora disso o caso vai para a fila de revisão em vez de inflar o Sales.
- **Radio:** `audience = anterior × 0,90 + spins × 10`, teto 100M
  (audience guardada em milhões, então spins×10 em unidades de 100k é
  spins×1M). **Os spins são PROVISÓRIOS:** o Apps Script original que os
  gerava ainda não apareceu, então `chart_automation/radio.py` usa uma
  regressão calibrada nas últimas 12 semanas publicadas de 2026
  (spins ≈ 0,144 + 0,031·streaming28 + 0,229·sales7 + 0,619·spins
  anterior). Isso está marcado no código e em todo payload gerado
  (`radio_spins_model.status =
  provisional_calibrated_pending_original_apps_script`, `spins_provisional:
  true` em cada linha do radio). Quando o Apps Script aparecer, trocar só
  `spins_model` em `radio.py`.

## Estrutura

- `chart_automation/rules.py` — janela sexta-quinta, fórmulas, certificações.
- `chart_automation/aggregate.py` — agregados diários de scrobbles e a
  matemática de sales/streaming/pré-venda por música, álbum e artista.
- `chart_automation/releases.py` — cadastro dinâmico, overrides e fila de
  revisão.
- `chart_automation/radio.py` — audience e spins provisórios (ver acima).
- `chart_automation/history.py` — histórico congelado em `data/charts/`
  (manifesto tolerante) e estado acumulado (peak, weeks, weeks at #1,
  totais, audience anterior, pré-vendas consumidas).
- `chart_automation/generate.py` — semana oficial, building provisório e
  validações.
- `chart_automation/collector.py` — coletor Last.fm.
- `chart_automation/cli.py` — comandos abaixo.
- `data/releases.json` — cadastro semeado da aba Releases da planilha
  (JSON compacto, versionado; ver "Corrigir um release").
- `data/releases_overrides.json` — correções manuais versionadas.
- `data/review_queue.json` — fila de revisão (novos/ambíguos).
- `data/scrobble_aggregates.json` — loja local de agregados do coletor
  (criada na primeira coleta; não existe ainda).
- `tests/` — testes com `unittest` da stdlib, dados sintéticos.
- `examples/sample_aggregates.json` — exemplo sintético para rodar local.

## Como rodar local

A partir de `tools/chart-automation/`:

```bash
python3 -m unittest discover -s tests -v        # testes
python3 -m chart_automation releases            # resumo do cadastro
python3 -m chart_automation generate --chart-date 2027-01-02 \
    --aggregates examples/sample_aggregates.json --dry-run
python3 -m chart_automation building \
    --aggregates examples/sample_aggregates.json --dry-run
python3 -m chart_automation validate --file out/2027-01-02.json
```

`--dry-run` escreve em `out/` e não toca manifesto, fila de revisão nem a
loja de agregados. Sem `--dry-run`, `generate` escreve a semana em
`../../data/charts/generated/AAAA-MM-DD.json`, registra a semana e o
estado acumulado no `../../data/charts/manifest.json` (preservando o
catálogo do histórico congelado) e anexa itens novos à fila de revisão;
`building` escreve `../../building/building.json`.
Todos os caminhos têm opção (`--history-dir`, `--out-dir`, `--out`,
`--aggregates`, `--releases`, `--overrides`, `--review-queue`).

## Coletor Last.fm e o secret

```bash
LASTFM_API_KEY=... python3 -m chart_automation collect \
    --chart-date 2027-01-02 --dry-run
LASTFM_API_KEY=... python3 -m chart_automation collect \
    --chart-date 2027-01-02
```

- A chave vem **só** da variável de ambiente `LASTFM_API_KEY` (secret do
  GitHub Actions em produção). Nunca em código, arquivo ou chat. Sem a
  chave o coletor falha com mensagem clara e não escreve nada. Erros da
  API são limpos da chave antes de imprimir.
- Usuário padrão `dantaswt` (`--user` troca). Método
  `user.getRecentTracks`, paginação com `limit=200`, janela exata por
  timestamps `[from, to)` em America/Maceio, retry limitado com backoff
  (429/5xx e erros transitórios da API), teto de páginas com falha clara
  em vez de coleta parcial silenciosa.
- Com `--chart-date`, coleta os 28 dias de streaming até o fechamento da
  quinta. `--lookback-days N` estende o início: **na primeira coleta use
  um lookback longo** (ex.: 400) para semear a pré-venda de singles ainda
  não vinculados a álbum, porque a pré-venda soma scrobbles anteriores ao
  lançamento do álbum. Depois disso a loja acumula os agregados diários
  semana a semana.
- Só agregados diários por (faixa, artista, campo Album) são guardados;
  o histórico bruto de scrobbles é descartado após agregar. Recoletar a
  mesma janela é idempotente (dias totalmente cobertos são substituídos,
  dias de borda fundem pelo máximo, nunca duplicam).
- `--dry-run` escreve `data/scrobble_aggregates.dry-run.json` (ou
  `--out`) e não toca a loja. Coleta vazia é recusada.

## Formatos

**Agregados** (`daegon-scrobble-aggregates/v1`), saída do coletor e
entrada do gerador:

```json
{"format": "daegon-scrobble-aggregates/v1",
 "source": {"kind": "lastfm", "user": "dantaswt"},
 "window": {"from": "<iso>", "to": "<iso>"},
 "days": [{"date": "2026-12-31",
           "tracks": [{"track": "...", "artist": "...", "album": "...",
                       "count": 3, "first_at": "<iso>"}]}]}
```

Datas são dias locais America/Maceio. Também aceito, para arquivos
manuais: `{"scrobbles": [{track, artist, album, date|uts, count?}]}` ou
uma lista pura desses itens.

**Semana gerada** (`daegon-chart-week/v1`, em `data/charts/AAAA-MM-DD.json`):
`chart_date`, `status: "official"`, janelas de contagem e streaming,
`radio_spins_model` (provisório), `detections`, `review_queue_additions`,
`warnings`, `state_after` (pré-vendas consumidas e álbuns vistos na
semana) e `charts` com `daegon_100` (100), `top_100_albums` (100),
`artist_50` (50), `streaming_songs` (50), `digital_songs_sales` (50),
`top_streaming_albums` (50), `top_album_sales` (50) e `radio_songs` (40).
Empate no Digital Songs Sales resolve pela ordem do primeiro scrobble na
janela de 7 dias; os demais desempates são determinísticos (métrica
seguinte, depois chave).

**Building** (`daegon-building-chart/v1`): mesmo formato de `charts`, com
`status: "provisional"`, `progress` da semana e fechamento. Sales conta
desde a sexta, streaming é a janela móvel de 28 dias até hoje, airplay é
projeção. Não muda estado nem consome pré-venda.

**Histórico congelado** (`data/charts/`): o gerador consome o layout da
exportação do histórico, manifesto catálogo com `charts[].dates` e
`state_file` por chart, acumulados em `state/<slug>.json` (slugs com
hífen: `daegon-100`, `top-100-albums`, `artist-50`, `radio-songs`) e
semanas em `history/<slug>/<ano>.json`. Nesse layout totais e audience
vêm na escala da planilha (×1000) e são convertidos para milhões na
leitura; audience/spins do radio vêm da semana mais recente de
`history/radio-songs/`. Semanas geradas pela automação ficam em
`generated/AAAA-MM-DD.json` e o estado do gerador em
`manifest["generator_state"]` (peak/weeks/weeks_at_1/total_units/
last_rank/last_date por chart, radio, pré-vendas consumidas, álbuns
vistos), sem apagar o catálogo da exportação. A leitura também tolera o
formato direto `weeks` + `state.charts.<chart>.entries`, semanas como
strings de data, entries como mapa `{chave: {...}}`, nomes alternativos
de campos e manifesto ausente (estado derivado do arquivo de semana mais
recente). O que faltar vira warning, não crash.

## Validações (semana oficial)

Data tem que ser sábado; agregados precisam cobrir o fechamento da quinta
(`--allow-partial` força); semana sem scrobbles ou chart principal vazio é
recusada; semana já presente no histórico é recusada (nunca gerar semana
vazia ou repetida); ranks contíguos, sem duplicatas, points/units
recalculados, audience dentro do teto. Falha de validação não escreve
arquivo nenhum. Escrita é atômica (temporário + rename).

## Corrigir um release

Sem planilha: edite `data/releases_overrides.json` e commite. Operações:
`add_release` (registrar lançamento novo), `link_track` (vincular single a
álbum; a pré-venda passa a contar), `unlink_track`, `rename_album`
(edição deluxe vira alias do álbum base), `set_type` (Album/Single/EP) e
`set_release_date` (controla pré-venda e streaming pós-lançamento).

Detecção automática: quando o campo Album dos scrobbles de uma faixa deixa
de ser o título do single e vira um álbum/EP conhecido do cadastro, o
vínculo é feito sozinho e registrado em `detections`. Nome de álbum
desconhecido, faixa mudando de álbum, tipo desconhecido e álbum chartando
fora do cadastro vão para `data/review_queue.json`. Álbum desconhecido
conta como álbum enquanto aguarda revisão (era o comportamento da
planilha, e um álbum novo não pode sumir do chart de estreia), mas a
faixa não é vinculada a ele, então pré-venda de single antigo só entra
depois da confirmação. Resolver é adicionar o override correspondente e
remover o item da fila.

Para ressemear o cadastro a partir de uma exportação da aba Releases:
`python3 -m chart_automation seed-releases --from Releases.json`
(guarda artista, álbum, tipo e data; duplicatas de (álbum, artista) ficam
com a última linha, como a planilha era lida).

## Reproduzir uma semana

```bash
python3 -m chart_automation generate --chart-date 2027-01-02 \
    --aggregates data/scrobble_aggregates.json \
    --history-dir /caminho/para/historico-antes-da-semana \
    --out-dir /tmp/reproducao --dry-run
```

Use um `--history-dir` com o estado anterior à semana (o manifesto guarda
o estado depois da última semana; para reproduzir uma semana antiga, monte
o histórico só com as semanas anteriores a ela). `--force` permite gerar
uma semana que já existe no histórico, só para reprodução em diretório
descartável. A geração é determinística para os mesmos agregados,
cadastro, overrides e histórico, exceto `generated_at`.
