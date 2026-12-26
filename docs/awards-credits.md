# Daegon Awards credit rule

Applies to every edition, 2017 to 2026 and future editions.

- **Song of the Year:** the nominees are the songwriters.
- **Record of the Year:** the nominees are the songwriters and producers.
- **Album of the Year:** the album songwriters and producers are listed
  alongside the artist, and the nomination counts for them too.
- **Best Music Video:** the video directors are listed alongside the
  artist, and the nomination counts for them too. Co-direction credits
  every director.

The performing artist is only a nominee in Song and Record when they are
also a credited songwriter (Song and Record) or producer (Record). In
Album of the Year and Best Music Video the artist always counts, plus
every credited songwriter and producer (Album) or director (Video).
Artist pages and Awards statistics count these nominations under the
songwriter, producer and director roles.

Credited songwriters, producers and directors have their own artist
page. When they have no chart entries, the page shows only the Awards
tab, with their initial instead of a photo that was not verified. When
they also chart, the page keeps the Charts and Awards tabs.

## Aliases: real name and stage name are one person

Credits often name a person by their real name or a spelling variant:
Álvaro Lafuente Calvo is guitarricadelafuente, Benito Martínez is Bad
Bunny, Charlotte Aitchison is Charli xcx. The `aliases` list in
`data/awards-credits.json` maps each credited form to the artist name,
with a source per alias. Display, links, nomination counts and artist
pages all resolve through it, so the nomination counts once, under the
artist name, and no duplicate credited page is created. The old
credited-name URL redirects to the artist page.

An alias is only added with verifiable evidence. Cases that were
checked and refuted, or that lack a literal source, stay separate and
are recorded in `aliasReview` in the same file: Pedro Breder is not
PEDRO SAMPAIO, De la Cruz is not La Cruz, and the mononym Priscilla is
not Muni Long.

## Verified credits

Verified credits live in `data/awards-credits.json`, with sources per
work: `credits` for songs, `albumCredits` for albums, `videoCredits`
for music videos. Album credits are the main songwriters and producers
of the standard edition; when the full songwriter list runs past
roughly 25 names, the recurring or main credited songwriters are
listed and the criterion is recorded in the entry note.

Every Song, Record, Album and Best Music Video nomination from 2017 to
2026 has located credits. The last works in review, 14 songs and 11
albums, were resolved on 2026-12-26 by cross-checking official release
credits against publishing registrations (ECAD/UBC, ISWC, MLC,
ASCAP/BMI); each entry note records the decision. The `review`,
`albumReview` and `videoReview` lists are empty and stay as the place
for a future work whose credits genuinely cannot be confirmed: such a
work credits nobody by guess until the credits are verified and added
to that file. No placeholder text is shown on the Awards page.

Best Music Video cards show the official video thumbnail in 16:9, from
the `videoId` of the official YouTube video recorded in each
`videoCredits` entry, with the cover as fallback if the thumbnail
fails to load.

The page fetches `data/awards-credits.json` versioned and revalidated
(`AWARD_CREDITS_VERSION` in `assets/portal/awards.js`); bump that
version whenever the credits file changes. An unversioned fetch once
paired new code with a cached previous credits file and Best Music
Video showed a placeholder instead of the directors. If the credits
cannot load, the edition shows its error state with retry instead of
cards without credits.

Nominees, winners and categories are unchanged by this rule; it only
defines who the nomination belongs to.

Stateside (PinkPantheress) credits Zara Larsson as a songwriter, per
Daegon's decision on 2026-12-26.
