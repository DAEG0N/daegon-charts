# Backup pré-recálculo multi-lead (2026-12-26)

Histórico congelado de Top 100 Albums, Top Album Sales, Top Streaming
Albums e Artist 50 como publicado antes do recálculo de 26/12/2026, que
passou a somar todos os leads de 45 álbuns multi-lead (trilhas, elencos,
coletâneas, colaborações, feat como lead e aliases de grafia).

Conteúdo: history/<chart>/<ano>.json, state/<chart>.json, state.json,
manifest.json, no-ones.json, building.json, validation.json e
generated/2026-12-26.json, copiados da main imediatamente antes da
publicação do recálculo.

Reversão: restaurar estes arquivos sobre data/charts/ (history, state e
os JSONs da raiz) e republicar; na planilha, restaurar as abas de backup
criadas na mesma operação. A Base nunca foi alterada.
