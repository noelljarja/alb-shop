/** "Did you mean …" and narrower searches for the search page. The rules are in src/shared/suggest.ts. */
import { eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { normalizeText } from "@/shared/normalize";
import { distinct, FEW_NARROWER, isVague, Lexicon, LexiconBuilder, narrower, otherForm, proposals, type LexiconData } from "@/shared/suggest";
import { countProducts, sampleNames, type SearchParams } from "./queries";

const KEY = "searchWords";
const DAY = 24 * 60 * 60 * 1000;
const PAGE = 5000;

const memory = globalThis as unknown as { __searchWords?: { lex: Lexicon; at: number }; __searchWordsBuild?: Promise<void> };

/** Read the words of all products, page by page so that other requests get their turn. */
async function readWords(): Promise<LexiconData> {
  const builder = new LexiconBuilder();
  for (let after = 0; ; ) {
    const [rows] = (await db.execute(sql`
      SELECT id, name, name_normalized AS n, brand FROM products
      WHERE id > ${after} AND active = 1 AND in_stock = 1 ORDER BY id LIMIT ${sql.raw(String(PAGE))}`)) as unknown as [{ id: number; name: string; n: string; brand: string | null }[]];
    for (const r of rows) builder.add(r.name, r.brand ? `${r.n} ${normalizeText(r.brand)}` : r.n);
    if (rows.length < PAGE) return builder.data();
    after = Number(rows[rows.length - 1].id);
  }
}

async function load() {
  const [row] = await db.select().from(schema.settings).where(eq(schema.settings.key, KEY));
  const saved = row?.value as (LexiconData & { at: number }) | undefined;
  if (saved?.words?.length) memory.__searchWords = { lex: new Lexicon(saved), at: saved.at };
  if (saved && Date.now() - saved.at < DAY) return;
  const data = await readWords();
  // An empty database (or one being filled) teaches nothing.
  if (data.words.length < 100) return;
  const value = { at: Date.now(), ...data };
  memory.__searchWords = { lex: new Lexicon(data), at: value.at };
  await db.insert(schema.settings).values({ key: KEY, value }).onDuplicateKeyUpdate({ set: { value } });
}

/**
 * The dictionary. It is read once a day and kept in the settings table, so a restart costs little.
 * An old one is used while the new one is made; only the very first search has to wait.
 */
async function getLexicon(): Promise<Lexicon | null> {
  const have = memory.__searchWords;
  if (!have || Date.now() - have.at > DAY) {
    memory.__searchWordsBuild ??= load()
      .catch((e) => console.error("Search words:", e instanceof Error ? e.message : e))
      .finally(() => {
        // A failed or empty attempt is not repeated by every visitor at once.
        setTimeout(() => (memory.__searchWordsBuild = undefined), 60_000).unref?.();
      });
    if (!have) await Promise.race([memory.__searchWordsBuild, new Promise((r) => setTimeout(r, 8000))]);
  }
  return memory.__searchWords?.lex ?? null;
}

export interface Suggestions {
  /** Corrected or shortened searches that do find products. */
  didYouMean: string[];
  /** For very general searches. */
  narrower: string[];
}

const NONE: Suggestions = { didYouMean: [], narrower: [] };

export async function suggestFor(p: SearchParams, total: number): Promise<Suggestions> {
  if (!p.q) return NONE;
  try {
    const lex = await getLexicon();
    if (!lex) return NONE;
    if (isVague(p.q, total)) {
      const own = narrower(p.q, await sampleNames(p, 800), lex);
      const form = own.length < FEW_NARROWER ? otherForm(p.q, lex) : null;
      const more = form ? narrower(form, await sampleNames({ ...p, q: form }, 800), lex) : [];
      return { didYouMean: [], narrower: distinct([...own, ...more]).slice(0, 6) };
    }
    const tried: { q: string; score: number }[] = [];
    // A few at a time: the site has five database connections.
    const list = proposals(p.q, lex, total);
    for (let i = 0; i < list.length; i += 2) {
      const counts = await Promise.all(list.slice(i, i + 2).map((x) => countProducts({ ...p, q: x.q })));
      counts.forEach((n, k) => {
        if (n > Math.max(0, total * 3)) tried.push({ q: list[i + k].q, score: list[i + k].score + 0.5 * Math.log(n) });
      });
    }
    tried.sort((a, b) => b.score - a.score);
    // Much less likely readings only distract.
    return { didYouMean: distinct(tried.filter((x) => x.score > tried[0].score - 2.5).map((x) => x.q)).slice(0, 3), narrower: [] };
  } catch (e) {
    // The results are already on the page; suggestions are an extra.
    console.error("Search suggestions:", e instanceof Error ? e.message : e);
    return NONE;
  }
}
