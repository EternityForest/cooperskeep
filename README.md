# BarrelBlog

A Hugo blog template styled with [Barrel.css](https://www.npmjs.com/package/barrel.css).
Write plain GitHub-flavored Markdown — **front matter is entirely optional**.

See the [example](https://eternityforest.github.io/BarrelBlog/)

## Quick start

Requires [Hugo extended](https://gohugo.io/installation/) (the site is built
with Hugo 0.123.7) and Node/npm.

```sh
npm install
npm run serve   # hugo server -D — draft posts included locally
npm run build   # hugo --minify -> public/
```

## Writing posts — no front matter required

Drop a `.md` file anywhere under `content/posts/`. Everything else is derived:

- **Title** — front-matter `title`, else first `# H1`, else
  humanized file name (`my-deep_post.md` → "My deep post")
- **Date** — front-matter `date`, else last git commit touching the
  file (`:git`), else file modification time (`:fileModTime`)
- **Summary** — front-matter `description`, else first paragraph
- **Lastmod** — front-matter `lastmod`, else `:git`, else
  `:fileModTime`

So a post can be nothing but Markdown:

```markdown
# My new post

Hello world.
```

Editing and committing a post bumps it to the top of the blog, because ordering
is newest-first by the resolved date. Pin `date:` in front matter if you want a
post to stay in place.

Optional front matter (all keys optional):

```yaml
---
title: "A custom title"
date: 2024-02-14
description: Shown instead of the first paragraph in listings.
tags: ["markdown", "meta"]   # the only taxonomy — quote values
---
```

## Categories are folders

The top-level folder under `content/posts/` **is** the category:

```text
content/posts/
  welcome.md                      # root post: Home + /posts/ only, no category
  guides/
    _index.md                     # one-line stub — see below
    getting-started.md            # Guides
    deep-dive/
      _index.md
      deep-dive-post.md           # still Guides (plus its own /deep-dive/ page)
  notes/
    _index.md
    quick-note.md                 # Notes
```

- Recursive: every post under `content/posts/` appears on Home and `/posts/`,
  newest first, paginated (`paginate = 5` in `hugo.toml`).
- Category pages (`/posts/guides/`, `/posts/notes/`, …) are paginated blogs of
  just that folder's posts, including deeper subfolders.
- Link labels come from the folder's `_index.md` heading/front-matter title,
  falling back to the humanized folder name.

> **Why `_index.md` stubs?** Hugo only creates a page for a folder that has an
> `_index.md`. The stub is also where you write the category intro text. One
> line is enough: `# Guides`. Hugo 0.123 does not support content adapters
> (`_content.gotmpl`, Hugo 0.126+), so stubs are the portable way on this
> version. Category *membership* never needs front matter — it is derived from
> each post's folder.

Post pages show a breadcrumb back to their top-level category (and subfolder,
if any).

## Tags are separate

Tags are the only taxonomy, and they are completely separate from categories.
Set them only via optional front matter (`tags:` above). Visit `/tags/` for an
alphabetical list with counts, and `/tags/<tag>/` for that tag's paginated post
list across all categories.

## Top pages and the toolbar

Any Markdown file under `content/top/` becomes a standalone page **and** a link
in the top toolbar. The toolbar (Barrel.css `.tool-bar`) is alphabetical within
each group:

```text
BarrelBlog | Posts | <top pages A–Z> | <spacer> | <categories A–Z> | Tags
```

Labels use the same title fallbacks as posts, so renaming a page's `# H1`
changes (and re-sorts) its toolbar entry. Content lives in a centered `<main>`
styled by Barrel.css.

## Barrel.css theming

Barrel.css comes from npm (`barrel.css` 1.0.1) and is mounted straight from
`node_modules/` into `static/css/` — nothing is vendored, so `npm ci && hugo`
is the whole build. Switch themes with one config line in `hugo.toml`:

```toml
[params]
  barrelTheme = "nord.min.css"
```

Shipped themes: `basic.min.css` (default), `nord.min.css`, `lair.min.css`,
`forest.min.css`, `blast.min.css`, `show_black.min.css`, and the subfolder
themes `98/`-style sets under `dist/themes/` (`steam/steam.min.css`,
`scrapbook/scrapbook_green.min.css`, `fugit/fugit.min.css`,
`frutiger/aero.min.css`, `banderole/banderole.min.css`). See the installed
package under `node_modules/barrel.css/dist/themes/` for the full list.

## Deploying to GitHub Pages

`.github/workflows/hugo.yml` builds and deploys on every push to `main` (or
manually via *workflow_dispatch*):

1. Push this repo to GitHub.
2. **Settings → Pages → Source: “GitHub Actions”**.
3. Push to `main` and watch the *Deploy Hugo site to Pages* run.

Details that matter:

- **SHA-256 repos:** this repo uses the SHA-256 object format
  (`git rev-parse --show-object-format`). Actions supports it, but
  `actions/checkout` bare-`git init`s a SHA-1 repo by default, and its
  protocol-v2 fetch then fails with `mismatched algorithms: client sha1;
  server sha256`. The workflow pre-initializes the workspace with
  `git init --object-format=sha256` **and** the exact origin URL checkout
  expects (`https://github.com/<owner>/<repo>`), plus `clean: false` —
  checkout wipes and re-inits any existing repo whose fetch URL doesn't
  match, and its clean/reset would fail on a repo with no HEAD yet. If
  you recreate the repo as SHA-1, delete the pre-init step and the
  `clean: false` option.
- The workflow checks out with `fetch-depth: 0` so Hugo's `:git` date fallback
  works in CI — a shallow checkout would date every post the same day.
- Hugo extended 0.123.7 is pinned; keep it in step with your local version.
- `baseURL` in `hugo.toml` is only a placeholder locally; CI passes the Pages
  URL via `--baseURL`.
- Local builds need the repo to be a git checkout (for `:git` dates). Before
  `git init`, Hugo falls back to file modification times if Git info is
  unavailable — but `enableGitInfo = true` errors on a missing repo, so
  initialize git first.

## Project layout

```text
content/
  posts/            # blog posts; top-level folders = categories
  top/              # standalone pages, linked in the toolbar
layouts/
  _default/         # baseof (toolbar + centered <main>), list, single
  tags/             # /tags/ index and per-tag blog lists
  partials/         # toolbar, pagination, post cards, title/summary fallbacks
.github/workflows/hugo.yml
hugo.toml           # dates, mounts, Markdown (Goldmark GFM), params
package.json        # barrel.css dependency
```

Markdown is GitHub-flavored (tables, strikethrough, task lists, footnotes,
linkify). Raw HTML inside posts is **not** rendered (`unsafe = false`).

## License

Template scaffolding is yours to reuse. Barrel.css is MIT — see
`node_modules/barrel.css/package.json`.
