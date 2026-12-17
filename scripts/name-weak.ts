/**
 * Marks category keywords that are unreliable in product names with "!" in data/categories.json.
 *
 * Input: a JSON file of reviewed products, [{ name, cat }] with `cat` the category slug a person judged
 * right. A keyword is unreliable when, in those names, it points to another department in at least
 * MIN_BAD products and to the right one in less than PRECISION of them. Such keywords keep counting in
 * shop category paths ("Ushqime > Pasta" is food), but no longer decide a product by its name alone
 * ("Përpunues ushqimi" is a food processor). Products the rules leave open go to the AI review.
 *
 *   npx tsx scripts/name-weak.ts reviewed.json [--dry]
 */
import fs from "node:fs";
import path from "node:path";
import { normalizeText } from "../src/shared/normalize";
import { createCategorizer } from "../src/shared/categorize";

const MIN_BAD = 3;
/** Reviewed categories that are no mistake for a keyword of another department: a girl's dress is still a dress. */
const COMPATIBLE: Record<string, string[]> = { "kids-clothing": ["fashion"], "sportswear": ["fashion"] };
const PRECISION = 0.8;
type Node = { slug: string; nameSq: string; nameEn: string; keywords: string[]; children?: Node[] };

const file = path.resolve("data/categories.json");
const tree = JSON.parse(fs.readFileSync(file, "utf8")) as Node[];
const rows = JSON.parse(fs.readFileSync(process.argv[2], "utf8")) as { name: string; cat: string }[];
const dry = process.argv.includes("--dry");

const deptOf = new Map<string, string>();
const owners: { node: Node; dept: string }[] = [];
for (const t of tree) {
  deptOf.set(t.slug, t.slug);
  owners.push({ node: t, dept: t.slug });
  for (const c of t.children ?? []) {
    deptOf.set(c.slug, t.slug);
    owners.push({ node: c, dept: t.slug });
  }
}

// One single-keyword categorizer per keyword is slow; instead test each keyword alone with the real matcher.
const bare = (kw: string) => kw.replace(/^[@~!]+/, "");
const matcherFor = (kw: string) => createCategorizer([{ id: 1, parentId: null, nameSq: "\u0000", nameEn: "\u0000", keywords: [bare(kw)] }]);
const names = rows.map((r) => ({ words: normalizeText(r.name), dept: deptOf.get(r.cat), cat: r.cat }));

let marked = 0;
for (const { node, dept } of owners) {
  node.keywords = node.keywords.map((kw) => {
    if (kw.startsWith("!") || kw.replace(/^[@~]+/, "").startsWith("!")) return kw;
    const m = matcherFor(kw);
    let good = 0;
    let bad = 0;
    for (const n of names) {
      if (!n.dept || !m.matchProductName(n.words)) continue;
      if (n.dept === dept || COMPATIBLE[n.cat]?.includes(dept)) good++;
      else bad++;
    }
    if (bad >= MIN_BAD && good / (good + bad) < PRECISION) {
      marked++;
      console.log(`${dept}: ${kw} (${good} right, ${bad} wrong)`);
      return "!" + kw;
    }
    return kw;
  });
}
console.log(`${marked} keywords marked`);
if (!dry) fs.writeFileSync(file, JSON.stringify(tree, null, 2) + "\n");
