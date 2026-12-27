# Historical weekly chart archive

Static, versioned snapshot of the existing historical Daegon chart data, January 1, 2000 – June 17, 2017. Each chart has 18 yearly JSON files; the manifest records date ranges, row counts and immutable Git blob SHA identifiers. The entry objects retain the original source values. This archive is read directly by the chart app from GitHub Pages; Supabase is not a weekly chart data source. The modern history under `data/charts/history` is unchanged.

The original historical series contain 912 weekly editions each: Songs 91,200 entries, Albums 45,600, Artists 45,586. The fourteen absent artist rows are preserved as originally stored, not invented. The modern chart history starts June 24, 2017.
