import { describe as group, expect, it, test } from "vitest";
import categories from "../data/categories.json";
import { INTERESTS, OCCASIONS, RECIPIENTS } from "@/shared/gift-words";
import {
  booleanQuery, buildVocabulary, childrenToo, describe, IDEAS, mergeRequest, nameFit, nextQuestion, NOTHING_LEARNED, parseMessage, rankIdeas, scrub, type GiftRequest,
} from "@/shared/gifts";
import { normalizeText } from "@/shared/normalize";

const vocab = buildVocabulary();
const ask = (text: string, prev?: GiftRequest, asked?: string) => mergeRequest(prev, parseMessage(text, vocab, 100, asked));
const top = (text: string, n = 6) => rankIdeas(ask(text)).slice(0, n).map((x) => x.idea.id);

group("gift ideas list", () => {
  const slugs = new Set(categories.flatMap((c) => [c.slug, ...(c.children ?? []).map((x) => x.slug)]));
  const interests = new Set(INTERESTS.map((x) => x.id));
  const occasions = new Set(OCCASIONS.map((x) => x.id));
  it("has valid lines", () => {
    expect(IDEAS.length).toBeGreaterThan(240);
    expect(new Set(IDEAS.map((i) => i.id)).size).toBe(IDEAS.length);
    for (const i of IDEAS) {
      const at = `idea ${i.id}`;
      expect(i.sq && i.en, at).toBeTruthy();
      expect(booleanQuery(i.searches), at).not.toBe("");
      expect(i.categories.filter((c) => !slugs.has(c)), at).toEqual([]);
      expect(i.categories.length, at).toBeGreaterThan(0);
      expect(i.interests.filter((x) => !interests.has(x)), at).toEqual([]);
      expect(i.occasions.filter((x) => !occasions.has(x)), at).toEqual([]);
      expect(i.ages[0] <= i.ages[1], at).toBe(true);
      expect(Number.isFinite(i.weight), at).toBe(true);
      expect(i.searches.join(" "), at).toMatch(/^[a-z0-9 -]+$/);
    }
  });
  it("never offers alcohol to minors", () => {
    for (const i of IDEAS) if (i.categories.includes("alcohol") && i.categories.length === 1) expect(i.ages[0]).toBeGreaterThanOrEqual(18);
  });
  it("has at least one idea for every interest and occasion", () => {
    for (const x of interests) expect(IDEAS.some((i) => i.interests.includes(x)), x).toBe(true);
    for (const x of occasions) expect(IDEAS.some((i) => i.occasions.includes(x)), x).toBe(true);
  });
});

