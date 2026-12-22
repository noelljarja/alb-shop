/**
 * The words the gift helper understands: who the gift is for, what they like, the occasion.
 * Words are normalized (lowercase, no ë/ç). A word ending in * also matches longer forms, which covers
 * Albanian endings: "gjysh*" finds gjysh, gjyshi, gjyshin. Longer phrases win over shorter ones.
 * The daily learning step (src/lib/gift-learning.ts) adds words to these lists in the database, not here.
 */

/** Who suits which ideas; see the groups in gift-ideas.ts. */
export type GiftGroup = "partner" | "family" | "work" | "couple" | "friend" | "kid" | "baby" | "teen";

export interface Recipient {
  id: string;
  /** Shown in answers: "Për mamin" / "For mum". */
  sq: string;
  en: string;
  gender: "f" | "m" | null;
  /** Usual ages, until the visitor says one. */
  ages: [number, number];
  groups: GiftGroup[];
  words: string[];
}

export interface Tag {
  id: string;
  sq: string;
  en: string;
  words: string[];
}

export const RECIPIENTS: Recipient[] = [
  { id: "mum", sq: "mamin", en: "mum", gender: "f", ages: [35, 65], groups: ["family"], words: ["mam*", "nena", "nenes", "nenen", "nene", "nenes sime", "nanes", "nana", "mum*", "mom*", "mother*", "vjehrr*", "mother in law"] },
  { id: "dad", sq: "babin", en: "dad", gender: "m", ages: [35, 65], groups: ["family"], words: ["babi*", "baba", "babai*", "babes", "babane", "babait", "dad", "dads", "daddy", "father*", "vjehrr", "vjehrri*", "father in law"] },
  { id: "parents", sq: "prindërit", en: "parents", gender: null, ages: [40, 70], groups: ["family", "couple"], words: ["prind*", "parents", "mami dhe babi"] },
  { id: "grandma", sq: "gjyshen", en: "grandma", gender: "f", ages: [60, 90], groups: ["family"], words: ["gjyshe", "gjyshen", "gjyshes", "gjyshja", "gjyshe*", "grandma*", "grandmother*", "granny"] },
  { id: "grandpa", sq: "gjyshin", en: "grandpa", gender: "m", ages: [60, 90], groups: ["family"], words: ["gjysh", "gjyshi*", "grandpa*", "grandfather*", "granddad*"] },
  { id: "wife", sq: "gruan", en: "wife", gender: "f", ages: [25, 60], groups: ["partner"], words: ["gruan time", "gruas sime", "gruaja ime", "bashkeshorte*", "bashkeshortja", "wife*"] },
  { id: "husband", sq: "burrin", en: "husband", gender: "m", ages: [25, 60], groups: ["partner"], words: ["burrin tim", "burrit tim", "burri im", "bashkeshort", "bashkeshorti*", "husband*", "hubby"] },
  { id: "girlfriend", sq: "të dashurën", en: "girlfriend", gender: "f", ages: [16, 40], groups: ["partner"], words: ["te dashuren", "te dashures", "e dashura", "dashures", "dashuren", "dashura", "te fejuaren", "te fejuares", "fejuara", "fejuares", "fejuaren", "girlfriend*", "gf", "fiancee"] },
  { id: "boyfriend", sq: "të dashurin", en: "boyfriend", gender: "m", ages: [16, 40], groups: ["partner"], words: ["te dashurin", "te dashurit", "i dashuri", "dashurin", "dashurit", "te fejuarin", "te fejuarit", "fejuari", "fejuarin", "fejuarit", "boyfriend*", "bf", "fiance"] },
  { id: "partner", sq: "partnerin", en: "partner", gender: null, ages: [18, 60], groups: ["partner"], words: ["partner*", "gjysmen tjeter"] },
  { id: "sister", sq: "motrën", en: "sister", gender: "f", ages: [14, 45], groups: ["family", "friend"], words: ["moter*", "motr*", "kunata", "kunaten", "kunates", "sister*", "sis"] },
  { id: "brother", sq: "vëllain", en: "brother", gender: "m", ages: [14, 45], groups: ["family", "friend"], words: ["vella*", "vllau*", "vllai*", "kunati", "kunatin", "kunatit", "brother*", "bro"] },
  { id: "aunt", sq: "teze ose hallë", en: "aunt", gender: "f", ages: [35, 65], groups: ["family"], words: ["teze*", "tezja", "halle", "halla", "hallen", "halles", "aunt*"] },
  { id: "uncle", sq: "xhaxhain ose dajën", en: "uncle", gender: "m", ages: [35, 65], groups: ["family"], words: ["xhaxha*", "daje", "daja", "dajen", "dajes", "uncle*"] },
  { id: "baby", sq: "bebin", en: "a baby", gender: null, ages: [0, 1], groups: ["baby"], words: ["bebe*", "bebi*", "foshnj*", "baby", "babies", "newborn*", "i posalindur", "e posalindur", "posalindur*"] },
  { id: "girl", sq: "vajzën", en: "a girl", gender: "f", ages: [5, 11], groups: ["kid"], words: ["vajze*", "vajza*", "vajzes", "vajzen", "goce*", "goca*", "cupe*", "cupa*", "cuca", "girl", "girls", "daughter*", "mbesa*", "mbese*", "bija", "bijen", "bijes", "niece*", "granddaughter*"] },
  { id: "boy", sq: "djalin", en: "a boy", gender: "m", ages: [5, 11], groups: ["kid"], words: ["djal*", "djem*", "cun", "cuni*", "boy", "boys", "son", "sons", "nipi*", "nipa*", "nip", "biri", "birin", "birit", "nephew*", "grandson*"] },
  { id: "child", sq: "fëmijën", en: "a child", gender: null, ages: [4, 11], groups: ["kid"], words: ["femij*", "kalama*", "kid", "kids", "child", "children", "toddler*"] },
  { id: "teen", sq: "adoleshentin", en: "a teenager", gender: null, ages: [13, 18], groups: ["teen", "friend"], words: ["adoleshent*", "teen*"] },
  { id: "friend-f", sq: "shoqen", en: "a friend (her)", gender: "f", ages: [16, 50], groups: ["friend"], words: ["shoqe*", "shoqja", "shoqes", "mikesh*"] },
  { id: "friend-m", sq: "shokun", en: "a friend (him)", gender: "m", ages: [16, 50], groups: ["friend"], words: ["shok", "shoku*", "mik", "miku*"] },
  { id: "friend", sq: "një mik", en: "a friend", gender: null, ages: [18, 50], groups: ["friend"], words: ["friend*", "miqte", "miqve", "shoket", "best friend"] },
  { id: "colleague-f", sq: "kolegen", en: "a colleague (her)", gender: "f", ages: [22, 60], groups: ["work"], words: ["kolege", "kolegia", "kolegen", "koleges", "kolegja", "shefja", "shefen", "shefes"] },
  { id: "colleague", sq: "kolegun", en: "a colleague", gender: null, ages: [22, 60], groups: ["work"], words: ["koleg", "kolegu*", "koleget", "kolegeve", "colleague*", "coworker*"] },
  { id: "boss", sq: "shefin", en: "the boss", gender: null, ages: [30, 65], groups: ["work"], words: ["shef", "shefi*", "drejtor*", "boss*", "manager*"] },
  { id: "teacher", sq: "mësuesen", en: "a teacher", gender: null, ages: [25, 65], groups: ["work"], words: ["mesues*", "mesimdhenes*", "edukator*", "profesor*", "teacher*", "doktor*", "mjeku*", "doctor*"] },
  { id: "couple", sq: "çiftin", en: "a couple", gender: null, ages: [25, 60], groups: ["couple"], words: ["cift", "cifti*", "ciftin", "couple*", "porsamartuar*", "te martuar*"] },
  { id: "woman", sq: "një grua", en: "a woman", gender: "f", ages: [20, 60], groups: ["friend", "family"], words: ["grua", "gruan", "gruas", "gruaja", "femer*", "femra*", "woman", "women", "her", "zonj*"] },
  { id: "man", sq: "një burrë", en: "a man", gender: "m", ages: [20, 60], groups: ["friend", "family"], words: ["burr*", "mashkull*", "meshkuj*", "man", "men", "him", "zoteri*"] },
];

