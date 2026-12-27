# Automação dos charts do Daegon

Este documento descreve a automação que passa a gerar os charts a partir de 2027, sem a planilha manual. Nesta etapa tudo está **dormente**: nada publica sozinho até a ativação descrita abaixo, e nenhum chart oficial foi alterado.

## Linha do tempo

| Data | O que acontece |
| --- | --- |
| Sábado, 26/12/2026 | Última semana criada com planilha. |
| Sexta, 25/12/2026 | Começa a contagem da primeira semana automática (sexta a quinta). |
| Quinta, 31/12/2026, 23:59 (America/Maceio) | Fechamento da contagem da primeira semana automática. |
| Sábado, 02/01/2027 | Publicação da primeira semana automática, datada de 02/01/2027. |

A contagem de cada semana vai de sexta-feira 00:00 até quinta-feira 23:59, no fuso America/Maceio. A semana é datada do sábado seguinte ao fechamento e publicada nesse sábado. Durante a contagem, a página `/building/` mostra as posições provisórias se formando.

## Guarda pré-Last.fm

As semanas anteriores à era Last.fm são o arquivo histórico reconstruído de 01/01/2000 a 17/06/2017, em `data/charts/historical/`, e nunca são coletadas, geradas ou contadas por esta automação. A era Last.fm começa no chart datado de sábado, 24/06/2017, cuja contagem abre na sexta, 16/06/2017, às 00:00 (America/Maceio). O coletor corta qualquer janela nessa fronteira e recusa janela inteiramente anterior a ela, scrobble anterior à abertura nunca entra nos agregados, e o gerador e o building recusam chart datado antes de 24/06/2017, mesmo com `--force`.

## Como funciona

1. **Coletor/gerador** em `tools/chart-automation/` (CLI em Python). Lê os scrobbles do Last.fm do usuário `dantaswt` usando a chave guardada no secret `LASTFM_API_KEY`, aplica as regras de streaming, sales e radio da página About do site, resolve singles, álbuns e EPs pelo cadastro de releases e calcula pontos, unidades, certificações e posições.
2. **Dados gerados** em `data/charts/`:
   - `building.json`: estado provisório da semana em contagem, lido pela página `/building/`.
   - `generated/AAAA-MM-DD.json`: semana oficial fechada, datada do sábado.
   - `manifest.json`: índice das semanas oficiais e da semana mais recente.
3. **Página building** em `building/index.html` (rota `/building/`). Lê `/data/charts/building.json`, mostra posição provisória, movimento contra a última semana oficial, componentes parciais marcados como parciais/projeção, progresso da semana e contagem para o fechamento de quinta 23:59. Sem dados novos, ela mostra uma mensagem clara e não quebra. Nesta etapa ela não entra na navegação do site.
4. **Workflows** em `.github/workflows/`:
   - `chart-building.yml`: a cada 3 horas quando ativado, regenera o `building.json`.
   - `chart-weekly-close.yml`: no sábado de madrugada (America/Maceio), depois do fechamento de quinta 23:59, gera e publica a semana oficial datada daquele sábado, com repetições idempotentes no mesmo dia.

Os dois workflows validam os dados antes de qualquer commit, só commitam arquivos dentro de `data/charts/`, pedem rebuild do GitHub Pages no mesmo padrão dos workflows existentes do repositório e falham de forma visível, sem publicar dado quebrado, quando algo está errado.

### Interface assumida do CLI

Os workflows e a página foram escritos contra esta interface. Se o gerador final divergir, ajuste os workflows e este documento na mesma mudança.

```bash
# Provisório da semana em contagem
python tools/chart-automation/chart_automation.py building \
  --output data/charts/building.json [--dry-run]

# Fechamento oficial da semana datada do sábado informado
python tools/chart-automation/chart_automation.py close \
  --chart-date 2027-01-02 --output-dir data/charts [--dry-run]

# Validação (sai com código diferente de zero se algo estiver errado)
python tools/chart-automation/chart_automation.py validate --path data/charts/building.json
python tools/chart-automation/chart_automation.py validate \
  --chart-date 2027-01-02 --output-dir data/charts
```

Contrato esperado do CLI:

- Lê a chave da variável de ambiente `LASTFM_API_KEY` e o usuário de `LASTFM_USER` (padrão `dantaswt`). Nunca imprime a chave em log.
- Usa somente a biblioteca padrão do Python, ou declara dependências em `tools/chart-automation/requirements.txt` (os workflows instalam se o arquivo existir).
- Escreve os arquivos de forma atômica e só dentro de `data/charts/`.
- `--dry-run` gera e valida sem commitar nada (o commit é responsabilidade do workflow).
- `close` é idempotente: rodar de novo para uma semana já publicada não duplica nem altera a semana.
- `close` recusa semana oficial datada antes de 02/01/2027. Os workflows também recusam, em uma guarda própria, antes de chamar o CLI.

Formato esperado do `building.json` (a página tolera variações próximas, como `items` no lugar de `entries` ou um único chart na raiz):