// Typical requests: [text, what must be understood].
const REQUESTS: [string, Partial<GiftRequest>][] = [
  ["dhuratë për mamin, i pëlqen kuzhina, deri 3000 lekë", { recipient: "mum", interests: ["cooking"], max: 3000 }],
  ["dua nje dhurate per babin qe i pelqen peshkimi", { recipient: "dad", interests: ["fishing"] }],
  ["Diçka për të dashurën për Shën Valentin", { recipient: "girlfriend", occasion: "valentine" }],
  ["dhurate per te dashurin, 5000 leke", { recipient: "boyfriend", max: 5000 }],
  ["për gjyshen", { recipient: "grandma" }],
  ["për gjyshin që i pëlqen kopshti", { recipient: "grandpa", interests: ["garden"] }],
  ["djalë 8 vjeç, i pëlqejnë makinat dhe lego", { recipient: "boy", age: [8, 8], interests: ["cars", "lego"] }],
  ["vajza ime 5 vjeçare", { recipient: "girl", age: [5, 5] }],
  ["vajzë 5-7 vjeç nën 2.000 lekë", { recipient: "girl", age: [5, 7], max: 2000 }],
  ["bebe 6 muajsh", { recipient: "baby", age: [0, 0] }],
  ["dhuratë për lindje djali", { recipient: "baby", occasion: "babybirth" }],
  ["për shoqen time të ngushtë, ditëlindje, 20 euro", { recipient: "friend-f", occasion: "birthday", max: 2000 }],
  ["shoku im është gamer", { recipient: "friend-m", interests: ["gaming"] }],
  ["dhurate per kolegun mbi 1000 deri 2000 leke", { recipient: "colleague", min: 1000, max: 2000 }],
  ["dhuratë për shefin", { recipient: "boss" }],
  ["për mësuesen, rreth 1500 lekë", { recipient: "teacher", min: 900, max: 1875 }],
  ["shtëpi e re për një çift", { recipient: "couple", occasion: "housewarming" }],
  ["dasmë, 100 euro", { occasion: "wedding", max: 10000 }],
  ["motrës i pëlqen grimi", { recipient: "sister", interests: ["makeup"] }],
  ["për vëllain, palestër", { recipient: "brother", interests: ["fitness"] }],
  ["dhuratë 8 marsi për mamin", { recipient: "mum", occasion: "womensday" }],
  ["për burrin tim, përvjetor, 100-200 euro", { recipient: "husband", occasion: "anniversary", min: 10000, max: 20000 }],
  ["për gruan time parfum", { recipient: "wife", interests: ["perfume"] }],
  ["dhuratë për nënën që pi shumë kafe", { recipient: "mum", interests: ["coffee"] }],
  ["adoleshent 15 vjeç muzikë", { recipient: "teen", age: [15, 15], interests: ["music"] }],
  ["per nje femer 30 vjece qe i pelqen leximi", { recipient: "woman", age: [30, 30], interests: ["reading"] }],
  ["burrë 50 vjeç, vegla pune", { recipient: "man", age: [50, 50], interests: ["diy"] }],
  ["dhurate per vitin e ri per femije", { recipient: "child", occasion: "newyear" }],
  ["10 mijë lekë për prindërit", { recipient: "parents", max: 10000 }],
  ["30 mijë lekë të vjetra për tezen", { recipient: "aunt", max: 3000 }],
  ["diplomimi i kushëririt", { occasion: "graduation" }],
  ["për dikë që ka mace", { interests: ["pets"] }],
  ["dhuratë deri 50 euro për të fejuarën", { recipient: "girlfriend", max: 5000 }],
  ["dhuratë për mamin por nuk i pëlqen gatimi", { recipient: "mum", interests: [] }],
  ["mami i pëlqen kafeja por jo çaji", { recipient: "mum", interests: ["coffee"] }],
  ["gift for my mum who loves gardening under 30 euros", { recipient: "mum", interests: ["garden"], max: 3000 }],
  ["birthday gift for an 8-year-old boy who likes football", { recipient: "boy", age: [8, 8], interests: ["football"], occasion: "birthday" }],
  ["something for my boyfriend, he likes gaming", { recipient: "boyfriend", interests: ["gaming"] }],
  ["present for grandpa up to 5000 lek", { recipient: "grandpa", max: 5000 }],
  ["my wife likes jewellery, 50-100 euro", { recipient: "wife", interests: ["jewelry"], min: 5000, max: 10000 }],
  ["secret santa for a colleague, €10", { recipient: "colleague", occasion: "newyear", max: 1000 }],
  ["baby shower gift", { recipient: "baby", occasion: "babybirth" }],
  ["housewarming gift for friends", { recipient: "friend", occasion: "housewarming" }],
  ["dad, coffee, max 4000", { recipient: "dad", interests: ["coffee"], max: 4000 }],
  ["Dhuratë për Bajram për hallën", { recipient: "aunt", occasion: "eid" }],
  ["i pëlqen udhëtimi dhe fotografia", { interests: ["travel", "photo"] }],
  ["për çiftin e porsamartuar", { recipient: "couple" }],
  ["dhuratë për nipin 3 vjeç", { recipient: "boy", age: [3, 3] }],
  ["per mbesen 12 vjec qe i pelqen vizatimi", { recipient: "girl", age: [12, 12], interests: ["art"] }],
  ["mjekut si falënderim", { recipient: "teacher", occasion: "thanks" }],
];