export const INTERESTS: Tag[] = [
  { id: "cooking", sq: "gatimi", en: "cooking", words: ["gatim*", "gatua*", "kuzhin*", "kuzhinier*", "cook*", "kitchen", "baking", "chef"] },
  { id: "coffee", sq: "kafeja", en: "coffee", words: ["kafe", "kafes", "kafen", "kafeja", "kafene*", "coffee", "espresso"] },
  { id: "tea", sq: "çaji", en: "tea", words: ["caj", "caji*", "cajin", "cajrat", "tea"] },
  { id: "wine", sq: "vera dhe pijet", en: "wine and spirits", words: ["vere", "veren", "veres", "vera", "wine", "uiski", "whisky", "whiskey", "raki*", "birr*", "alkool*", "pije", "pijet", "beer"] },
  { id: "sweets", sq: "ëmbëlsirat", en: "sweets", words: ["embelsir*", "cokollat*", "embla", "chocolate*", "sweets", "cake*", "torta*", "torte*"] },
  { id: "beauty", sq: "bukuria", en: "beauty", words: ["bukuri*", "kozmetik*", "beauty", "cosmetic*"] },
  { id: "makeup", sq: "grimi", en: "make-up", words: ["grim*", "make up", "makeup", "makijazh*", "buzekuq*"] },
  { id: "skincare", sq: "kujdesi për lëkurën", en: "skincare", words: ["skincare", "skin care", "kujdesi per lekuren", "kujdes per lekuren", "lekuren", "kremra*", "krem*"] },
  { id: "hair", sq: "flokët", en: "hair", words: ["floke*", "hair"] },
  { id: "grooming", sq: "kujdesi personal", en: "grooming", words: ["mjekr*", "rruaj*", "beard*", "shaving", "grooming"] },
  { id: "perfume", sq: "parfumet", en: "perfume", words: ["parfum*", "perfume*", "aroma*", "fragrance*"] },
  { id: "jewelry", sq: "bizhuteritë", en: "jewellery", words: ["bizhu*", "stoli*", "jewel*", "varese", "vathe", "byzylyk*", "unaze*", "gjerdan*", "ari", "argjend*"] },
  { id: "watches", sq: "orët", en: "watches", words: ["ore dore", "ora dore", "oret", "watch", "watches"] },
  { id: "fashion", sq: "moda", en: "fashion", words: ["mode", "moda", "modes", "moden", "veshje*", "vishet", "stil", "fashion", "clothes", "style*", "elegant*", "cante*", "canta*"] },
  { id: "relax", sq: "relaksi", en: "relaxing", words: ["relaks*", "relax*", "qetesi*", "pushim ne shtepi", "spa", "stres*", "gjum*", "sleep*", "wellness"] },
  { id: "health", sq: "shëndeti", en: "health", words: ["shendet*", "health*"] },
  { id: "home", sq: "dekorimi i shtëpisë", en: "home decor", words: ["dekor*", "shtepi*", "home", "decor*", "interior*", "mobil*"] },
  { id: "garden", sq: "kopshti", en: "gardening", words: ["kopsht*", "bime*", "lule*", "garden*", "plant*", "flower*"] },
  { id: "diy", sq: "punët me vegla", en: "DIY", words: ["vegla*", "riparim*", "riparo*", "ndertim*", "mjeshter*", "zdrukth*", "diy", "tools", "punime dore ne shtepi"] },
  { id: "cars", sq: "makinat", en: "cars", words: ["makin*", "vetur*", "automobil*", "car", "cars", "shofer*", "driving"] },
  { id: "motorcycles", sq: "motorët", en: "motorcycles", words: ["motor*", "motocikl*", "motorcycle*", "motorbike*"] },
  { id: "music", sq: "muzika", en: "music", words: ["muzik*", "kendo*", "kenge*", "music*", "sing*", "koncert*", "kufje*", "headphone*"] },
  { id: "instruments", sq: "instrumentet muzikore", en: "musical instruments", words: ["instrument*", "kitar*", "piano*", "violin*", "guitar*", "i bie kitares"] },
  { id: "tech", sq: "teknologjia", en: "technology", words: ["teknolog*", "elektronik*", "tech*", "gadget*", "telefon*", "kompjuter*", "computer*", "programim*", "programues*"] },
  { id: "gaming", sq: "lojërat video", en: "video games", words: ["gaming", "gamer*", "video loj*", "videoloj*", "loje video", "lojera video", "lojerat video", "playstation*", "ps5", "ps4", "xbox*", "nintendo*", "fortnite", "minecraft", "video game*"] },
  { id: "photo", sq: "fotografia", en: "photography", words: ["foto*", "photo*", "camera*", "kamer*"] },
  { id: "movies", sq: "filmat", en: "films and series", words: ["film*", "serial*", "kinema*", "movie*", "netflix", "marvel*", "disney*", "superhero*", "star wars"] },
  { id: "anime", sq: "anime", en: "anime", words: ["anime*", "manga*"] },
  { id: "art", sq: "arti dhe piktura", en: "art and painting", words: ["art", "arti*", "artin", "piktur*", "pikto*", "vizatim*", "vizato*", "art", "artist*", "paint*", "draw*"] },
  { id: "crafts", sq: "punët e dorës", en: "crafts", words: ["pune dore", "punedore", "punimet e dores", "punime dore", "krijimtar*", "kreativ*", "qep*", "thurj*", "craft*", "creative", "knit*"] },
  { id: "reading", sq: "leximi", en: "reading", words: ["lexo*", "lexim*", "lexues*", "liber*", "libra*", "librin", "roman*", "read*", "book*"] },
  { id: "history", sq: "historia", en: "history", words: ["histori*", "history"] },
  { id: "writing", sq: "shkrimi", en: "writing", words: ["shkrua*", "shkrim*", "writ*"] },
  { id: "travel", sq: "udhëtimet", en: "travel", words: ["udhet*", "travel*", "shetit*", "eksplor*"] },
  { id: "camping", sq: "natyra dhe kampingu", en: "outdoors and camping", words: ["kamp*", "natyr*", "mal", "mali", "malin", "male", "malet", "hiking", "ecje*", "camp*", "outdoor*", "nature"] },
  { id: "fishing", sq: "peshkimi", en: "fishing", words: ["peshk*", "gjueti*", "fishing"] },
  { id: "beach", sq: "plazhi", en: "the beach", words: ["plazh*", "deti", "detin", "beach*"] },
  { id: "swimming", sq: "noti", en: "swimming", words: ["not", "noti*", "notuar", "noton", "swim*"] },
  { id: "fitness", sq: "palestra", en: "fitness", words: ["palest*", "fitnes*", "stervit*", "gym", "sport*", "workout*", "peshat"] },
  { id: "yoga", sq: "joga", en: "yoga", words: ["joga", "joge*", "yoga", "pilates", "meditim*"] },
  { id: "running", sq: "vrapimi", en: "running", words: ["vrap*", "run", "running", "runner", "maraton*"] },
  { id: "football", sq: "futbolli", en: "football", words: ["futboll*", "football*", "soccer"] },
  { id: "basketball", sq: "basketbolli", en: "basketball", words: ["basket*"] },
  { id: "tennis", sq: "tenisi", en: "tennis", words: ["tenis*", "tennis", "ping pong", "pingpong"] },
  { id: "cycling", sq: "biçikleta", en: "cycling", words: ["bicikl*", "ciklizem*", "cikliz*", "bike*", "cycling", "bicycle*"] },
  { id: "pets", sq: "kafshët shtëpiake", en: "pets", words: ["qen", "qeni*", "qente*", "mace*", "maca*", "macja*", "kafshe shtepi*", "dog", "dogs", "cat", "cats", "pet", "pets", "ka qen", "ka mace"] },
  { id: "animals", sq: "kafshët", en: "animals", words: ["kafshe*", "dinozaur*", "animal*", "dinosaur*", "kuaj*"] },
  { id: "lego", sq: "ndërtimi me LEGO", en: "LEGO and building", words: ["lego*", "ndertoje", "te ndertoje", "building", "kuba*"] },
  { id: "dolls", sq: "kukullat", en: "dolls", words: ["kukull*", "barbie*", "doll*", "princes*", "frozen", "elsa"] },
  { id: "science", sq: "shkenca", en: "science", words: ["shkenc*", "eksperiment*", "astronom*", "hapesir*", "yjet", "robot*", "science", "space"] },
  { id: "boardgames", sq: "lojërat e tavolinës", en: "board games", words: ["loje tavoline", "lojera tavoline", "lojerat e tavolines", "lojera shoqerore", "shah*", "puzzle*", "board game*", "chess"] },
  { id: "school", sq: "shkolla", en: "school", words: ["shkoll*", "mesim*", "student*", "school", "studying"] },
  { id: "party", sq: "festat", en: "parties", words: ["party*", "festo*", "balon*"] },
];