```json
{
  "schemaVersion": 1,
  "status": "building",
  "provisional": true,
  "generatedAt": "2026-12-28T15:00:00-03:00",
  "week": {
    "chartDate": "2027-01-02",
    "previousChartDate": "2026-12-26",
    "trackingStart": "2026-12-25T00:00:00-03:00",
    "closesAt": "2026-12-31T23:59:59-03:00"
  },
  "charts": [
    {
      "id": "daegon-100",
      "name": "Daegon 100",
      "entries": [
        {
          "rank": 1,
          "title": "Exemplo",
          "artist": "Artista",
          "lastWeek": 3,
          "status": "charting",
          "components": { "streaming": 412.5, "radio": 96.2, "sales": 41.0 },
          "points": 1012.2
        }
      ]
    }
  ]
}
```

`lastWeek: null` com `status: "new"` é estreia, e com `status: "reentry"` é reentrada. Um exemplo completo e fictício fica em `building/example-building.json`, visível na página com `/building/?demo=1`.

## Cadastrar o secret LASTFM_API_KEY

A chave é cadastrada por você direto no GitHub. Não envie a chave em conversa, issue, commit ou arquivo do repositório.

1. Pegue a sua chave de API na sua conta do Last.fm, na página de API da conta (a chave associada ao seu usuário `dantaswt`).
2. Abra o repositório no GitHub e vá em **Settings**.
3. No menu lateral, abra **Secrets and variables** e depois **Actions**.
4. Na aba **Secrets**, clique em **New repository secret**.
5. Em **Name**, escreva exatamente `LASTFM_API_KEY`.
6. Em **Secret**, cole a chave e clique em **Add secret**.

Pronto. Os workflows leem a chave desse secret e falham com mensagem clara enquanto ele não existir. Para trocar a chave no futuro, repita o caminho e use a opção de atualizar o secret existente.

## Ativar os workflows

Os agendamentos ficam dormentes até a variável de ativação existir. A execução manual (`workflow_dispatch`) está sempre disponível e começa em modo dry-run, então testar não publica nada.

1. Cadastre o secret `LASTFM_API_KEY` como acima.
2. Confirme que o gerador em `tools/chart-automation/` e os dados históricos em `data/charts/` já estão na `main`.
3. Teste manualmente: aba **Actions**, workflow **Chart Building (provisional)**, botão **Run workflow**, mantendo **Dry run** marcado. Confira o log e a validação.
4. Repita o teste manual com **Chart Weekly Close (official)** em dry-run, informando `chart_date` de um sábado a partir de 02/01/2027.
5. Para ligar o automático, vá em **Settings**, **Secrets and variables**, **Actions**, aba **Variables**, clique em **New repository variable**, nome `CHART_AUTOMATION_ENABLED` e valor `true`.
6. A partir daí, o building roda a cada 3 horas e o fechamento roda no sábado de madrugada. Para desligar, apague a variável ou mude o valor para qualquer coisa diferente de `true`. Os agendamentos voltam a ficar dormentes na hora, sem apagar dados já publicados.

Guardas que continuam valendo mesmo depois de ativar:

- Semana oficial datada antes de 02/01/2027 nunca é publicada pela automação.
- Sem o secret `LASTFM_API_KEY`, os workflows falham de forma visível e não publicam nada.
- Dado inválido (JSON quebrado, ranks fora de sequência, chart vazio, manifesto sem a semana) bloqueia o commit.
- Se o gerador tocar em arquivo fora de `data/charts/`, o workflow recusa o commit.

O momento combinado para ativar é o início da contagem da primeira semana automática, sexta 25/12/2026, para o building já acompanhar a semana que fecha em 31/12/2026 e publica em 02/01/2027.

## Cadastro de releases automático

Sem planilha: release desconhecido ou sem tipo é resolvido na geração via
metadados do iTunes (sem chave), com classificação conservadora de Single,
EP e álbum por sufixo do nome e número de faixas, artista e nome conferidos
após normalização. Resolvido entra em
`tools/chart-automation/data/releases_auto.json` (versionado, commitado
pelos workflows) e a faixa é vinculada ao álbum, com a pré-venda dos
scrobbles anteriores ao lançamento entrando na estreia. Ambíguo, sem
correspondência ou com falha de rede vai para
`tools/chart-automation/data/review_queue.json` e conta como álbum enquanto
aguarda, como na planilha. Overrides manuais sempre vencem o automático.
Na fila herdada do teste de 26/12/2026, 49 de 88 álbuns distintos
resolveram sozinhos e a fila caiu de 367 para 136 itens (37 álbuns), em
geral lançamentos futuros, independentes brasileiros e nomes divergentes
das lojas.

## Corrigir um release

O cadastro de releases é dinâmico: uma faixa lançada como single pode depois ser vinculada a um álbum anunciado, e os streams dela passam a contar para o chart de álbuns, incluindo os feitos antes do lançamento do álbum como pré-venda na primeira semana dele.

Para corrigir um release (tipo errado, álbum vinculado errado, data errada):

