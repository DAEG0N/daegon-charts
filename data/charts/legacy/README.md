# Artist 50 legado (fórmula de units)

`artist-50-units/<ano>.json` guarda o histórico completo do Artist 50 na fórmula antiga, Units = Sales (7d) + Streaming (28d) / 2, de 2017-06-24 a 2026-12-19 (484 semanas), como publicado antes do recálculo de 24/12/2026.

A série oficial passou a ser Artist Points (0 a 100): músicas peso 55 pelos pontos do Daegon 100, álbuns peso 35 pelas units do Top 100 Albums, rádio peso 10 pela audiência do Radio Songs, cada componente normalizado pelo maior da semana, featured com metade. Recalculo: `tools/chart-automation/recalculate_artist_50.py`. Este arquivo é arquivo morto de consulta, não alimenta o site nem o gerador.
