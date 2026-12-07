# Our simple watchlist

A shared list of films, series, podcasts and books to watch, hear or read, with a small page to tick things off.

- `watchlist.md` is the list: one line per title, newest at the bottom. It can be edited by hand.
- `index.html` and `core.js` are the page, served with GitHub Pages.
- `inbox/` receives items sent from the phone's share sheet; the page asks you to review them.

## The list format

```
- [ ] Title (note) #movie #label +2026-11-21 https://link
```

`[ ]` is not seen, `[x]` is seen, a balloon after the box means we loved it.
`#movie`, `#series`, `#podcast` or `#book` sets the type; any other `#word` is a label. A label with spaces is written with underscores: `#best_books` shows as "best books". In the page, labels are typed separated by `;`.

`@stefan` or `@esther` marks a title as meant for one person only. `done:stefan` or `done:esther` says that one of the two has already seen, heard or read it; a ticked box means both have. The two names are set at the top of `core.js`.

`~watching` marks a series you are in the middle of; those are listed first.

## To do

Nightly job (not built yet). One scheduled run that looks things up and writes
the results to a separate file, so it never clashes with edits to the list:

- IMDb rating and IMDb link for every film and series. Needs a free OMDb key
  stored as a repository secret, plus a small corrections file for titles that
  match the wrong film.
- Where to watch in the Netherlands, per film and series.
- Spotify and Podimo links for every podcast. Until then the page falls back
  to a search link when no direct link is stored.

## Licence

The code of the page (`index.html` and `core.js`) is free software under the
GNU Affero General Public License, version 3 (`AGPL-3.0-only`). You may use,
change and share it; if you distribute it or run a changed version for others,
you must publish your source under the same licence. See the `LICENSE` file.

`watchlist.md` is our own list and is not part of that offer. If you fork this,
replace it with your own.