group("understanding requests", () => {
  test.each(REQUESTS)("%s", (text, want) => {
    expect(ask(text)).toMatchObject(want);
  });
  it("keeps what is unknown", () => {
    expect(parseMessage("dhuratë për vëllain, tifoz i Barcelonës", vocab).unknown).toEqual(["barcelones"]);
    expect(parseMessage("Përshëndetje!", vocab)).toMatchObject({ unknown: [], empty: true });
    expect(parseMessage("Diçka për shefin tim që ka gjithçka", vocab).unknown).toEqual([]);
  });
});

group("a conversation", () => {
  it("adds up", () => {
    let r = ask("për babin");
    expect(nextQuestion(r, "sq")?.id).toBe("interests");
    r = ask("makina", r);
    expect(nextQuestion(r, "sq")?.id).toBe("budget");
    r = ask("Deri 3000 lekë", r);
    expect(r).toMatchObject({ recipient: "dad", interests: ["cars"], max: 3000 });
    expect(nextQuestion(r, "sq")).toBeNull();
    expect(describe(r, "sq")).toEqual(["Për babin", "Makinat", "Deri 3.000 lekë"]);
    r = mergeRequest(r, parseMessage("më lirë", vocab), 2000);
    expect(r.max).toBe(1400);
  });
  it("starts over for someone else but keeps the budget", () => {
    const r = ask("tani për motrën", ask("për babin, peshkim, deri 3000 lekë"));
    expect(r).toMatchObject({ recipient: "sister", interests: [], max: 3000 });
  });
  it("asks children's age and reads a bare number", () => {
    const r = ask("për djalin");
    expect(nextQuestion(r, "sq")?.id).toBe("age");
    expect(ask("6", r, "age").age).toEqual([6, 6]);
  });
  it("understands its own buttons", () => {
    const seen = (r: GiftRequest) => (["sq", "en"] as const).flatMap((l) => (nextQuestion(r, l)?.options ?? []).map((o) => ({ q: nextQuestion(r, l)!.id, o })));
    const cases = [ask(""), ask("djalë"), ask("mami"), ask("babi"), ask("prindërit"), ask("djalë 6 vjeç"), ask("mami, kafe")];
    for (const { q, o } of cases.flatMap(seen)) {
      const p = parseMessage(o.text, vocab, 100, q);
      expect(p.unknown, o.text).toEqual([]);
      expect({ recipient: p.recipients.length, age: p.age ? 1 : 0, interests: p.interests.length, budget: p.max ?? p.min ?? 0 }[q], o.text).toBeGreaterThan(0);
    }
  });
});

group("ranking", () => {
  it("suits the person", () => {
    expect(rankIdeas(ask("për mamin, gatim")).slice(0, 8).every((x) => x.idea.interests.includes("cooking"))).toBe(true);
    expect(top("djalë 8 vjeç lego")[0]).toBe("lego-kids");
    expect(top("bebe").some((i) => i.startsWith("baby-"))).toBe(true);
    expect(top("babi peshkim")[0]).toBe("fishing");
    expect(top("e dashura shën valentin", 8)).toEqual(expect.arrayContaining(["necklace", "perfume-women"]));
    expect(top("shoku gamer").some((i) => /game|controller|gaming/.test(i))).toBe(true);
  });
  it("never crosses the line", () => {
    const all = (t: string) => rankIdeas(ask(t)).map((x) => x.idea);
    expect(all("vajzë 14 vjeç").filter((i) => i.categories.includes("alcohol"))).toEqual([]);
    for (const who of ["mami", "motra", "kolegia", "shoqja", "vajzë 16 vjeç"]) expect(all(who).map((i) => i.id)).not.toContain("lingerie");
    expect(all("motra shkencë").map((i) => i.id)).not.toContain("encyclopedia");
    expect(all("babi").filter((i) => i.gender === "f")).toEqual([]);
    expect(all("për mamin").filter((i) => i.ages[1] <= 18)).toEqual([]);
  });
  it("follows ratings and learned words", () => {
    const learned = { ...NOTHING_LEARNED, weights: { "lego-kids": -20 }, words: [{ word: "barcelon*", kind: "interest" as const, tag: "football" }] };
    expect(rankIdeas(ask("djalë 8 vjeç lego"), learned)[0].idea.id).not.toBe("lego-kids");
    expect(parseMessage("tifoz i Barcelonës", buildVocabulary(learned))).toMatchObject({ interests: ["football"], unknown: [] });
  });
});

