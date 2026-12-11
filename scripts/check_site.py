#!/usr/bin/env python3
"""Audit a generated Hugo site. No server, browser, network, or third-party modules."""

import argparse
import json
import posixpath
import re
import sys
import xml.etree.ElementTree as ET
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import quote, unquote, urljoin, urlsplit

DEFAULT_BASE_URL = "https://whymoonbrid.github.io/"
URL_ATTRS = {"href", "src", "poster", "data-src", "xlink:href"}
CSS_COMMENT = re.compile(r"/\*.*?\*/", re.DOTALL)
CSS_URL = re.compile(r"""url\(\s*(?:"([^"]*)"|'([^']*)'|([^\s)]*))\s*\)|@import\s+(?:"([^"]*)"|'([^']*)')""", re.I)
# These particular URL families are loaded dynamically by site-owned JS.
DYNAMIC_ASSET = re.compile(r"""["'](/(?:music/[^"']+|vendor/[^"']+))["']""")
META_URLS = {"og:url", "og:image", "og:image:url", "og:image:secure_url", "twitter:image", "twitter:image:src"}


def css_urls(text):
    for match in CSS_URL.finditer(CSS_COMMENT.sub("", text)):
        yield next(part for part in match.groups() if part is not None)


def srcset_urls(value):
    """Split candidates without treating a comma inside a data URL as a separator."""
    i = 0
    while i < len(value):
        while i < len(value) and (value[i].isspace() or value[i] == ","):
            i += 1
        start = i
        while i < len(value) and not value[i].isspace():
            i += 1
        if start == i:
            break
        url = value[start:i]
        yield url.rstrip(",")
        if url.endswith(","):
            continue  # a comma followed by whitespace finished a candidate with no descriptor
        depth = 0
        while i < len(value):
            char = value[i]
            i += 1
            if char == "," and depth == 0:
                break
            if char == "(":
                depth += 1
            elif char == ")" and depth:
                depth -= 1


class Document(HTMLParser):
    def __init__(self, text):
        super().__init__(convert_charrefs=True)
        self.ids = set()
        self.elements = []
        self.refs = []
        self.base_href = None
        self.inline = None
        self.feed(text)
        self.close()

    def add(self, label, url):
        if url is not None:
            self.refs.append((self.getpos()[0], label, url))

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        self.elements.append((tag, attrs))
        if attrs.get("id"):
            self.ids.add(attrs["id"])
        if tag == "a" and attrs.get("name"):
            self.ids.add(attrs["name"])
        if tag == "base" and self.base_href is None and "href" in attrs:
            self.base_href = attrs["href"]
        for key, value in attrs.items():
            if (key in URL_ATTRS and tag != "base") or (tag == "object" and key == "data"):
                self.add(f"{tag}[{key}]", value)
            if key in {"srcset", "imagesrcset"} and value:
                for url in srcset_urls(value):
                    self.add(f"{tag}[{key}]", url)
            if key == "style" and value:
                for url in css_urls(value):
                    self.add("inline CSS", url)
        if tag == "meta":
            key = (attrs.get("property") or attrs.get("name") or "").lower()
            content = attrs.get("content") or ""
            if key in META_URLS:
                self.add(key, content)
            if (attrs.get("http-equiv") or "").lower() == "refresh":
                if match := re.search(r";\s*url\s*=\s*(.+)", content, re.I):
                    self.add("meta refresh", match[1].strip("\"'"))
        if tag in {"style", "script"}:
            self.inline = tag

    def handle_endtag(self, tag):
        if self.inline == tag:
            self.inline = None

    def handle_data(self, data):
        if self.inline == "style":
            for url in css_urls(data):
                self.add("inline CSS", url)
        if self.inline == "script":
            for match in DYNAMIC_ASSET.finditer(data):
                self.add("inline JS asset", match[1])


