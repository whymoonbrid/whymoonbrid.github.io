# Site verification

Run from the repository root after changing site content, templates, assets, or the service worker:

~~~sh
hugo --gc --minify --baseURL https://whymoonbrid.github.io/ --cleanDestinationDir
python3 -B -m unittest discover -s scripts
python3 -B scripts/check_site.py public
node --test scripts/check_sw.cjs
~~~

Use Hugo Extended 0.168.0 (same as CI), Python 3, and Node.js 20+. On Windows, use `python` if `python3` is not on PATH. No package install, browser, local HTTP server, or external network is used by the check scripts. Use a fresh output directory if testing a change that removes or renames files; pass that directory to `check_site.py` and set `SITE_OUTPUT` for the Node tests.

- The Python verifier checks emitted HTML references (including responsive images, metadata, redirects, and HTML fragments), CSS assets, known lazy-loaded player/gallery paths, RSS/sitemap, manifest resources, and search permalinks. It decodes URL escapes as UTF-8 and checks exact filename casing. External URLs, arbitrary JavaScript-generated URLs, and non-HTML fragments are outside its checks.
- Smoke checks cover key routes, navigation, offline UI, the portfolio detail link on the technical index (not on the homepage), and search, theme, audio, and PWA wiring. The Node suite executes the generated service worker with in-memory Cache Storage and network fixtures; it is a logic test, not a browser integration test.
- GitHub Actions runs build and verification on PRs; only a verified `main` push or manual run on `main` can upload and deploy the Pages artifact. The repository's Pages source must already be configured as GitHub Actions. If the site moves off its current canonical URL, update Hugo's config, the workflow's `SITE_BASE_URL`, and the verifier's default together.