group("product names", () => {
  it("matches beginnings, honours exclusions, refuses accessories", () => {
    expect(nameFit("set thikash 3 cope", ["set thik"])).toBeGreaterThan(1);
    expect(nameFit("thika", ["set thik"])).toBe(-1);
    expect(nameFit("loder set thikash", ["set thik -loder"])).toBe(-1);
    expect(nameFit("mbajtese biciklete muri", ["biciklet"])).toBe(-1);
    expect(nameFit("mbajtese telefoni", ["mbajtese telefon"])).toBeGreaterThan(0);
  });
  it("keeps children's things and cleaning products away from adults", () => {
    const idea = (id: string) => IDEAS.find((i) => i.id === id)!;
    const fits = (id: string, name: string, who: string) => nameFit(normalizeText(name), idea(id).searches, childrenToo(idea(id), ask(who))) >= 0.5;
    expect(fits("smartwatch", "Smartwatch per femije me figura te animuara", "burri im")).toBe(false);
    expect(fits("smartwatch", "Mibro Smartwatch Watch GS Active", "burri im")).toBe(true);
    expect(fits("ring", "Suavinex Unazë dhëmbëzimi me ylber silikoni +0m", "gruaja ime")).toBe(false);
    expect(fits("body-set", "Set Materniteti Dhurate i Personalizuar", "mami")).toBe(false);
    expect(fits("air-fryer", "ELBOW GREASE AIR FRYER CLEANER 500ML", "mami")).toBe(false);
    expect(fits("lego-kids", "Lego Sweatpants Lwpino", "djalë 8 vjeç")).toBe(false);
    expect(fits("hamper", "Set 3 kuti dhuratash kartoni, jeshile", "kolegu")).toBe(false);
    expect(fits("kids-book", "Përralla për fëmijë 5 vjeç", "vajzë 5 vjeç")).toBe(true);
    expect(fits("fishing", "Kuti", "babi")).toBe(false);
    expect(fits("air-fryer", "Shtroje silikoni për air fryer, set 6 copë", "mami")).toBe(false);
    expect(fits("air-fryer", "Air Fryer Me Panel Digjital Hoco 4.5L", "mami")).toBe(true);
    expect(fits("tablet", "Laps për IPad Tech-Protect Digital Stylus, i bardhë", "burri im")).toBe(false);
    expect(fits("tablet", "Oteeto Tablet TAB 11 Pro Stylus 8/512GB", "burri im")).toBe(true);
    expect(fits("colored-pencils", "Lapsa me ngjyra, Colors, 12 ngjyra", "vajzë 9 vjeç")).toBe(true);
    expect(fits("microscope", "Krah Teleskopik Boom Arm Per Reflektore Godox LSA-16", "djalë 10 vjeç")).toBe(false);
    expect(fits("body-set", "Set Dhurate i Personalizuar, Batanie, Jumper, Tuta, Pupa & Kuti", "mami")).toBe(false);
    expect(fits("tent", "Çadër portative për ndërrim rrobash / tualet kampingu", "shoku")).toBe(false);
    expect(fits("tablet", "Sedipram® Calm and Relax tablets", "burri im")).toBe(false);
    expect(fits("tablet", "Screen Protector, iPad Pro 13″", "burri im")).toBe(false);
    expect(fits("tablet", 'Tablet 11" Xiaomi Redmi Pad SE', "burri im")).toBe(true);
  });
  it("builds a full-text query", () => {
    expect(booleanQuery(["set thik", "knife set -loder"])).toBe("(+set* +thik*) (+knife* +set*) -loder*");
  });
});

group("privacy", () => {
  it("removes names, numbers, addresses and links before storing", () => {
    const s = scrub("Dhuratë për Arbenin në Tiranë, tel 069 123 4567, arben@example.com https://x.al deri 3000 lekë, i pëlqen Kafeja", vocab);
    expect(s).not.toMatch(/Arben|arben|069|4567|x\.al|Tiran/);
    expect(s).toMatch(/3000 lekë/);
    expect(s).toMatch(/Kafeja/);
  });
});