export const OCCASIONS: Tag[] = [
  { id: "birthday", sq: "ditëlindje", en: "birthday", words: ["ditelindj*", "datelindj*", "birthday*", "bday"] },
  { id: "newyear", sq: "Viti i Ri", en: "New Year and Christmas", words: ["vitin e ri", "viti i ri", "vitit te ri", "vit te ri", "krishtlindj*", "fundvit*", "new year*", "christmas", "xmas", "secret santa"] },
  { id: "valentine", sq: "Shën Valentin", en: "Valentine's Day", words: ["shen valentin*", "valentin*", "14 shkurt*"] },
  { id: "womensday", sq: "8 Marsi", en: "Mother's or Women's Day", words: ["8 mars*", "tete mars*", "7 mars*", "dita e nenes", "diten e nenes", "dites se nenes", "festen e nenes", "mothers day", "mother s day", "women s day"] },
  { id: "wedding", sq: "martesë", en: "wedding", words: ["martes*", "dasm*", "nusja*", "nuse*", "nusen", "wedding*"] },
  { id: "engagement", sq: "fejesë", en: "engagement", words: ["fejes*", "engagement"] },
  { id: "anniversary", sq: "përvjetor", en: "anniversary", words: ["pervjetor*", "anniversar*"] },
  { id: "babybirth", sq: "lindje", en: "a new baby", words: ["lindja", "lindje", "lindjes", "lindjen", "porsalindur*", "baby shower", "pagezim*", "christening", "shtatzen*", "pregnan*"] },
  { id: "housewarming", sq: "shtëpi e re", en: "housewarming", words: ["shtepi e re", "shtepi te re", "shtepine e re", "shtepise se re", "shtepi re", "apartament* i ri", "apartamentin e ri", "housewarming", "new home", "new house"] },
  { id: "graduation", sq: "diplomim", en: "graduation", words: ["diplom*", "mature", "matura", "maturen", "graduat*"] },
  { id: "school", sq: "fillimi i shkollës", en: "starting school", words: ["fillimi i shkolles", "fillon shkollen", "klasen e pare", "back to school"] },
  { id: "eid", sq: "Bajram", en: "Eid", words: ["bajram*", "eid"] },
  { id: "retirement", sq: "dalje në pension", en: "retirement", words: ["pension*", "retire*"] },
  { id: "getwell", sq: "shërim i shpejtë", en: "get well", words: ["semur*", "sherim*", "spital*", "get well", "operacion*"] },
  { id: "thanks", sq: "falënderim", en: "thank you", words: ["falender*", "mirenjohj*", "thank*"] },
];