class Site:
    def __init__(self, output, base_url):
        self.base_url = base_url.rstrip("/") + "/"
        self.base = urlsplit(self.base_url)
        if self.base.scheme not in {"http", "https"} or not self.base.hostname or self.base.query or self.base.fragment:
            raise ValueError("--base-url must be an HTTP(S) site root")
        self.prefix = unquote(self.base.path)
        # Index exact-case names for Linux Pages even when checks are run on Windows.
        self.files = {p.relative_to(output).as_posix(): p for p in sorted(output.rglob("*")) if p.is_file()}
        self.docs = {name: Document(p.read_text(encoding="utf-8")) for name, p in self.files.items() if name.endswith(".html")}
        self.issues = set()
        self.local_count = 0

    def document_url(self, name):
        route = name[:-len("index.html")] if name == "index.html" or name.endswith("/index.html") else name
        return urljoin(self.base_url, quote(route))

    def resolve(self, ref, source_url):
        """Return (file name, decoded fragment) for local URLs; None for external URLs."""
        ref = ref.strip()
        parts = urlsplit(urljoin(source_url, ref))
        if parts.scheme not in {"http", "https"} or (parts.hostname, parts.port) != (self.base.hostname, self.base.port):
            return None
        if re.search(r"%(?![0-9a-fA-F]{2})", parts.path + parts.fragment):
            raise ValueError("malformed URL escape")
        path = unquote(parts.path or "/", errors="strict")
        if "\\" in path or "\0" in path:
            raise ValueError("unsupported path character")
        normalized = posixpath.normpath("/" + path.lstrip("/"))
        if normalized == self.prefix.rstrip("/"):
            name = ""
        elif normalized.startswith(self.prefix):
            name = normalized[len(self.prefix):]
        else:
            raise ValueError("URL is outside the configured site base path")
        directory_index = posixpath.join(name, "index.html")
        if not name or path.endswith("/") or (name not in self.files and directory_index in self.files):
            name = directory_index
        return name, unquote(parts.fragment, errors="strict")

    def check_ref(self, ref, source_url, location):
        try:
            result = self.resolve(ref, source_url)
        except ValueError as error:
            self.issues.add(f"{location}: {ref!r}: {error}")
            return
        if result is None:
            return
        self.local_count += 1
        name, fragment = result
        if name not in self.files:
            self.issues.add(f"{location}: {ref!r} → missing {name}")
        elif (anchor := fragment.partition(":~:")[0]) and anchor.lower() != "top" and name in self.docs and anchor not in self.docs[name].ids:
            self.issues.add(f"{location}: {ref!r} → missing fragment #{anchor} in {name}")

    def json_artifact(self, name, expected):
        try:
            data = json.loads(self.files[name].read_text(encoding="utf-8"))
            if not isinstance(data, expected):
                raise ValueError(f"expected {expected.__name__}")
            return data
        except (KeyError, ValueError) as error:
            self.issues.add(f"{name}: missing or invalid JSON ({error})")
            return expected()

    def audit(self):
        for name, document in self.docs.items():
            source = self.document_url(name)
            if document.base_href is not None:
                source = urljoin(source, document.base_href)
            for line, label, ref in document.refs:
                self.check_ref(ref, source, f"{name}:{line} {label}")
        for name, path in self.files.items():
            source = self.document_url(name)
            if name.endswith(".css"):
                for ref in css_urls(path.read_text(encoding="utf-8")):
                    self.check_ref(ref, source, name)
            if name.endswith((".js", ".mjs")) and not name.startswith("vendor/"):
                for match in DYNAMIC_ASSET.finditer(path.read_text(encoding="utf-8")):
                    self.check_ref(match[1], source, name)
            if name.endswith(".xml"):
                try:
                    tree = ET.parse(path)
                except ET.ParseError as error:
                    self.issues.add(f"{name}: invalid XML ({error})")
                    continue
                for el in tree.iter():
                    if el.tag.rsplit("}", 1)[-1] in {"loc", "link", "guid", "enclosure"}:
                        if ref := el.get("href") or el.get("url") or (el.text or "").strip():
                            self.check_ref(ref, source, name)

    def smoke(self):
        route_links = {
            "index.html": ["/about/", "/posts/", "/guestbook/", "/tech/", "/search/"],
            "tech/index.html": ["/tech/simple-ldo/"],
            "offline/index.html": ["/"],
        }
        required_pages = set(route_links) | {
            "404.html", "about/index.html", "archives/index.html", "categories/index.html",
            "guestbook/index.html", "posts/index.html", "search/index.html", "tags/index.html",
            "tech/simple-ldo/index.html",
        }
        for name in sorted(required_pages - self.docs.keys()):
            self.issues.add(f"smoke: missing route {name}")
        for name, links in route_links.items():
            if doc := self.docs.get(name):
                actual = set()
                for _, label, ref in doc.refs:
                    if label != "a[href]":
                        continue
                    try:
                        if target := self.resolve(ref, self.document_url(name)):
                            actual.add(target[0])
                    except ValueError:
                        continue  # the audit has already reported this URL
                if name == "index.html" and any(p.startswith("tech/") and p != "tech/index.html" for p in actual):
                    self.issues.add("smoke: project details belong on the technical index, not the homepage")
                for link in links:
                    if link.lstrip("/") + "index.html" not in actual:
                        self.issues.add(f"smoke: {name} must link to {link}")
        for page, ids in {
            "index.html": {"home-recent", "music-launcher", "theme-toggle"},
            "search/index.html": {"searchInput", "searchResults"},
        }.items():
            if doc := self.docs.get(page):
                for marker in sorted(ids - doc.ids):
                    self.issues.add(f"smoke: {page} is missing #{marker}")
        if offline := self.files.get("offline/index.html"):
            if not re.search(r"<h1\b[^>]*>\s*网络连接已断开\s*</h1>", offline.read_text(encoding="utf-8")):
                self.issues.add("smoke: offline page is missing its network-disconnected heading")
        if home := self.docs.get("index.html"):
            hrefs = {a.get("href") for tag, a in home.elements if tag == "link" and a.get("rel") == "manifest"}
            if "/manifest.json" not in hrefs:
                self.issues.add("smoke: home has no /manifest.json link")
            home_html = self.files["index.html"].read_text(encoding="utf-8")
            if not re.search(r"""serviceWorker\.register\(\s*['"]/sw\.js['"]""", home_html):
                self.issues.add("smoke: home does not register /sw.js")
        if "sw.js" not in self.files:
            self.issues.add("smoke: missing sw.js")
        source = self.document_url("manifest.json")
        manifest = self.json_artifact("manifest.json", dict)
        if manifest.get("display") != "standalone" or manifest.get("start_url") != "/" or manifest.get("scope") != "/":
            self.issues.add("smoke: manifest must launch in standalone mode at site root")
        for field in ("icons", "screenshots"):
            records = manifest.get(field)
            if not isinstance(records, list) or not records:
                self.issues.add(f"smoke: manifest is missing {field}")
                continue
            for record in records:
                if not isinstance(record, dict) or not isinstance(record.get("src"), str) or not record["src"]:
                    self.issues.add(f"smoke: manifest has invalid {field} src")
                else:
                    self.check_ref(record["src"], source, f"manifest.json {field}")
        entries = self.json_artifact("index.json", list)
        if not entries:
            self.issues.add("smoke: search index is empty")
        for entry in entries:
            if not isinstance(entry, dict) or not all(isinstance(entry.get(k), str) and entry[k] for k in ("title", "permalink")):
                self.issues.add("smoke: malformed search-index entry")
            else:
                self.check_ref(entry["permalink"], self.document_url("index.json"), "index.json permalink")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", nargs="?", type=Path, default=Path("public"))
    parser.add_argument("--base-url", default=DEFAULT_BASE_URL)
    args = parser.parse_args()
    try:
        site = Site(args.output, args.base_url)
        site.audit()
        site.smoke()
    except (OSError, ValueError) as error:
        print(f"Site verification could not run: {error}", file=sys.stderr)
        return 1
    if site.issues:
        for problem in sorted(site.issues):
            print(problem, file=sys.stderr)
        print(f"Found {len(site.issues)} issue(s).", file=sys.stderr)
        return 1
    print(f"Verified {len(site.docs)} HTML pages and {site.local_count} local references; smoke checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
