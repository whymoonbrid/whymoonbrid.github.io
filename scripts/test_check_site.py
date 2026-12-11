import tempfile
import unittest
from pathlib import Path

from check_site import DEFAULT_BASE_URL, Site


class LinkAuditTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.output = Path(temp.name)

    def put(self, name, text=""):
        path = self.output / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text, encoding="utf-8")

    def audit(self, base_url=DEFAULT_BASE_URL):
        site = Site(self.output, base_url)
        site.audit()
        return site

    def test_unicode_encoding_queries_same_origin_and_pretty_routes(self):
        self.put("index.html", """
            <a href="/tags/%E6%8B%93%E6%89%91?lang=zh#%E5%BC%80%E5%A7%8B">tag</a>
            <a href="https://whymoonbrid.github.io/音乐/江河%20日上.mp3?x=1">music</a>
            <a href="//whymoonbrid.github.io/tags/拓扑/#开始">same host</a>
            <a href="https://whymoonbrid.github.io.example.com/not-local">external</a>
            <a href="mailto:name@example.com">mail</a>
        """)
        self.put("tags/拓扑/index.html", '<section id="开始"><a href="../拓扑/#开始">tag</a></section>')
        self.put("音乐/江河 日上.mp3")
        site = self.audit()
        self.assertFalse(site.issues)
        self.assertEqual(site.local_count, 4)

    def test_fragments_and_missing_resources_diagnostic(self):
        self.put("index.html", """
            <a name="old"></a><a href="#old">old</a><a href="#top">top</a>
            <a href="/article/#intro:~:text=some">section</a>
            <a href="/article/#not-there">bad fragment</a>
            <img src="missing.webp">
            <a href="/bad%zz">malformed</a>
            <a href="/article/missing/">missing page</a>
            <img src="/photo.png">
        """)
        self.put("article/index.html", '<h1 id="intro">Article</h1>')
        self.put("Photo.png")
        site = self.audit()
        self.assertEqual(len(site.issues), 5)
        report = "\n".join(sorted(site.issues))
        for expected in ("missing fragment #not-there", "missing missing.webp", "malformed URL escape",
                         "missing article/missing/index.html", "missing photo.png"):
            # Unresolved trailing-slash paths are expected to address index.html.
            self.assertIn(expected, report)

    def test_asset_contexts_and_aliases(self):
        self.put("index.html", """
            <meta property="og:image" content="/hero.webp">
            <picture><source srcset="data:image/png;base64,AAAA 1x, /hero.webp 2x, /missing.webp 3x"></picture>
            <video poster="/hero.webp"><source src="/demo.mp4"></video>
            <link rel="stylesheet" href="/css/site.css">
            <img srcset="/hero.webp, /two.webp">
            <script src="/assets/main.js"></script>
            <script>let url='/music/江河日上.mp3';</script>
            <style>.logo { background: url(/hero.webp) }</style>
            <div style="background: url(/hero.webp)"></div>
        """)
        self.put("page/1/index.html", '<meta http-equiv="refresh" content="0; url=/">')
        self.put("css/site.css", '@import "theme.css"; .hero { background: url(../hero.webp) }')
        self.put("assets/main.js", 'let css="/vendor/player.css";')
        for name in ("hero.webp", "two.webp", "demo.mp4", "css/theme.css", "music/江河日上.mp3", "vendor/player.css"):
            self.put(name)
        site = self.audit()
        self.assertEqual(len(site.issues), 1)
        self.assertIn("source[srcset]", next(iter(site.issues)))
        self.assertIn("missing missing.webp", next(iter(site.issues)))
        # If any supported URL-bearing context stops contributing refs, this will fail.
        self.assertEqual(site.local_count, 16)

    def test_configured_subpath_and_base_element(self):
        self.put("index.html", '<base href="/site/sub/"><img src="image.png"><img src="/outside.png">')
        self.put("sub/image.png")
        site = self.audit("https://example.org/site/")
        self.assertEqual(len(site.issues), 1)
        self.assertIn("outside the configured site base path", next(iter(site.issues)))

    def test_sitemap_and_rss(self):
        self.put("index.html")
        self.put("sitemap.xml", '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://whymoonbrid.github.io/</loc></url></urlset>')
        self.put("index.xml", '<rss><channel><link>https://whymoonbrid.github.io/</link><item><link>/missing/</link></item></channel></rss>')
        site = self.audit()
        self.assertEqual(site.local_count, 3)
        self.assertEqual(len(site.issues), 1)
        self.assertIn("index.xml", next(iter(site.issues)))


if __name__ == "__main__":
    unittest.main()
