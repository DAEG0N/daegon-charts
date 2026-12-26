# Daegon Awards credit rule

Applies to every edition, 2017 to 2026 and future editions.

- **Song of the Year:** the nominees are the songwriters.
- **Record of the Year:** the nominees are the songwriters and producers.
- **Album of the Year:** the album songwriters and producers are listed
  alongside the artist, and the nomination counts for them too.

The performing artist is only a nominee in Song and Record when they are
also a credited songwriter (Song and Record) or producer (Record). In
Album of the Year the artist always counts, plus every credited
songwriter and producer. Artist pages and Awards statistics count these
nominations under the songwriter and producer roles.

Credited songwriters and producers have their own artist page. When they
have no chart entries, the page shows only the Awards tab, with their
initial instead of a photo that was not verified. When they also chart,
the page keeps the Charts and Awards tabs.

Verified credits live in `data/awards-credits.json`, with sources per
work: `credits` for songs, `albumCredits` for albums. Album credits are
the main songwriters and producers of the standard edition; when the
full songwriter list runs past roughly 25 names, the recurring or main
credited songwriters are listed and the criterion is recorded in the
entry note. A work without verified credits shows "Credits to be
confirmed" on the Awards page and credits nobody by guess until the
credits are verified and added to that file. Nominees, winners and
categories are unchanged by this rule; it only defines who the
nomination belongs to.

Stateside (PinkPantheress) credits Zara Larsson as a songwriter, per
Daegon's decision on 2026-12-26.

## Credits in review

These works have diverging published credits, so they are not shown as
fact yet. Candidate credits and sources are in the `review` (songs) and
`albumReview` (albums) lists of `data/awards-credits.json`.

Songs:
- Without Me (Halsey)
- YES (Louisa)
- Despedida (Mc Tha)
- Savage (Megan Thee Stallion)
- XS (Rina Sawayama)
- TRELLAS (Bad Bunny)
- Ultra Som (Pabllo Vittar)
- Woman (Doja Cat)
- X (Tinashe)
- melhor sozinha (Luísa Sonza)
- Cê me viu ontem (Jovem Dionisio)
- Alibi (Sevdaliza)
- 16 CARRIAGES (Beyoncé)
- Austin (Dasha)

Albums:
- Rainbow (Kesha)
- ANTI-HERÓI (Jão)
- Rito de Passá (Mc Tha)
- Roteiro Pra Aïnouz, Vol. 2 (Don L)
- Escândalo Íntimo (Luísa Sonza)
- COWBOY CARTER (Beyoncé)
- Funk Generation (Anitta)
- Coisas Naturais (Marina Sena)
- Rock Doido (Gaby Amarantos)
- EQUILIBRIVM (Anitta)
- WOR$T GIRL IN AMERICA (Slayyyter)