1. Edite o cadastro de releases do gerador em `tools/chart-automation/` (o arquivo de cadastro que o CLI lê, por exemplo `releases.json`), ajustando tipo (`single`, `album` ou `ep`), álbum vinculado e datas. Não edite os JSONs gerados em `data/charts/` na mão, porque a próxima geração sobrescreve.
2. Rode o workflow **Chart Building** manualmente em dry-run e confira no log se a faixa passou a contar no chart certo.
3. Se a correção afeta uma semana oficial já publicada, reproduza a semana como na seção seguinte, primeiro em dry-run, conferindo a diferença antes de publicar.

## Álbuns com vários leads

Trilha, elenco, coletânea, colaboração, feat que vira lead e alias de
grafia (ex.: ROSÉ/Rosé no rosie) são cadastrados como `canonical_album`
em `tools/chart-automation/data/releases_overrides.json`: os plays de
todos os leads somam num álbum só. O crédito de exibição é o das
plataformas (Various Artists, elenco ou crédito oficial do lançamento,
ex.: Barbie The Album, Wicked e Encanto). `leads: null` funde qualquer
lead; uma lista de leads restringe a fusão para álbum homônimo de outro
artista nunca entrar. O crédito da plataforma também manda na contagem
(decisão de 26/12/2026): Various Artists, elenco ou crédito oficial é
quem conta no Artist 50 e nos agregados, sem preservar o lead antigo, e
`key_artist` mantém a chave de identidade estável para pico, semanas e
acumulado continuarem.
A mesma lista de 45 casos vale para o histórico recalculado em
26/12/2026 (backup do anterior em
`data/charts/legacy/album-multi-lead-2026-12-26/`) e para as semanas
automáticas de 2027 em diante.

## Reproduzir uma semana

Para regenerar uma semana oficial, por exemplo depois de corrigir um release:

1. Aba **Actions**, workflow **Chart Weekly Close (official)**, **Run workflow**.
2. Informe `chart_date` no formato `AAAA-MM-DD`, sempre um sábado a partir de 02/01/2027, e mantenha **Dry run** marcado na primeira tentativa.
3. Confira o log de validação. Se estiver certo, rode de novo desmarcando **Dry run** para commitar os dados regenerados em `data/charts/` e pedir o rebuild do Pages.

Localmente, com a chave na variável de ambiente do seu terminal (nunca em arquivo do repositório):

```bash
export LASTFM_API_KEY="sua-chave"
python tools/chart-automation/chart_automation.py close \
  --chart-date 2027-01-02 --output-dir data/charts --dry-run
```

Se uma publicação sair errada, o caminho de volta é reverter o commit de dados no GitHub. Os charts oficiais anteriores continuam intactos nos arquivos das semanas anteriores.

## Radio e Daegon 100 nas regras originais

Os prints do Apps Script (`newradio.gs` e `newhot100.gs`, transcritos em
`tools/chart-automation/docs/apps-script-original-rules.md`) fecharam a
metodologia: pool contínuo com estoque, spins de 25% do estoque,
audiência com decay de 0,90, teto de 100M com estabilidade no topo,
fila de 3 músicas por artista, candidata só com Airplay no Daegon 100
e gates de reentrada por semanas acumuladas. O gerador usa essas
regras, sem modelo provisório. O pool inicial é semeado repetindo o
histórico congelado (`seed_radio_pool.py`); como a Base bruta não está
no repositório, o estoque de músicas fora do chart na virada é
aproximado, e da primeira semana automática em diante o pool inteiro é
carregado no estado do gerador.

## O que falta para 02/01/2027

- [ ] Secret `LASTFM_API_KEY` cadastrado no GitHub por você.
- [ ] Gerador e coletor em `tools/chart-automation/` finalizados na interface acima, com histórico congelado em `data/charts/` e calibração conferida contra as últimas semanas de planilha, incluindo a de 26/12/2026.
- [ ] Cadastro de releases semeado e dinâmico, cobrindo singles que depois viram faixa de álbum e a regra de pré-venda na primeira semana do álbum.
- [ ] Teste manual dos dois workflows em dry-run, com log e validação conferidos (depende do secret).
- [ ] Variável `CHART_AUTOMATION_ENABLED` criada com valor `true` no início da contagem, sexta 25/12/2026.
- [ ] Conferência visual da página `/building/` com dados reais do primeiro building, e decisão sobre quando ela entra na navegação do site (nesta etapa ela existe sem link no menu).
- [x] Regras originais do Radio e do Daegon 100 incorporadas ao gerador a partir dos prints do Apps Script.
- [x] Workflows `chart-building.yml` e `chart-weekly-close.yml` validados contra o gerador real (caminhos `generated/`, manifesto, dry-run sem commit, falha segura sem secret).
- [x] Cadastro de releases automático via metadados, fila de revisão só para ambíguos.
- [ ] Ligar as páginas weekly e o Chart Beat à semana gerada em `data/charts/generated/`; hoje ainda leem a planilha, então a semana automática precisa dessa ligação para aparecer no site.
- [ ] Acompanhamento do primeiro fechamento, sábado 02/01/2027 de madrugada, conferindo a semana publicada e o rebuild do Pages.
