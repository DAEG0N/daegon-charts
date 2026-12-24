"""Radio Songs: audience decay plus a PROVISIONAL spins model.

====================================================================
PROVISIONAL SPINS MODEL -- READ BEFORE TRUSTING RADIO NUMBERS
====================================================================
The audience rule is the published one (About page):
    audience = previous_audience * 0.90 + spins * 10   (cap 100M)
with audience stored in millions here, so spins*10 in 100k units is
spins*1.0M (see rules.AUDIENCE_PER_SPIN_M).

The SPINS themselves have no confirmed formula. The original Apps Script
that generated spins has not been recovered yet, so spins below come from
a regression fitted to the last 12 published weeks of 2026
(spins ~= 0.144 + 0.031*streaming28 + 0.229*sales7 + 0.619*prev_spins,
MAE 0.35 spins, 77% exact when rounded). This is a stand-in ONLY, marked
provisional in every generated payload (radio_spins_model.status), and
must be replaced by the original rule when the Apps Script appears.
Do not present these spins as the official historical method.
====================================================================
"""
from __future__ import annotations

from .rules import AUDIENCE_CAP_M, AUDIENCE_DECAY, AUDIENCE_PER_SPIN_M

SPINS_MODEL_STATUS = "provisional_calibrated_pending_original_apps_script"
SPINS_MODEL_NOTE = (
    "PROVISIONAL: spins from a regression fitted to the last 12 published "
    "weeks of 2026; the original Apps Script rule is still missing and "
    "must replace this model. Audience = prev*0.90 + spins*10 (cap 100M) "
    "is the published rule.")


def spins_model(streaming28, sales7, prev_spins):
    """PROVISIONAL fitted spins (see module docstring)."""
    return max(0, round(0.144 + 0.031 * streaming28 + 0.229 * sales7
                        + 0.619 * prev_spins))


def audience(prev_audience_m, spins):
    """Published rule: prev*0.90 + spins*10, capped at 100M.
    Audience is in millions, so spins*10 (100k units) == spins*1.0M."""
    return min(AUDIENCE_CAP_M,
               prev_audience_m * AUDIENCE_DECAY + spins * AUDIENCE_PER_SPIN_M)


def compute_radio(track_metrics, prev_radio, size=40):
    """Rank radio candidates.

    track_metrics: track key -> (sales7, streaming28)
    prev_radio:    track key -> {"audience": float_m, "spins": int}
    Returns (ranked, airplay) where ranked is [(key, audience_m, spins)]
    and airplay maps the charted keys to audience (the Airplay component
    of song points). Ties break by spins, streaming, sales, then key, so
    the result is deterministic."""
    candidates = []
    for key, (sales, streaming) in track_metrics.items():
        if not sales and not streaming:
            continue
        prev = prev_radio.get(key, {})
        spins = spins_model(streaming, sales, prev.get("spins", 0))
        aud = audience(prev.get("audience", 0.0), spins)
        candidates.append((key, aud, spins, streaming, sales))
    candidates.sort(key=lambda c: (-c[1], -c[2], -c[3], -c[4], c[0]))
    ranked = [(key, aud, spins) for key, aud, spins, _, _ in candidates[:size]]
    airplay = {key: aud for key, aud, _ in ranked}
    return ranked, airplay
