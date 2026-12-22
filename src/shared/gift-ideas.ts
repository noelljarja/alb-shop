/**
 * What the gift helper can suggest. One idea per line, fields separated by |:
 *   id | Albanian name | English name | searches | categories | gender | ages | interests | occasions | groups | weight
 *
 * - searches: what to look for in product names, alternatives separated by ";". All words of one
 *   alternative must be in the name; words are beginnings ("thik" also finds "thika"). "-word" keeps
 *   products with that word out. No ë or ç.
 * - categories: slugs from data/categories.json the product must be in.
 * - gender: f, m or empty. ages: from-to, of the person who gets the gift.
 * - interests, occasions: ids from gift-words.ts. groups: who it suits best (partner, family, work, couple,
 *   friend, kid, baby); "!group" means never for them.
 * - weight: how well it works when little is known about the person, 0-3.
 * tests/gifts.test.ts checks every line.
 */
export const GIFT_IDEAS = `
# Kitchen and table
knife-set|Set thikash|Knife set|set thik;thika kuzhin;knife set;knives set -loder -lodra -organiz -prerese|kitchen-dining||25-99|cooking|housewarming,wedding|couple,family|1
pan|Tigan i mirë|A good pan|tigan;frying pan -kapak -dorez|kitchen-dining||25-99|cooking|housewarming|family,couple,!work|0
pots|Set tenxheresh|Cookware set|set tenxher;tenxhere set;cookware set|kitchen-dining||28-99|cooking|housewarming,wedding|couple,family,!work|1
cutting-board|Dërrasë prerëse|Cutting board|derras prer;derras druri;cutting board|kitchen-dining||25-99|cooking|housewarming|family,couple|0
apron|Përparëse kuzhine|Kitchen apron|perparese;apron|kitchen-dining,gifts,bedding-textiles||20-99|cooking|housewarming|family,friend|1
spices|Set erëzash dhe mbajtëse|Spice set and rack|mbajtes erez;set erez;spice rack;mbajtese per erez|kitchen-dining||25-99|cooking|housewarming|family,couple|0
serving-board|Pjatë servirjeje|Serving platter|pjat servir;servirese;tabaka servir;serving plate|kitchen-dining||25-99|cooking,home|housewarming,wedding|couple,family|1
plate-set|Set pjatash|Dinner set|set pjat;servis pjat;pjata set;dinner set|kitchen-dining||28-99|cooking,home|housewarming,wedding|couple,family|1
cutlery|Set lugë dhe pirunë|Cutlery set|set lug;takeme;cutlery set;luge pirun|kitchen-dining||28-99|cooking,home|housewarming,wedding|couple,family|0
glasses|Set gotash|Set of glasses|set got;gota set;gota qelq;glasses set -uji|kitchen-dining||22-99|home,wine|housewarming,wedding|couple,friend,family|1
wine-glasses|Gota vere|Wine glasses|gota ver;got ver;wine glass|kitchen-dining,alcohol||25-99|wine|housewarming,anniversary,wedding|couple,friend|1
baking|Tavë dhe forma për ëmbëlsira|Baking tins|forma tort;forme tort;tave torte;forma embelsir;baking mould|kitchen-dining||16-99|cooking,sweets||family,friend|1
mixer|Mikser kuzhine|Kitchen mixer|mikser;stand mixer;hand mixer -rubinet -lavaman|small-appliances,kitchen-dining||25-99|cooking,sweets|housewarming,wedding|family,couple,!work|1
blender|Blender|Blender|blender|small-appliances,kitchen-dining||20-99|cooking,health,fitness|housewarming|family,couple|1
air-fryer|Fritezë me ajër|Air fryer|air fryer;friteze ajr;friteze -cleaner -pastrues -leter -tenxher -shtroj -liner -silikon|small-appliances,kitchen-dining,appliances||25-99|cooking,health|housewarming,wedding|couple,family,!work|2
toaster|Toster|Toaster|toster;toaster|small-appliances,kitchen-dining||22-99|cooking|housewarming|couple,family,!work|0
juicer|Shtrydhëse frutash|Juicer|shtrydhese frut;shtrydhes agrum;juicer|small-appliances,kitchen-dining||25-99|cooking,health|housewarming|family,couple|0
grill-electric|Skarë elektrike|Electric grill|skar elektrik;zgar elektrik;grill elektrik;electric grill|small-appliances,kitchen-dining,garden,camping-outdoor||25-99|cooking|housewarming|family,couple|1
lunch-box|Kuti ushqimi|Lunch box|kuti ushqim;lunch box;ushqimore|kitchen-dining,stationery-school,baby-care||5-60|school,health|school|kid,work|0

# Coffee, tea, sweets, drinks
coffee-machine|Makinë kafeje|Coffee machine|makin kafe;makineri kafe;espresso machine;coffee machine;ekspres kafe -pjes -filter -antikalk|small-appliances,kitchen-dining,appliances,drinks||25-99|coffee|housewarming,wedding,retirement|couple,family,partner|2
moka|Ibrik ose xhezve kafeje|Coffee pot|ibrik;xhezve;moka -elektrik|small-appliances,kitchen-dining||22-99|coffee|housewarming|family|1
coffee-cups|Filxhanë kafeje|Coffee cups|filxhan;coffee cup;espresso cup -mikser -ibrik|kitchen-dining,gifts,drinks||20-99|coffee,home|housewarming|family,friend,work,couple|1
coffee|Kafe e mirë|Good coffee|kafe kok;kafe kapsul;lavazza;illy;nespresso -makin -makineri|drinks,food,grocery||20-99|coffee|thanks|work,friend,family|1
mug|Filxhan i veçantë|A special mug|mug;kupe;krikll;filxhan dhurat -matese -embelsir -couple -cift|kitchen-dining,gifts,small-appliances||10-99|coffee,tea|birthday,thanks,newyear|work,friend|2
thermos|Termos ose gotë termike|Thermos or travel mug|termos;gote termik;thermos;tumbler;insulated bottle|kitchen-dining,small-appliances,camping-outdoor,drinks,fitness||14-80|coffee,tea,camping,travel,fitness|birthday,thanks|work,friend|2
tea-set|Set çaji|Tea set|set caj;cajnik;teapot;tea set -loder -kukull|kitchen-dining,small-appliances||25-99|tea|housewarming|family,couple|1
tea|Çaj i veçantë|Special tea|caj mal;caj bimor;herbal tea;caj -cajnik -filxhan -infermier -mama -nescafe -nespresso -capsul -kapsul -lavazza|drinks,food,grocery||20-99|tea,health,relax|getwell,thanks|family,work|1
chocolate|Çokollata|Chocolates|cokollat kuti;cokollata;praline;baci perugina;ferrero;chocolate -flavor|food,gifts||5-99|sweets|valentine,thanks,womensday,birthday,newyear,eid|partner,friend,work,family|2
sweets-box|Ëmbëlsira|Sweets|bakllava;llokum;embelsir;biskota kuti;panettone|food,gifts||5-99|sweets|eid,newyear,thanks|family,work|1
honey|Mjaltë|Honey|mjalt;honey -shampo -krem -biskot -cereal -fruta -plasmon -nutriben|food,grocery,supplements||25-99|health,tea,cooking|getwell,thanks|family|0
wine|Verë e mirë|A good wine|vere kuqe;vere bardh;vere;wine|alcohol||25-99|wine|housewarming,anniversary,thanks,newyear|work,friend,couple|2
whisky|Uiski|Whisky|uiski;whisky;single malt -krem -kakao|alcohol|m|25-99|wine|birthday,retirement,newyear|work,friend,family|1
sparkling|Verë e gazuar|Sparkling wine|vere gazuar;prosecco;champagne;shampanj|alcohol||25-99|wine|wedding,engagement,anniversary,newyear,graduation|couple,friend,partner|1
liqueur|Liker ose konjak|Liqueur or brandy|liker;konjak;cognac|alcohol||25-99|wine|newyear,retirement|work,family|0

# Beauty and care
perfume-women|Parfum për femra|Perfume for her|parfum femr;eau parfum women;parfum pour femme;parfum donna;toilette women;perfume women -men -uomo -homme -meshkuj|perfumes|f|16-99|perfume,beauty|valentine,womensday,birthday,anniversary|partner,family,!work|3
perfume-men|Parfum për meshkuj|Perfume for him|parfum meshkuj;pour homme;parfum uomo;toilette men;after shave -women -femra -femme -shampo -shower|perfumes|m|16-99|perfume,beauty|valentine,birthday,anniversary|partner,family,!work|3
body-mist|Spërkatës trupi|Body mist|body mist;fragrance mist;sperkates trup -krem -cream -set|perfumes,personal-hygiene,skincare|f|13-40|perfume,beauty|birthday,womensday|friend,family|1
body-set|Set kujdesi për trupin|Body care set|set dhurat;body set;gift set;set kujdes trup -mug -puzzle -lego -him -man -men -uomo -burra -meshkuj -beb -jumper -pupa -batani -tuta|gifts,skincare,personal-hygiene,beauty|f|16-99|beauty,relax,skincare|womensday,birthday,newyear,thanks|friend,family,work|3
body-set-men|Set kujdesi për meshkuj|Grooming set for him|set him;gift box man;gift set men;set meshkuj;set per meshkuj;set burra -vegla -loder|gifts,skincare,personal-hygiene,beauty,perfumes,bags-accessories|m|16-99|grooming,beauty|birthday,newyear,valentine|family,partner,friend|2
face-serum|Serum për fytyrën|Face serum|serum fytyr;face serum;serum vitamin|skincare|f|22-99|skincare,beauty|birthday|partner,family,friend,!work|1
face-cream|Krem i mirë për fytyrën|A good face cream|krem fytyr hidrat;krem anti rrudh;face cream;anti age cream|skincare|f|30-99|skincare,beauty|birthday,womensday|family,partner,!work|1
hand-cream|Krem duarsh|Hand cream|krem duar;hand cream|skincare,personal-hygiene,gifts|f|18-99|skincare,beauty|thanks,womensday|work,friend,family|1
face-mask|Maska për fytyrën|Face masks|mask fytyr;face mask;sheet mask -mbrojt -ffp|skincare|f|15-60|skincare,beauty,relax|birthday|friend,family|1
lipstick|Buzëkuq|Lipstick|buzekuq;lipstick|makeup|f|16-70|makeup,beauty|birthday,womensday|friend,partner,family,!work|1
makeup-palette|Paletë grimi|Make-up palette|palet;palette;eyeshadow|makeup|f|14-50|makeup,beauty|birthday|friend,family,partner,!work|1
makeup-brushes|Furça grimi|Make-up brushes|furc grim;makeup brush;brush set|makeup,beauty|f|14-50|makeup,beauty|birthday|friend,family|0
makeup-bag|Çantë grimi|Make-up bag|cant grim;cant kozmetik;cosmetic bag;makeup bag;cante tualet|bags-accessories,makeup,gifts|f|14-70|makeup,beauty,travel|birthday,womensday|friend,family|1
nail-polish|Manikyr|Nail polish|manikyr;nail polish -heqes -remover -elektrik -preres|makeup|f|13-50|makeup,beauty|birthday|friend|0
hair-dryer|Tharëse flokësh|Hair dryer|tharese flok;hair dryer|haircare,small-appliances,beauty|f|15-70|hair,beauty|birthday,newyear|family,partner,!work|1
hair-straightener|Pistë ose maşë flokësh|Hair straightener|piste flok;drejtues flok;hair straight;mashe flok;hair styler|haircare,small-appliances,beauty|f|15-60|hair,beauty|birthday,newyear|family,partner,!work|1
hair-care|Set për flokët|Hair care set|mask flok;hair mask;vaj flok;hair oil|haircare|f|16-80|hair,beauty|birthday|friend,family,!work|0
shaver|Makinë rroje|Electric shaver|makin rroj;makin rruaj;electric shaver;trimmer;makine qeth|haircare,personal-hygiene,small-appliances,beauty|m|17-90|grooming,beauty|birthday,newyear|family,partner,!work|2
beard-kit|Set për mjekrën|Beard care|mjek vaj;beard;vaj mjekr|haircare,personal-hygiene,skincare,beauty|m|20-65|grooming,beauty|birthday|partner,friend,!work|1
candle|Qiri aromatik|Scented candle|qiri aromat;scented candle;qiri erem;candle|home-decor,gifts,home-garden|f|16-99|relax,home|birthday,housewarming,thanks,womensday|friend,work,family|2
diffuser|Difuzor arome|Aroma diffuser|difuzor;diffuser -mace -flok|home-decor,home-garden,small-appliances,gifts,perfumes,climate||20-99|relax,home|housewarming,thanks|friend,work,family|1
massager|Masazher|Massager|masazh;massager;massage gun -krem -vaj -qen -mac|medical-devices,health,fitness,beauty,small-appliances,electronics||28-99|relax,fitness,health|birthday,newyear,retirement|family,partner,!work|2
bathrobe|Peshqir trupi ose robdishan|Bathrobe or bath towels|robdishan;bathrobe;peshqir set;set peshqir -kuzhin -bebi -plazh|bedding-textiles,underwear,womens-clothing,home-garden||25-99|relax,home|wedding,housewarming,anniversary|couple,family,!work|1
hot-water|Jastëk ngrohës|Heating pad|jastek ngroh;ngrohes elektrik trup;heating pad;batanije elektrik|medical-devices,health,bedding-textiles,small-appliances||45-99|health,relax|getwell,newyear|family|1

# Jewellery, watches, accessories
necklace|Varëse ose gjerdan|Necklace|gjerdan;varese ari;varese argjend;necklace|jewelry-watches|f|13-99|jewelry,fashion|valentine,birthday,anniversary,womensday,graduation|partner,family,friend,!work|3
bracelet|Byzylyk|Bracelet|byzylyk;bracelet -watch -meshkuj -mushk -aromat -junior|jewelry-watches|f|12-99|jewelry,fashion|valentine,birthday,womensday,graduation|partner,friend,family,!work|3
earrings|Vathë|Earrings|vathe;earrings|jewelry-watches|f|10-99|jewelry,fashion|valentine,birthday,womensday|partner,family,friend,!work|2
ring|Unazë|Ring|unaz;ring gold;ring silver|jewelry-watches|f|18-80|jewelry|engagement,anniversary,valentine|partner,!work,!friend|1
watch-women|Orë dore për femra|Watch for her|ore femr;watch women;ladies watch;watch rose gold -strap -rrip|jewelry-watches|f|15-99|watches,jewelry,fashion|birthday,anniversary,graduation|partner,family|2
watch-men|Orë dore për meshkuj|Watch for him|ore meshkuj;ore dore;watch men;automatic watch;quartz watch;watch quartz -strap -rrip -women -femra -lady|jewelry-watches|m|15-99|watches,fashion|birthday,anniversary,graduation,retirement|partner,family|2
bracelet-men|Byzylyk për meshkuj|Bracelet for him|byzylyk meshkuj;byzylyk lekur;bracelet men;bracelet leather -ora -ore -watch|jewelry-watches|m|14-60|jewelry,fashion|valentine,birthday|partner,friend,!work|1
sunglasses|Syze dielli|Sunglasses|syze dielli;sunglasses|eyewear||14-80|fashion,travel,beach|birthday|partner,family,friend|1
wallet|Portofol|Wallet|portofol;wallet;kulet -telefon -iphone -case -femr -cante|bags-accessories,fashion,gifts|m|15-99|fashion|birthday,graduation,newyear|partner,family,friend,work|2
wallet-women|Portofol për femra|Purse|portofol femr;kulet femr;wallet women;portofol|bags-accessories|f|15-99|fashion|birthday,womensday|partner,family,friend|1
belt|Rrip lëkure|Leather belt|rrip lekur;rrip meshkuj;leather belt -ore -watch -pallto -sandal -mule -kepuc -taka -fustan -xhaket -cante|bags-accessories,mens-clothing,fashion|m|18-90|fashion|birthday,newyear|partner,family|1
handbag|Çantë dore për femra|Handbag|cant femr;cant dore;cant krahu;handbag;crossbody;shoulder bag -shkoll -laptop -vegla -meshkuj -camera -puluz -udhet -shpin -vajz -loungefly|bags-accessories|f|15-90|fashion|birthday,womensday,anniversary|partner,family,!work|3
backpack|Çantë shpine|Backpack|cant shpin;backpack -shkoll -femij -lego|bags-accessories||14-50|travel,school,camping|birthday,graduation|friend,family|1
scarf|Shall|Scarf|shall;scarf -bluz -triko -fustan|bags-accessories,womens-clothing,mens-clothing,fashion||16-99|fashion|newyear,womensday,birthday|family,friend,work,partner|1
gloves-hat|Kapele dhe doreza dimri|Winter hat and gloves|kapel lesh;kapuc dimr;doreza dimr;beanie|bags-accessories,womens-clothing,mens-clothing,fashion||10-99|fashion|newyear|family,friend|0
umbrella|Çadër shiu|Umbrella|cader shi;ombrell;umbrella -plazh -kopsht|bags-accessories,home-garden,fashion||18-99|fashion||work,family|0
cap|Kapele|Cap|kapel;baseball cap;snapback -lesh -kokore -helmet -ndertim -kaske|bags-accessories,mens-clothing,sportswear|m|10-45|fashion,football|birthday|friend,family|0
keychain|Mbajtëse çelësash|Keyring|mbajt celesash;varese celes;keychain|gifts,bags-accessories,jewelry-watches,cycling,gaming||10-80|cars,fashion|thanks,graduation|friend,work|1
perfume-case|Kuti bizhuterish|Jewellery box|kuti bizhuteri;jewelry box;jewellery box;kuti per bizhu|home-decor,jewelry-watches,gifts,home-garden|f|12-99|jewelry,home|birthday,womensday|family,friend|1

# Clothes
pyjamas|Pizhame|Pyjamas|pizham;pajama;pyjama -mantel|underwear,womens-clothing,mens-clothing,fashion||14-99|relax,fashion|newyear,birthday|family,partner,!work|1
pyjamas-women|Pizhame për femra|Pyjamas for her|pizham femr;pizham grash;pajama women|underwear,womens-clothing|f|14-99|relax,fashion|newyear,birthday|family,partner,!work|1
slippers|Pantofla shtëpie|Slippers|pantofla;shapka;papuce shtepi;slippers|shoes,bedding-textiles,underwear||14-99|relax,home|newyear,retirement|family,!work|1
sweater|Pulovër|Sweater|pulover;triko lesh;sweater|womens-clothing,mens-clothing,fashion||14-99|fashion|newyear,birthday|family,partner,!work|1
shirt|Këmishë për meshkuj|Shirt for him|kemish meshkuj;kemish burr;shirt men|mens-clothing,fashion|m|16-90|fashion|birthday,graduation|family,partner,!work|1
tshirt|Bluzë|T-shirt|bluz meshkuj;tshirt;shirt|mens-clothing,fashion|m|13-50|fashion|birthday|friend,family,!work|0
tie|Kravatë|Tie|kravat;necktie|mens-clothing,bags-accessories,fashion|m|22-80|fashion|graduation,wedding,birthday|work,family,partner|1
dress|Fustan|Dress|fustan -femij -vajz -kukull|womens-clothing,fashion|f|16-60|fashion|birthday,graduation|partner,family,!work|1
hoodie|Bluzë me kapuç|Hoodie|hoodie;bluz kapuc;sweatshirt|mens-clothing,womens-clothing,sportswear,fashion||12-35|fashion|birthday|friend,family,partner,!work|1
blouse|Bluzë për femra|Blouse|bluz femr;bluz grash;bluz -meshkuj -femij -pune -burr -vajz|womens-clothing,fashion|f|16-80|fashion|birthday,womensday|family,friend,partner,!work|1
socks|Çorape|Socks|corap;socks -kirurgj|underwear,mens-clothing,womens-clothing,sportswear||10-99|fashion|newyear|family,friend,!work|0
lingerie|Të brendshme elegante|Lingerie|lingerie;komplet dantell;dantella|underwear|f|20-60|fashion|valentine,anniversary|partner,!family,!friend,!work,!kid,!teen|0
slippers-kids|Pantofla për fëmijë|Slippers for children|pantofla femij;papuce femij|kids-clothing,shoes||2-11|||kid|0

# Home and decor
vase|Vazo|Vase|vazo -kopsht|home-decor,flowers||25-99|home|housewarming,womensday,wedding|family,couple,friend,work|1
photo-frame|Kornizë fotosh|Photo frame|korniz foto;korniz;photo frame|home-decor,gifts,photo-video,kitchen-dining||18-99|home,photo|anniversary,wedding,birthday,retirement|family,partner,couple,friend|1
painting|Pikturë për mur|Wall art|piktur;tablo;canvas mur;wall art -korniz -penel|home-decor,arts-crafts,home-garden||25-99|home,art|housewarming,wedding|couple,family,work|1
mirror|Pasqyrë dekorative|Decorative mirror|pasqyr dekor;pasqyr mur;pasqyr -makin -banjo -raft -dollap -komod|home-decor,furniture||22-99|home|housewarming,wedding|couple,family,!work|0
lamp|Llambë tavoline|Table lamp|llamb tavolin;abazhur tavolin;table lamp;abazhur|lighting,home-decor||16-99|home,reading|housewarming,wedding|couple,family|1
throw|Batanije e butë|A soft throw|batanije;blanket -bebe -qen -dyshek -bebi|bedding-textiles||16-99|relax,home|housewarming,newyear,getwell,wedding|family,couple|2
bed-set|Set çarçafësh|Bed linen|set carcaf;carcaf dopio;komplet carcaf|bedding-textiles||28-99|home|wedding,housewarming|couple,!work,!friend|1
cushion|Jastëk dekorativ|Decorative cushion|jastek dekor;cushion -batanij|bedding-textiles,home-decor||16-99|home|housewarming|family,friend,couple|0
wall-clock|Orë muri|Wall clock|ore mur;wall clock -dore|home-decor,jewelry-watches,home-garden,gifts||25-99|home|housewarming,retirement|couple,family,work|1
plant-artificial|Bimë ose lule dekorative|Decorative plant|lule artific;bime artific;orkide;bonsai|flowers,home-decor,garden||20-99|home,garden|housewarming,womensday,getwell|work,family,friend|1
flowers|Buqetë me lule|Bouquet of flowers|buqet;trendafil;flower bouquet -parfum -krem -lego -serum -hydrobiotic -artific -display|flowers,gifts|f|14-99|home,garden|valentine,womensday,anniversary,birthday,getwell,thanks,graduation|partner,family,work,friend|3
music-box|Glob ose figurë dekorative|Decorative figure|glob bor;kuti muzik;figure dekor;statuj|home-decor,gifts||12-99|home,art|newyear|family,friend|0
tablecloth|Mbulesë tavoline|Tablecloth|mbules tavolin|home-decor,bedding-textiles,kitchen-dining,car-accessories|f|35-99|home,cooking|housewarming,newyear|family|0
raki-set|Set gotash rakie|Raki glasses|gota raki;gote raki;shot glass|kitchen-dining,gifts,alcohol|m|30-99|wine,home|retirement,newyear|family,friend|1
christmas-decor|Dekorime për Vitin e Ri|New Year decorations|dekor krishtlindje;kurore krishtlindje;peme krishtlindje;festat fundvit|home-decor,party||16-99|home|newyear|family,friend,work|1

# Garden, tools, cars
garden-tools|Vegla kopshti|Garden tools|vegla kopsht;gershere kopsht;gershere krasit;garden tool;set kopsht|garden,hand-tools,power-tools,tools-diy||30-99|garden|birthday,retirement|family,!work|1
flower-pots|Vazo lulesh|Flower pots|vazo lule;vazo kopsht;flower pot|garden,home-decor,flowers||30-99|garden,home|womensday|family|1
drill|Trapan me bateri|Cordless drill|trapan bateri;cordless drill;trapan -maja -maje -punto|power-tools,hand-tools,tools-diy|m|20-90|diy|birthday,housewarming,retirement|family,partner,!work|2
tool-set|Set veglash|Tool set|set vegla;set celes;valixh vegla;komplet vegla;tool set;tool kit|hand-tools,power-tools,tools-diy|m|18-90|diy,cars|birthday,housewarming|family,partner|2
screwdrivers|Set kaçavidash|Screwdriver set|set kacavid;screwdriver set;kacavid komplet|hand-tools,tools-diy,power-tools|m|16-90|diy|birthday|family,friend|0
multitool|Thikë shumëfunksionale|Multi-tool|multitool;multifunksional thik;thike xhepi;swiss army -bateri -karikues -16v|hand-tools,camping-outdoor,tools-diy|m|18-80|camping,fishing,diy|birthday|friend,family|1
flashlight|Elektrik dore|Torch|elektrik dor;flashlight;elektrik kok|camping-outdoor,electrical-plumbing,lighting,tools-diy,hand-tools|m|12-90|camping,fishing,diy|birthday|friend,family|1
dash-cam|Kamera për makinën|Dash cam|dash cam;dashcam;kamera makin|photo-video,car-accessories,electronics||20-80|cars,tech|birthday|family,partner|1
phone-holder-car|Mbajtëse telefoni për makinë|Car phone holder|mbajtese telefon makin;car holder;car mount;magnetic holder car|car-accessories,electronics-accessories||18-80|cars,tech|birthday,thanks|friend,work,family|1
car-vacuum|Fshesë me korrent për makinë|Car vacuum|fshes makin;car vacuum;fshese dore|car-accessories,small-appliances,cleaning,appliances||20-80|cars|birthday|family,partner|1
car-care|Produkte për pastrimin e makinës|Car care kit|shampo makin;car care;pastrues makin;dyll makin -vakum -vacuum|car-accessories,car-parts,auto-moto|m|18-80|cars|birthday|family,friend|0
car-fragrance|Aromë për makinë|Car fragrance|arom makin;car perfume;car freshener;parfum makin|car-accessories,auto-moto,home-decor||18-80|cars|thanks|friend,work|0
jump-starter|Ndezës baterie ose kompresor makine|Jump starter or tyre pump|jump starter;kompresor makin;pompe gom;air compressor -frigorifer|car-accessories,cycling,power-tools,electronics-accessories,auto-moto|m|20-90|cars|birthday|family,partner|1
helmet-moto|Kaskë motori|Motorcycle helmet|kask motor;motorcycle helmet|motorcycles,auto-moto||18-70|motorcycles|birthday|partner,family,!work|1

# Technology
headphones|Kufje|Headphones|kufje wireless;kufje bluetooth;headphones;wireless headphones -femij -kids -adapter|tv-audio,gaming||13-70|music,tech,gaming,travel,fitness|birthday,graduation,newyear|friend,family,partner|3
earbuds|Kufje pa tela për vesh|Earbuds|earbuds;airpods;buds;earpods -case -kover -kellef|tv-audio||13-60|music,tech,running,fitness,travel|birthday,graduation,newyear|friend,family,partner|2
speaker|Altoparlant portativ|Portable speaker|altoparlant portativ;portable speaker;bluetooth speaker;partybox|tv-audio||12-70|music,tech,camping,beach|birthday,newyear,housewarming|friend,family,partner|2
karaoke|Karaoke|Karaoke|karaoke|tv-audio,toys,musical-instruments,party||5-40|music,party|birthday,newyear|kid,friend,family|1
smartwatch|Orë inteligjente|Smartwatch|smartwatch;smart watch;ore intelig;garmin;fitness band -rrip -strap -kids -telefon -charger -kabell|wearables||15-75|tech,fitness,running,health,watches|birthday,graduation,newyear|partner,family|3
powerbank|Bateri portative (power bank)|Power bank|power bank;powerbank;bateri portativ|electronics-accessories,phones-tablets||14-75|tech,travel,camping|birthday,thanks|friend,work,family|2
wireless-charger|Karikues pa tela|Wireless charger|karikues wireless;wireless charg;magsafe charger;karikues pa tel|electronics-accessories,phones-tablets||15-75|tech|birthday,thanks|work,friend,family|1
tablet|Tablet|Tablet|ipad;galaxy tab;tablet -case -kover -mbajtes -dishwasher -vitamin -femij -boya -wired -folio -keyboard -pencil -protector -mbrojtes -chlorella -tableta -organic -supplement -vitamin -tablets -relax -holder -writing|phones-tablets,computers||8-90|tech,movies,reading,school,art|birthday,graduation,school|family,partner,kid|1
ereader|Lexues librash elektronikë|E-reader|kindle;ereader;pocketbook|phones-tablets,computers,electronics,books||14-90|reading,tech,travel|birthday|partner,family,friend|1
instant-camera|Aparat me foto të çastit|Instant camera|instax;polaroid;instant camera -film -case -colorfilm -album -glossy|photo-video||10-45|photo,travel,party|birthday,graduation,valentine|friend,partner,family|2
action-camera|Kamera aksioni|Action camera|gopro;action cam;osmo -puluz -case -cover -selfie -stick -strap -mobile -mount|photo-video||15-55|photo,travel,camping,cycling|birthday|partner,family,friend|1
drone|Dron|Drone|dron;drone -bateri -battery -filament|photo-video,toys,gaming,electronics|m|12-60|photo,tech|birthday,newyear|family,partner|1
tripod|Tripod ose gimbal|Tripod or gimbal|tripod;gimbal;selfie stick;stabilizer|photo-video,electronics-accessories||14-60|photo,tech|birthday|friend,family|0
ring-light|Dritë rrethore për video|Ring light|ring light;fill light;drite rrethor|photo-video,lighting,electronics-accessories||13-40|photo,makeup|birthday|friend,family|0
keyboard|Tastierë|Keyboard|tastier;keyboard -mousepad -mouse -tapet|computers,gaming,office-supplies||12-60|gaming,tech|birthday|friend,family|1
mouse|Mouse|Mouse|gaming mouse;wireless mouse;maus -keyboard -pad -mousepad -combo|computers,gaming||10-60|gaming,tech|birthday|friend,family|1
laptop-bag|Çantë laptopi|Laptop bag|cant laptop;laptop bag;laptop backpack;laptop sleeve|bags-accessories,computers,electronics-accessories||18-65|tech,travel|graduation,birthday|work,partner,family|1
smart-home|Llambë ose pajisje inteligjente|Smart home gadget|smart bulb;llamb smart;smart plug;led smart;smart light|smart-home,lighting,electronics||18-70|tech,home|housewarming|friend,family,couple|1
projector|Projektor|Projector|projektor;projector -screen|tv-audio,electronics,computers,photo-video||16-70|movies,tech,gaming|birthday,newyear|partner,family,couple|1
tv-box|TV Box ose Chromecast|TV streaming stick|tvbox;fire stick;chromecast;mi tv stick|tv-audio,electronics,smart-home||16-90|movies,tech|birthday,housewarming|family,couple|0
tracker|Gjurmues për çelësat|Key tracker|airtag;smart tag;tracker -loop -ring -keyring -case|electronics-accessories,wearables,phones-tablets,smart-home||16-85|tech,travel|birthday,thanks|friend,work,family|1
desk-lamp|Llambë tavoline pune|Desk lamp|desk lamp;llamb pun;llamb led tavolin|lighting,office-supplies,electronics||8-80|reading,school|school,graduation|kid,work,family|0

# Gaming
console|Konzolë lojërash|Games console|playstation 5 console;ps5 slim;nintendo switch console;xbox series console;konzol -controller -case -kabllo -karikues|gaming||7-45|gaming|birthday,newyear|kid,partner,family,!work|1
controller|Kontroller lojërash|Game controller|dualsense;controller wireless;xbox controller;controller -cable -kabell -grip -case -charging -neostrat -pigment|gaming||8-45|gaming|birthday,newyear|friend,partner,family,kid|2
switch-game|Lojë për Nintendo Switch|Nintendo Switch game|nintendo switch game;mario switch;switch games;nintendo switch -case -controller -bag -card -grip -cable -charging -console -headset|gaming||6-40|gaming|birthday,newyear|kid,friend,partner|1
ps-game|Lojë për PlayStation|PlayStation game|ps5 edition;ps5 game;sony ps5;ps4 game -controller -case -headset -console -portal -headset -cable -stand|gaming||10-45|gaming|birthday,newyear|friend,partner,family|2
gaming-headset|Kufje gaming|Gaming headset|gaming headset;headset gaming;kufje gaming -speaker -stand|gaming,tv-audio,computers||9-45|gaming,music|birthday,newyear|friend,partner,family,kid|2
gaming-chair|Karrige gaming|Gaming chair|karrig gaming;gaming chair|gaming,furniture,office-supplies||10-45|gaming|birthday|partner,family,!work|1
mouse-pad|Tapet mausi gaming|Gaming mouse pad|mouse pad;tapet gaming;mousepad;tapet maus|gaming,computers||10-45|gaming|birthday|friend|0
game-merch|Figurë ose suvenir nga lojërat|Gaming collectible|paladone;funko;merchandise -carcaf -lunch -lego -agenda|gaming,toys,team-sports,gifts,hobbies||9-40|gaming,movies,anime|birthday,newyear|friend,partner,kid|1

# Sport and outdoors
dumbbells|Gira ose pesha|Dumbbells|gira;peshore gire;dumbbell;set pesha|fitness||16-60|fitness|birthday|partner,friend,!work|1
yoga-mat|Shtrojë joge|Yoga mat|tapet joga;shtroj yoga;yoga mat;joga -litar -llastik|fitness|f|15-75|yoga,fitness,relax|birthday|friend,partner,family|1
sport-bag|Çantë palestre|Gym bag|cant palest;cant sport;gym bag -shkoll -laptop -termik|bags-accessories,fitness,sportswear||13-55|fitness,football|birthday|friend,family,partner|1
sport-bottle|Shishe uji|Water bottle|shishe uj;water bottle;sport bottle|fitness,kitchen-dining,camping-outdoor,drinks,small-appliances||6-60|fitness,running,cycling,school,camping|birthday,school|friend,work,kid|1
protein|Proteina|Protein powder|whey protein;proteina;whey|supplements||18-50|fitness|birthday|partner,friend,!work|1
jump-rope|Litar kërcimi|Skipping rope|litar kercim;jump rope|fitness||8-50|fitness|birthday|friend|0
treadmill|Pistë vrapimi ose biçikletë shtëpie|Treadmill or exercise bike|piste vrap;biciklete stervit;biciklete boshte;treadmill|fitness||25-80|fitness,running,health|birthday,newyear|family,partner,!work|0
running-shoes|Atlete sportive|Trainers|atlet vrap;running shoes;atlete;sneakers -femij|shoes,sportswear||12-75|running,fitness,fashion|birthday|partner,family,!work|1
tracksuit|Tuta sportive|Tracksuit|tuta sport;tuta;tracksuit -femij -pun -prenatal|sportswear,mens-clothing,womens-clothing||12-65|fitness,football,fashion|birthday|partner,family,!work|1
football|Top futbolli|Football|top futboll;futboll;football ball -figure -tavolin -volejboll -jelek -kronomet -basket -geta -rrjet|team-sports,sportswear,toys|m|5-40|football|birthday|kid,friend|1
football-shirt|Fanellë futbolli|Football shirt|fanell;football shirt;jersey|team-sports,sportswear,mens-clothing,kids-clothing|m|5-60|football|birthday,newyear|kid,friend,partner,family|2
basketball|Top ose kosh basketbolli|Basketball|top basket;basketboll;kosh basket;basketball -futboll -geta -rrjet -figure -funko|team-sports,toys,sportswear||6-40|basketball|birthday|kid,friend|1
tennis|Raketë tenisi ose ping-pong|Tennis or table tennis|raket tenis;ping pong;racket;tenis tavolin|fitness,team-sports,sportswear,sports-outdoor,toys||8-65|tennis|birthday|friend,family,kid|1
swim|Pajisje noti|Swimming gear|syze noti;not maske;swimming goggles;kostum banj|sportswear,sports-outdoor,fitness,eyewear||5-65|swimming,beach|birthday|family,friend|1
bike|Biçikletë|Bicycle|biciklet;bicycle -femij -bosht -pjes -zinxhir -pompe -drit -goma -shale -stativ -tire -kask -kokore -femijesh|cycling,sports-outdoor||12-75|cycling|birthday|partner,family,!work|1
bike-helmet|Kaskë biçiklete|Bike helmet|kask biciklet;bike helmet;helmet|cycling,sports-outdoor||5-75|cycling|birthday|family,friend,kid|1
bike-accessories|Aksesorë biçiklete|Bike accessories|drit biciklet;pompe biciklet;bike light;cant biciklet;mbajtese biciklet|cycling,sports-outdoor,electronics-accessories||12-75|cycling|birthday|friend,family|1
scooter-electric|Monopatinë elektrike|Electric scooter|electric scooter;monopatin elektrik;scooter xiaomi -tire -cable -helmet -lock|cycling,sports-outdoor,electronics||14-55|cycling,tech|birthday,newyear|partner,family,!work|1
tent|Çadër kampingu|Tent|cader kamp;tende kamp;tent -kunja -tualet -nderrim|camping-outdoor||16-65|camping|birthday|friend,partner,couple|1
sleeping-bag|Thes gjumi|Sleeping bag|thes gjum;sleeping bag|camping-outdoor,bedding-textiles||12-65|camping|birthday|friend,family|0
bbq|Zgarë ose barbecue|Barbecue|barbecue;zgar qymyr;zgare;bbq -kapes -furc -qilim -tigan -tenxher|camping-outdoor,garden,kitchen-dining|m|25-85|camping,cooking,garden|housewarming,birthday,retirement|family,friend,couple|2
picnic|Shportë ose set pikniku|Picnic set|piknik;picnic -qymyr -fryres -barbecue|camping-outdoor,kitchen-dining||18-75|camping,travel|anniversary|couple,friend,partner|1
camping-chair|Karrige kampingu|Camping chair|karrig kamp;karrig palos;camping chair|camping-outdoor,garden,furniture||18-90|camping,fishing,beach|birthday|friend,family|1
fishing|Pajisje peshkimi|Fishing gear|kallam peshk;peshkim;fishing -syze|camping-outdoor,sports-outdoor,fitness,hobbies|m|12-90|fishing|birthday,retirement|family,friend|1
binoculars|Dylbi|Binoculars|dylbi;binocular|camping-outdoor,photo-video,sports-outdoor||10-85|camping,travel,science|birthday,retirement|family,friend|1
suitcase|Valixhe|Suitcase|valixh udhet;valixh kabin;luggage;suitcase;trolley -vegla -backpack -sling|bags-accessories,fashion||18-80|travel|graduation,birthday,wedding|partner,family,couple|1
travel-pillow|Jastëk udhëtimi|Travel pillow|jastek udhet;travel pillow;jastek qaf|bedding-textiles,bags-accessories,medical-devices,health||16-85|travel,relax|thanks|friend,work,family|0
beach-towel|Peshqir plazhi|Beach towel|peshqir plazh;beach towel|bedding-textiles,bags-accessories,sports-outdoor||8-75|beach,swimming,travel|birthday|friend,family|1

# Reading, writing, hobbies
novel|Roman|Novel|roman;novel;romane -romantik -klasa -mesues -tekst -detyra|books||16-99|reading|birthday,thanks,retirement|friend,family,partner,work|2
history-book|Libër historie ose biografi|History or biography|histori shqip;biograf;kujtim;histori bot -klasa -mesues -tekst -detyra -kosove|books||20-99|reading,history|birthday,retirement|family,work,friend|1
psychology-book|Libër psikologjie dhe zhvillimi personal|Psychology and self-help book|psikologji;zhvillim person;motiv;lumturi -klasa -mesues -tekst -kosove|books||18-80|reading|graduation,birthday,thanks|friend,work,partner|1
poetry|Libër me poezi|Poetry book|poezi;poetry|books||16-99|reading|valentine,birthday|partner,friend,family|1
cookbook|Libër gatimi|Cookbook|liber gatim;kuzhina shqip;receta;cookbook|books||18-99|cooking,reading|birthday,housewarming|family,friend|1
kids-book|Libër për fëmijë|Children's book|perralla;liber femij;tregim femij;libra femij;aventura femij|books,toys||2-12|reading|birthday,school,newyear|kid|2
encyclopedia|Enciklopedi për fëmijë|Children's encyclopedia|enciklopedi;atlas;dinozaur liber -vdekur|books||6-14|reading,science|birthday,school|kid|1
pen|Stilolaps elegant|Elegant pen|stilolaps parker;parker;stilograf;stilolaps metal;stilolaps|stationery-school,office-supplies,gifts||18-99|writing|graduation,thanks,retirement|work,family|1
notebook|Bllok shënimesh ose agjendë|Notebook or planner|bllok shenim;agjend;planner;notebook -laptop -matemat -hp -lenovo -asus -acer -ngjitj -ngjites|stationery-school,office-supplies,gifts,books||12-80|writing,school|graduation,thanks,newyear,school|work,friend|2
paint-set|Set pikture|Painting set|set piktur;ngjyra piktur;akrilik set;ngjyra vaj;watercolor;paint set|arts-crafts,stationery-school,toys||5-80|art|birthday,school|kid,friend,family|2
colored-pencils|Lapsa me ngjyra|Coloured pencils|lapsa ngjyr;lapsa;markera;pastel -teknik|stationery-school,arts-crafts,toys||3-16|art,school|school,birthday|kid|1
craft-kit|Set krijimtarie|Craft kit|krijimtari;kreativ;craft;rruaz|arts-crafts,toys,hobbies||5-60|art,crafts|birthday|kid,friend|1
guitar|Kitarë|Guitar|kitar;guitar -hero -kabell|musical-instruments,toys,hobbies||7-60|instruments,music|birthday,newyear|family,partner,friend,!work|1
instrument|Instrument muzikor|Musical instrument|violin;piano;tastiere muzik;melodika;dajre;instrument muzik|musical-instruments,toys,hobbies||4-60|instruments,music|birthday|kid,family|1
microphone|Mikrofon|Microphone|mikrofon wireless;mikrofon;microphone -boks|musical-instruments,tv-audio,photo-video||12-55|music,instruments,photo|birthday|friend,family|0
vinyl|Gramafon|Record player|gramafon;turntable;vinyl player|tv-audio,musical-instruments||18-80|music,home|birthday,retirement|partner,family,friend|1
board-game|Lojë tavoline|Board game|loj tavolin;board game;monopol;catan;uno;scrabble;loje shoqer -loder|toys,hobbies,gaming||7-80|boardgames,party|birthday,newyear,housewarming|friend,family,kid,couple|2
chess|Shah|Chess set|shah druri;shah;chess|toys,hobbies,sports-outdoor,gifts||7-99|boardgames|birthday,retirement|family,friend|1
puzzle|Puzzle për të rritur|Jigsaw puzzle|puzzle 1000;puzzle 500;puzzle 1500;puzzle 2000|toys,hobbies||12-90|boardgames,relax|birthday,newyear,getwell|family,friend,couple|1
party-decor|Dekorime për festë|Party decorations|dekor ditelindje;balona;tullumbac;birthday party|party,gifts,toys||1-60|party|birthday|kid,friend|0

# Pets
pet-bed|Shtrat për qen ose mace|Pet bed|shtrat qen;shtrat mac;shtepiake;pet bed|pet-supplies,pets||10-90|pets|birthday|friend,family,partner|1
pet-toy|Lodër për kafshë|Pet toy|loder qen;loder mac;loder kafsh;gervish|pet-supplies,pets||8-90|pets|birthday|friend,family,partner|1
pet-care|Produkte kujdesi për kafshë|Pet care|kreher kafsh;furc kafsh;kafsh aksesor;qafore;shampo qen|pet-supplies,pets||10-90|pets|birthday|friend,family|0

# Health for older people
blood-pressure|Aparat tensioni|Blood pressure monitor|aparat tension;mates tension;tensiometer;blood pressure|medical-devices,health,electronics||50-99|health|retirement|family,!work,!partner|1
vitamins|Vitamina|Vitamins|multivitamin;vitamin c;omega 3 -femij|supplements||40-99|health|getwell|family,!work|0
reading-glasses|Syze leximi|Reading glasses|syze lexim;reading glasses|eyewear||50-99|reading|retirement|family,!work|0
collagen|Kolagjen|Collagen|kolagjen;collagen -krem -serum -mask|supplements,health|f|35-80|health,beauty||family,!work|0

# Children
lego-kids|LEGO për fëmijë|LEGO for children|lego -technic -icons -duplo -case -backpack -keychain -bottle -lunch -agenda -pen -watch -clock -lamp -costume -polybag -sweatpants -shirt -tshirt -hoodie -bluz -tuta -socks -corap -pantallon -shorts -jacket|toys||5-13|lego|birthday,newyear|kid|3
lego-technic|LEGO Technic ose Icons|LEGO Technic or Icons|lego technic;lego icons;lego speed|toys||10-60|lego,cars|birthday,newyear|kid,friend,partner|1
lego-flowers|LEGO me lule|LEGO flowers|lego botanic;lego flower;lego bouquet;lego lule|toys|f|10-60|lego,home,garden|valentine,birthday,womensday|partner,friend,family|1
lego-duplo|LEGO Duplo|LEGO Duplo|duplo|toys||2-5|lego|birthday,newyear|kid|2
lego-friends|LEGO Friends ose Disney|LEGO Friends or Disney|lego friends;lego disney|toys|f|5-12|lego,dolls|birthday,newyear|kid|2
blocks|Kuba ndërtimi|Building blocks|kuba druri;kuba;blloqe ndertim;building blocks;constructor|toys||1-7|lego|birthday|kid|1
doll|Kukull|Doll|kukull;barbie;doll|toys|f|2-10|dolls|birthday,newyear|kid|2
doll-house|Shtëpi kukullash|Doll's house|shtepi kukull;barbie house;dollhouse;doll house|toys|f|3-10|dolls|birthday,newyear|kid|1
toy-kitchen|Kuzhinë lodër|Toy kitchen|kuzhin loder;loder kuzhin;toy kitchen;lodra kuzhin -kukull|toys||2-8|dolls,cooking|birthday,newyear|kid|1
toy-cars|Makina lodër|Toy cars|makin loder;hot wheels;bburago;makina lodr;modell makin|toys|m|2-11|cars|birthday,newyear|kid|2
rc-car|Makinë me telekomandë|Remote-control car|makin telekomand;telekomand;remote control car|toys|m|5-14|cars,tech|birthday,newyear|kid|2
ride-on|Makinë ose motor me bateri|Battery ride-on car|makin femij bateri;motor femij bateri;makin elektrik femij;ride on|toys,kids-baby,garden||1-7|cars|birthday,newyear|kid|1
trains|Tren lodër|Toy train|tren;train set;hekurudh -stervit -trend|toys||2-9|cars|birthday,newyear|kid|1
plush|Lodër pelushi|Soft toy|pelush;plush;arush|toys,gifts,baby-care||0-9|dolls,animals|birthday,newyear,babybirth|kid,baby|1
plush-partner|Arush pelushi|Teddy bear|arush;teddy|toys,gifts,flowers|f|14-35||valentine,birthday|partner|1
puzzle-kids|Puzzle për fëmijë|Puzzle for children|puzzle -1000 -1500 -2000 -500|toys||3-11|boardgames,science|birthday|kid|1
educational-toy|Lodër edukative|Educational toy|edukativ;montessori;educational -mikrofon|toys||2-9|science,school|birthday|kid|2
wooden-toy|Lodër druri|Wooden toy|loder druri;lodra druri;goki;druri -kitar|toys||1-6|science|birthday|kid|1
science-kit|Set eksperimentesh|Science kit|eksperiment;clementoni;science kit;laborator -crazy -baby -mundeso -puzzle -telekomand -laptopi -clemmy -frozen -soft -cuddles -lego -peshkim|toys||7-14|science|birthday,school|kid|2
microscope|Mikroskop ose teleskop|Microscope or telescope|teleskop;mikroskop;telescope -shkop -antene -antena -lego -krah -boom -reflektor|toys,camping-outdoor,photo-video,electronics,sports-outdoor||8-60|science|birthday,newyear|kid,family|1
play-dough|Plastelinë ose rërë kinetike|Play dough or kinetic sand|plastelin;play doh;rer kinetik;slime|toys,arts-crafts,stationery-school||3-9|art,crafts|birthday|kid|1
superhero|Figura superheronjsh|Superhero figures|marvel;spider man;spiderman;batman;avengers;figure aksion -lego -kufje -ps5 -ps4 -xbox -monopoly|toys,gaming|m|3-12|movies|birthday,newyear|kid|2
princess|Kostum ose lodër princeshë|Princess costume or toy|princes;frozen;elsa;princess -lego|toys,kids-clothing,party,gifts|f|3-9|dolls,movies|birthday,newyear|kid|1
costume|Kostum maskarade|Fancy dress costume|kostum femij;kostum karnaval;kostum maskarad;costume -lego|toys,party,kids-clothing||3-11|party,movies|birthday|kid|0
kids-makeup|Set bukurie për vajza|Beauty set for girls|set bukuri vajz;kozmetik femij;makeup kids;nail kids;beauty set girl|toys,makeup|f|5-12|makeup,beauty|birthday|kid|1
kids-bike|Biçikletë për fëmijë|Children's bicycle|biciklet femij;tricikel;kids bike;balance bike -kokore -monopatin -kask|cycling,toys,kids-baby,sports-outdoor||2-11|cycling|birthday,newyear|kid|2
kids-scooter|Trotinet për fëmijë|Scooter for children|trotinet;scooter femij;kids scooter;monopatin femij|toys,cycling,kids-baby,sports-outdoor||3-12|cycling|birthday|kid|2
kids-headphones|Kufje për fëmijë|Headphones for children|kufje femij;headphones kids;kids headphone;children headphone|tv-audio,toys||3-12|music,tech|birthday|kid|1
kids-watch|Orë për fëmijë|Watch for children|smartwatch kids;kids watch;ore femij -lodra|wearables,jewelry-watches,toys||5-12|tech,watches|birthday,school|kid|1
kids-camera|Aparat fotografik për fëmijë|Children's camera|kamer femij;kids camera;aparat fotograf femij -siguri|photo-video,toys||4-11|photo|birthday|kid|1
water-gun|Lodra për jashtë|Outdoor toys|pistolet uj;lodra kopsht;lodra plazh;topa plastik;nerf|toys||3-12|beach,football|birthday|kid|1
pool|Pishinë për fëmijë|Paddling pool|pishin;swimming pool -futboll|toys,garden,sports-outdoor,kids-baby||2-12|swimming,beach|birthday|kid|0
school-bag|Çantë shkolle|School bag|cant shkoll;school bag;cant femij|bags-accessories,stationery-school,kids-clothing||5-15|school|school|kid|1
pencil-case|Kuti lapsash|Pencil case|kuti lapsa;pencil case;mbajtes lapsa;kulet lapsa|stationery-school,bags-accessories,office-supplies||5-15|school,art|school,birthday|kid|0
table-football|Futboll tavoline|Table football|futboll tavolin;kalcet;table football|toys,team-sports,sports-outdoor,gaming||6-40|football,boardgames|birthday,newyear|kid,friend,family|1
magic-kit|Lodra me kafshë dhe dinozaurë|Animals and dinosaurs|dinozaur;kafshe loder;schleich;dinosaur|toys||3-10|animals,science|birthday|kid|2
kids-clothes|Veshje për fëmijë|Children's clothes|fustan vajz;komplet femij;bluz femij;tuta femij|kids-clothing,kids-baby||2-13|fashion|birthday,eid,newyear|kid|1

# Babies and new parents
baby-toy|Lodër për bebe|Baby toy|loder beb;lodra beb;tapet loj;rrak;baby toy;raketake -kukull -hot|toys,baby-care||0-2||babybirth,birthday|baby|3
baby-clothes|Set veshjesh për bebe|Baby clothes set|set veshj beb;komplet beb;bodi beb;badi beb;tuta beb;veshje beb -kukull -loj|kids-clothing,baby-care,kids-baby||0-2|fashion|babybirth,birthday|baby|3
baby-blanket|Batanije për bebe|Baby blanket|batanije beb;baby blanket;batanije per beb|bedding-textiles,baby-care,kids-clothing,kids-baby||0-2||babybirth|baby|2
baby-care-set|Set kujdesi për bebe|Baby care set|set kujdes beb;mustela set;care set baby;higjien beb;mustela|baby-care,skincare,personal-hygiene,gifts||0-2||babybirth|baby|2
baby-bottles|Set biberonësh|Baby bottle set|set biberon;biberon;baby bottle -koke -kontroll|baby-care||0-1||babybirth|baby|1
baby-monitor|Monitor ose dritë nate për bebe|Baby monitor or night light|baby monitor;drit nate;night light;monitor beb|baby-care,lighting,toys,electronics,photo-video||0-3|tech|babybirth|baby|1
baby-bath|Vaskë ose peshqir për bebe|Baby bath|vask beb;peshqir beb;baby bath -brush -sponge|baby-care,bedding-textiles,kids-baby||0-2||babybirth|baby|1
baby-carrier|Marsup ose çantë për nënën|Baby carrier or changing bag|marsup beb;baby carrier;cant nen;cant beb -kukull|strollers-car-seats,baby-care,bags-accessories,kids-baby||0-2||babybirth|baby|1
baby-walker|Ecëse për bebe|Baby walker|eces;walker;shtytes|toys,baby-care,strollers-car-seats,kids-baby||0-2||birthday|baby|1

# Always possible
gift-card|Kartë dhurate|Gift card|gift card;kart dhurat;voucher;gift voucher|gifts,gaming,fashion,beauty||14-99||birthday,graduation,thanks,newyear|work,friend,family|1
hamper|Pako dhuratë|Gift box|gift box;paket dhurat;kuti dhurat;hither gift -dhuratash -karton -masa -mascara -lipstick|gifts,beauty,food||16-99|relax,sweets|birthday,thanks,newyear,womensday|work,friend,family|2
funny-gift|Dhuratë e personalizuar|Personalised gift|personaliz;dhurat ideas;dhurat orig|gifts,home-decor,jewelry-watches||12-99||birthday,anniversary,valentine,graduation|friend,partner,family|1
`;