/** Words that say nothing about the gift: not reported as "not understood". */
export const FILLER = new Set(
  `a ai ajo akoma ala apo as asgje ashtu atij atje ato ata ate aq bej bej bere bleja blej blerje bler blini buxhet buxheti buxhetin buxhetit cdo cfare cilin cila cka c cm da dale dhe di diçka dicka dike dikush disa do dot dhurate dhurata dhuraten dhurates dhuratat dhuroj dhurosh dua duhet duhej duke e edhe eshte esht faleminderit gje gjej gjeni gjithcka gjithe gjithmone gjithnje hej hi i ide idete ideja iden im ime imi ishte ja jam jane jap jemi jo ju ka kam kane kaq kemi kerkoj ketij kete keta kesaj kjo ky keshtu ku kur kush le leke lek lutem ma mbi me merr marr marre marrim me mendoj mezi me mund mundem mos mu mua mire mir miredita mirembrema mos mua na ndihme ndihmo ndihmoni ndonje nder ne nen nese nga nje njeri njeriu nuk o ose pa pak pa per perafersisht pelqen pelqejne pelqente pelqeje po por prej qe qofte rreth s sa se shume si sic sime so sugjero sugjerim sugjerime sugjeroni sugjeroj sot ta tani te tek te tij time tim timin tjeter tjera ti tyre u une vetem vec vet vete vit vite vjec vjecar vjecare vjet vleres vlere vlera zot adhuron adhurojne do don dashur pasion pasionuar apasionuar hobi hobby fans tifoz tifozi tifoze interesuar merret qejf qefi jeton punon mos para lira shtrenjte cmim cmimi mbaj mend special speciale vecante bukur bukura mirat origjinal origjinale befasi surprize person personi dikujt familje familja familjen familjes afer vogel vogla madh madhe re ri rinj reja lehte thjesht thjeshte praktike praktik dobishme perdor perdore moshe mosha moshen pershendetje tungjatjeta ckemi flm rrofsh hallo pune punes punen
  about above an and any anything are around as at be because been best budget buy but by can cheap could do does doesn don euro euros everything expensive find for from fun get gift gifts give good great had has have he hello help her hers hey hi him his hello how i idea ideas if im in is it its just know lek like likes looking love loves lovely maybe me more most much my need nice no not of old older on one only or other our person please present presents really recommend she should show small some someone something special suggest suggestion suggestions surprise thank thanks that the their them they thing things this to too under up us useful very want wants we what which who will with would year years yes you your young younger turning turns into enjoys enjoy fan hobby hobbies interested unique original month months muaj muajsh old eur all`
    .split(/\s+/)
    .filter(Boolean),
);
