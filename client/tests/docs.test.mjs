// Run with node --test tests/docs.test.mjs in client after npm run build.
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";

const groups = JSON.parse(readFileSync("content/navigation.json", "utf8"));
const slugs = groups.flatMap((group) => group.slugs);
const routes = slugs.map((slug) => slug === "index" ? "/docs" : "/docs/" + slug);
const pages = new Map(routes.map((path) => [
  path, readFileSync(".next/server/app" + path + ".html", "utf8"),
]));

test("navigation contains every article exactly once", () => {
  assert.equal(pages.size, slugs.length);
  assert.deepEqual(slugs.map((slug) => slug + ".md").sort(), readdirSync("content/docs").sort());
});

for (const [index, path] of routes.entries()) {
  test(path + " renders its title, sections, assets and working links", () => {
    const html = pages.get(path);
    const article = html.match(/<article>([\s\S]*?)<\/article>/)?.[1];
    assert.ok(article);
    assert.equal(article.match(/<h1>/g)?.length, 1);
    const ids = [...article.matchAll(/<h2 id="([^"]+)"/g)].map((m) => m[1]);
    assert.ok(ids.length > 0);
    assert.equal(new Set(ids).size, ids.length);
    for (const id of ids) assert.ok(html.includes('href="#' + id + '"'));
    for (const [, href] of html.matchAll(/<a\b[^>]*?href="([^"]*)"/g)) {
      assert.ok(href && href !== "#");
      const target = new URL(href, "https://example.test" + path);
      if (target.origin !== "https://example.test") continue;
      const dest = target.pathname;
      if (!pages.has(dest)) {
        assert.ok(existsSync("public" + dest) || existsSync(".next/server/app" + (dest === "/" ? "/index" : dest) + ".html"), href);
      }
      if (target.hash) assert.ok(pages.get(dest)?.includes('id="' + target.hash.slice(1) + '"'), href);
    }
    for (const [, image] of article.matchAll(/<img ([^>]*)>/g)) {
      assert.match(image, /alt="[^"]+"/);
      assert.ok(existsSync("public" + image.match(/src="([^"]+)"/)?.[1]));
    }
    for (const [rel, expected] of [["prev", routes[index - 1]], ["next", routes[index + 1]]]) {
      const tag = [...html.matchAll(/<a\b[^>]*>/g)].find(([tag]) => tag.includes('rel="' + rel + '"'));
      assert.equal(tag?.[0].match(/href="([^"]+)"/)?.[1], expected);
    }
    assert.doesNotMatch(article, /(?:postgres(?:ql)?|rediss?):\/\/|-----BEGIN .*PRIVATE KEY-----|\b(?:sk-|axm_)[a-zA-Z0-9_-]{20,}/);
  });
}
