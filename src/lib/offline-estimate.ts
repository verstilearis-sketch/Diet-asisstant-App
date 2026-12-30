// ── Offline estimation fallbacks ────────────────────────────────
// When Groq AND Gemini are both unreachable (or rate-limited past the
// retry budget), these deterministic estimators keep meal and exercise
// logging working. They are approximate by design — the UI labels them
// as offline estimates.

export interface OfflineMeal {
  name: string;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
}

export interface OfflineExercise {
  name: string;
  caloriesBurned: number;
  durationMin?: number;
}

interface UnitFood {
  keys: string[];
  label: string;
  /** per 100g when true — otherwise per natural unit (piece/katori/glass…) */
  per100g?: boolean;
  cal: number;
  protein: number;
  carbs: number;
  fat: number;
}

// Realistic home-portion values for common (mostly Indian) foods.
const UNIT_FOODS: UnitFood[] = [
  { keys: ['aloo paratha', 'aloo parantha'], label: 'Aloo paratha', cal: 280, protein: 7, carbs: 40, fat: 10 },
  { keys: ['paratha', 'parathas', 'parantha'], label: 'Paratha', cal: 210, protein: 5, carbs: 30, fat: 8 },
  { keys: ['roti', 'rotis', 'phulka', 'chapati', 'chappati'], label: 'Roti', cal: 110, protein: 4, carbs: 22, fat: 1.5 },
  { keys: ['puri', 'puris', 'poori', 'pooris'], label: 'Puri', cal: 85, protein: 1.5, carbs: 10, fat: 4.5 },
  { keys: ['bhatura', 'bhature'], label: 'Bhatura', cal: 190, protein: 5, carbs: 32, fat: 5 },
  { keys: ['naan'], label: 'Naan', cal: 260, protein: 7, carbs: 45, fat: 5 },
  { keys: ['bread', 'toast'], label: 'Bread slice', cal: 80, protein: 3, carbs: 15, fat: 1 },
  { keys: ['pav'], label: 'Pav', cal: 150, protein: 4, carbs: 28, fat: 2 },
  { keys: ['biryani', 'biriyani'], label: 'Biryani', cal: 550, protein: 20, carbs: 62, fat: 20 },
  { keys: ['pulao', 'pulav'], label: 'Pulao', cal: 400, protein: 10, carbs: 60, fat: 10 },
  { keys: ['rice', 'chawal'], label: 'Cooked rice (1 cup)', cal: 205, protein: 4, carbs: 45, fat: 0.5 },
  { keys: ['fried rice', 'schezwan rice', 'veg fried rice', 'egg fried rice', 'chicken fried rice'], label: 'Fried rice (1 cup)', cal: 350, protein: 8, carbs: 55, fat: 12 },
  { keys: ['khichdi'], label: 'Khichdi', cal: 220, protein: 9, carbs: 36, fat: 5 },
  { keys: ['poha'], label: 'Poha', cal: 180, protein: 4, carbs: 32, fat: 4 },
  { keys: ['upma'], label: 'Upma', cal: 200, protein: 5, carbs: 34, fat: 5 },
  { keys: ['oats', 'oatmeal', 'dalia'], label: 'Oats bowl', cal: 170, protein: 6, carbs: 28, fat: 3 },
  { keys: ['dal makhani'], label: 'Dal makhani', cal: 280, protein: 12, carbs: 24, fat: 14 },
  { keys: ['dal', 'daal'], label: 'Dal (1 katori)', cal: 160, protein: 10, carbs: 24, fat: 3 },
  { keys: ['rajma'], label: 'Rajma', cal: 210, protein: 11, carbs: 32, fat: 4 },
  { keys: ['chole', 'chana', 'chickpea'], label: 'Chole', cal: 220, protein: 11, carbs: 32, fat: 5 },
  { keys: ['paneer butter masala'], label: 'Paneer butter masala', cal: 320, protein: 14, carbs: 14, fat: 24 },
  { keys: ['palak paneer', 'saag paneer'], label: 'Palak paneer', cal: 260, protein: 14, carbs: 12, fat: 18 },
  { keys: ['paneer'], label: 'Paneer (100g)', per100g: true, cal: 265, protein: 18, carbs: 4, fat: 21 },
  { keys: ['chicken curry'], label: 'Chicken curry', cal: 280, protein: 28, carbs: 8, fat: 14 },
  { keys: ['butter chicken'], label: 'Butter chicken', cal: 380, protein: 30, carbs: 12, fat: 22 },
  { keys: ['chicken', 'murgh'], label: 'Chicken (100g)', per100g: true, cal: 180, protein: 26, carbs: 0, fat: 8 },
  { keys: ['fish curry', 'fish'], label: 'Fish (100g)', per100g: true, cal: 150, protein: 24, carbs: 0, fat: 5 },
  { keys: ['mutton', 'lamb', 'rogan josh', 'rista'], label: 'Mutton (100g)', per100g: true, cal: 220, protein: 24, carbs: 0, fat: 13 },
  { keys: ['boiled eggs', 'boiled egg'], label: 'Boiled egg', cal: 78, protein: 6, carbs: 0.6, fat: 5 },
  { keys: ['egg curry'], label: 'Egg curry', cal: 240, protein: 14, carbs: 8, fat: 16 },
  { keys: ['omelette', 'omelet'], label: 'Omelette', cal: 150, protein: 10, carbs: 2, fat: 11 },
  { keys: ['egg', 'eggs', 'anda'], label: 'Boiled egg', cal: 78, protein: 6, carbs: 0.6, fat: 5 },
  { keys: ['mixed veg', 'sabzi', 'subzi', 'sabji'], label: 'Mixed veg sabzi', cal: 180, protein: 5, carbs: 20, fat: 9 },
  { keys: ['aloo sabzi', 'aloo ki sabzi', 'dum aloo'], label: 'Aloo sabzi', cal: 200, protein: 4, carbs: 30, fat: 8 },
  { keys: ['haak', 'saag'], label: 'Haak / saag', cal: 120, protein: 5, carbs: 12, fat: 7 },
  { keys: ['milk', 'doodh'], label: 'Milk (1 glass)', cal: 150, protein: 8, carbs: 12, fat: 8 },
  { keys: ['dahi', 'curd', 'yogurt', 'yoghurt'], label: 'Curd (1 katori)', cal: 100, protein: 5, carbs: 7, fat: 4 },
  { keys: ['lassi'], label: 'Lassi (1 glass)', cal: 180, protein: 7, carbs: 24, fat: 4 },
  { keys: ['chaas', 'buttermilk'], label: 'Chaas (1 glass)', cal: 60, protein: 3, carbs: 6, fat: 1.5 },
  { keys: ['kahwa', 'kehwa', 'qahwa'], label: 'Kahwa', cal: 15, protein: 0, carbs: 4, fat: 0 },
  { keys: ['noon chai', 'sheer chai'], label: 'Noon chai', cal: 60, protein: 2, carbs: 8, fat: 3 },
  { keys: ['chai', 'tea'], label: 'Chai (1 cup)', cal: 40, protein: 1, carbs: 8, fat: 1 },
  { keys: ['coffee'], label: 'Coffee (1 cup)', cal: 50, protein: 2, carbs: 8, fat: 2 },
  { keys: ['banana'], label: 'Banana', cal: 105, protein: 1.3, carbs: 27, fat: 0.4 },
  { keys: ['apple'], label: 'Apple', cal: 95, protein: 0.5, carbs: 25, fat: 0.3 },
  { keys: ['samosa'], label: 'Samosa', cal: 260, protein: 5, carbs: 30, fat: 14 },
  { keys: ['idli', 'idly'], label: 'Idli (2 pc)', cal: 120, protein: 4, carbs: 24, fat: 1 },
  { keys: ['sambar', 'sambhar'], label: 'Sambar (1 katori)', cal: 120, protein: 5, carbs: 18, fat: 3 },
  { keys: ['masala dosa'], label: 'Masala dosa', cal: 280, protein: 6, carbs: 42, fat: 9 },
  { keys: ['dosa', 'dosai'], label: 'Plain dosa', cal: 170, protein: 4, carbs: 30, fat: 3.5 },
  { keys: ['rava dosa'], label: 'Rava dosa', cal: 240, protein: 5, carbs: 38, fat: 7 },
  { keys: ['uttapam', 'uthappam'], label: 'Uttapam', cal: 220, protein: 6, carbs: 36, fat: 6 },
  { keys: ['vada', 'medu vada'], label: 'Medu vada (2 pc)', cal: 180, protein: 5, carbs: 20, fat: 9 },
  { keys: ['pesarattu', 'pesaratu'], label: 'Pesarattu', cal: 200, protein: 9, carbs: 28, fat: 6 },
  { keys: ['pongal', 'ven pongal'], label: 'Pongal', cal: 260, protein: 8, carbs: 42, fat: 7 },
  { keys: ['rasam'], label: 'Rasam (1 katori)', cal: 60, protein: 2, carbs: 10, fat: 1 },
  { keys: ['curd rice', 'dahi rice', 'thayir sadam'], label: 'Curd rice', cal: 250, protein: 7, carbs: 40, fat: 6 },
  { keys: ['lemon rice'], label: 'Lemon rice', cal: 280, protein: 5, carbs: 48, fat: 7 },
  { keys: ['tamarind rice', 'pulihora', 'puliyodharai'], label: 'Tamarind rice', cal: 300, protein: 6, carbs: 50, fat: 8 },
  { keys: ['bisi bele bath'], label: 'Bisi bele bath', cal: 320, protein: 9, carbs: 50, fat: 9 },
  { keys: ['appam', 'hoppers'], label: 'Appam', cal: 120, protein: 2, carbs: 24, fat: 1.5 },
  { keys: ['puttu'], label: 'Puttu', cal: 200, protein: 4, carbs: 40, fat: 3 },
  { keys: ['pav bhaji'], label: 'Pav bhaji', cal: 400, protein: 8, carbs: 55, fat: 16 },
  { keys: ['misal pav', 'misal'], label: 'Misal pav', cal: 350, protein: 12, carbs: 45, fat: 12 },
  { keys: ['thepla'], label: 'Thepla', cal: 160, protein: 4, carbs: 24, fat: 5 },
  { keys: ['dhokla'], label: 'Dhokla', cal: 140, protein: 5, carbs: 22, fat: 3 },
  { keys: ['dal dhokli'], label: 'Dal dhokli', cal: 280, protein: 10, carbs: 44, fat: 6 },
  { keys: ['pakora', 'pakoda', 'bhaji'], label: 'Pakoras (4 pc)', cal: 220, protein: 6, carbs: 20, fat: 14 },
  { keys: ['papad', 'papadum'], label: 'Papad', cal: 40, protein: 2, carbs: 7, fat: 0.5 },
  { keys: ['pickle', 'achaar'], label: 'Pickle (1 tbsp)', cal: 30, protein: 0, carbs: 4, fat: 2 },
  { keys: ['ghee'], label: 'Ghee (1 tbsp)', cal: 120, protein: 0, carbs: 0, fat: 14 },
  // Packaged snacks & everyday items (Dec 30, 2026): these used to miss
  // every table and fall to the slow AI chain (e.g. "Lays chips").
  // Values are typical label values for one pack/serving.
  { keys: ['lays chips', 'lays', 'potato chips', 'chips packet'], label: 'Potato chips (1 pack)', cal: 320, protein: 3.5, carbs: 34, fat: 20 },
  { keys: ['kurkure'], label: 'Kurkure (1 pack)', cal: 300, protein: 4, carbs: 36, fat: 16 },
  { keys: ['doritos', 'nachos'], label: 'Nachos (1 pack)', cal: 310, protein: 4, carbs: 36, fat: 17 },
  { keys: ['namkeen', 'bhujia', 'mixture'], label: 'Namkeen (small bowl)', cal: 280, protein: 6, carbs: 26, fat: 17 },
  { keys: ['maggi', 'instant noodles', 'noodles packet'], label: 'Instant noodles (1 pack)', cal: 380, protein: 8, carbs: 52, fat: 15 },
  { keys: ['biscuits', 'biscuit', 'cookies', 'cookie'], label: 'Biscuits (4 pc)', cal: 200, protein: 3, carbs: 28, fat: 9 },
  { keys: ['chocolate'], label: 'Chocolate bar', cal: 250, protein: 3, carbs: 30, fat: 14 },
  { keys: ['ice cream'], label: 'Ice cream (1 scoop)', cal: 210, protein: 3, carbs: 26, fat: 11 },
  { keys: ['coke', 'coca cola', 'pepsi', 'cola', 'soda', 'cold drink', 'sprite', 'fanta', 'mountain dew'], label: 'Cold drink (1 can)', cal: 140, protein: 0, carbs: 39, fat: 0 },
  { keys: ['energy drink', 'red bull'], label: 'Energy drink (1 can)', cal: 110, protein: 0, carbs: 28, fat: 0 },
  { keys: ['fruit juice', 'juice'], label: 'Fruit juice (1 glass)', cal: 120, protein: 1, carbs: 29, fat: 0 },
  { keys: ['pizza'], label: 'Pizza (2 slices)', cal: 560, protein: 22, carbs: 68, fat: 22 },
  { keys: ['burger'], label: 'Burger', cal: 550, protein: 25, carbs: 52, fat: 27 },
  { keys: ['french fries', 'fries'], label: 'French fries (medium)', cal: 365, protein: 4, carbs: 48, fat: 17 },
  { keys: ['sandwich'], label: 'Sandwich', cal: 350, protein: 12, carbs: 42, fat: 14 },
  { keys: ['momos', 'momo'], label: 'Momos (6 pc)', cal: 320, protein: 12, carbs: 42, fat: 11 },
  { keys: ['chowmein', 'hakka noodles', 'noodles'], label: 'Chowmein (1 plate)', cal: 450, protein: 12, carbs: 62, fat: 16 },
  { keys: ['spring roll', 'spring rolls'], label: 'Spring rolls (2 pc)', cal: 280, protein: 7, carbs: 34, fat: 13 },
  { keys: ['cake', 'pastry'], label: 'Cake slice', cal: 320, protein: 5, carbs: 46, fat: 13 },
  { keys: ['donut', 'doughnut'], label: 'Donut', cal: 260, protein: 4, carbs: 32, fat: 13 },
  { keys: ['gulab jamun'], label: 'Gulab jamun (2 pc)', cal: 300, protein: 4, carbs: 50, fat: 9 },
  { keys: ['jalebi'], label: 'Jalebi (100g)', cal: 300, protein: 2, carbs: 58, fat: 7 },
  { keys: ['laddu', 'ladoo'], label: 'Laddu (2 pc)', cal: 280, protein: 5, carbs: 38, fat: 12 },
  { keys: ['halwa'], label: 'Halwa (1 katori)', cal: 280, protein: 4, carbs: 40, fat: 12 },
  { keys: ['kheer'], label: 'Kheer (1 katori)', cal: 220, protein: 6, carbs: 34, fat: 7 },
  { keys: ['roasted chana', 'bhuna chana'], label: 'Roasted chana (50g)', cal: 190, protein: 10, carbs: 28, fat: 4 },
  { keys: ['peanuts', 'moongphali'], label: 'Peanuts (30g)', cal: 170, protein: 8, carbs: 5, fat: 15 },
  { keys: ['almonds', 'badam'], label: 'Almonds (10 pc)', cal: 70, protein: 3, carbs: 2, fat: 6 },
  { keys: ['walnuts', 'akhrot'], label: 'Walnuts (30g)', cal: 195, protein: 5, carbs: 4, fat: 19 },
  { keys: ['dates', 'khajoor'], label: 'Dates (4 pc)', cal: 110, protein: 1, carbs: 30, fat: 0 },
  { keys: ['protein shake', 'whey'], label: 'Protein shake', cal: 150, protein: 25, carbs: 6, fat: 2 },
  { keys: ['corn', 'bhutta'], label: 'Corn cob', cal: 130, protein: 4, carbs: 28, fat: 2 },
  { keys: ['mango'], label: 'Mango', cal: 135, protein: 1, carbs: 34, fat: 1 },
  { keys: ['orange'], label: 'Orange', cal: 62, protein: 1, carbs: 15, fat: 0 },
  { keys: ['grapes'], label: 'Grapes (1 cup)', cal: 104, protein: 1, carbs: 27, fat: 0 },
  { keys: ['watermelon'], label: 'Watermelon (1 bowl)', cal: 90, protein: 2, carbs: 22, fat: 0 },
  { keys: ['shawarma'], label: 'Shawarma wrap', cal: 480, protein: 28, carbs: 48, fat: 20 },
  { keys: ['kebab', 'seekh kebab', 'tikka'], label: 'Kebab plate', cal: 350, protein: 30, carbs: 10, fat: 22 },
  { keys: ['biryani packet'], label: 'Biryani pack', cal: 550, protein: 20, carbs: 62, fat: 20 },
  { keys: ['cheese slice', 'cheese'], label: 'Cheese slice', cal: 60, protein: 3, carbs: 1, fat: 5 },
  { keys: ['peanut butter'], label: 'Peanut butter (1 tbsp)', cal: 95, protein: 4, carbs: 3, fat: 8 },
  { keys: ['honey'], label: 'Honey (1 tbsp)', cal: 64, protein: 0, carbs: 17, fat: 0 },
  { keys: ['sugar'], label: 'Sugar (1 tsp)', cal: 16, protein: 0, carbs: 4, fat: 0 },
  // Daily packaged foods & drinks (Dec 30, 2026, Salik-approved):
  { keys: ['parle g', 'parle-g'], label: 'Parle-G biscuits (small pack)', cal: 230, protein: 3, carbs: 36, fat: 8 },
  { keys: ['marie biscuit', 'marie gold'], label: 'Marie biscuits (6 pc)', cal: 180, protein: 3, carbs: 30, fat: 5 },
  { keys: ['good day', 'britannia good day'], label: 'Good Day biscuits (small pack)', cal: 260, protein: 3, carbs: 34, fat: 13 },
  { keys: ['oreo'], label: 'Oreo (small pack)', cal: 240, protein: 2, carbs: 34, fat: 11 },
  { keys: ['bourbon biscuit', 'bourbon'], label: 'Bourbon biscuits (small pack)', cal: 270, protein: 3, carbs: 36, fat: 13 },
  { keys: ['hide and seek', 'hide & seek'], label: 'Hide & Seek biscuits (small pack)', cal: 250, protein: 3, carbs: 34, fat: 11 },
  { keys: ['digestive biscuit', 'digestive biscuits'], label: 'Digestive biscuits (4 pc)', cal: 200, protein: 3, carbs: 26, fat: 9 },
  { keys: ['rusk'], label: 'Rusk (4 pc)', cal: 200, protein: 4, carbs: 36, fat: 4 },
  { keys: ['cake rusk'], label: 'Cake rusk (4 pc)', cal: 240, protein: 4, carbs: 38, fat: 8 },
  { keys: ['bun maska', 'bun'], label: 'Bun (1 pc)', cal: 180, protein: 5, carbs: 32, fat: 4 },
  { keys: ['bread packet', 'white bread'], label: 'White bread (2 slices)', cal: 160, protein: 5, carbs: 30, fat: 2 },
  { keys: ['brown bread'], label: 'Brown bread (2 slices)', cal: 150, protein: 6, carbs: 26, fat: 2 },
  { keys: ['haldiram namkeen', 'haldirams', 'haldiram'], label: 'Haldiram namkeen (small pack)', cal: 300, protein: 7, carbs: 30, fat: 17 },
  { keys: ['aloo bhujia'], label: 'Aloo bhujia (small pack)', cal: 320, protein: 5, carbs: 28, fat: 21 },
  { keys: ['bikaneri bhujia'], label: 'Bikaneri bhujia (small pack)', cal: 310, protein: 8, carbs: 24, fat: 20 },
  { keys: ['moong dal namkeen'], label: 'Moong dal namkeen (small pack)', cal: 290, protein: 12, carbs: 28, fat: 14 },
  { keys: ['peanut namkeen', 'masala peanuts'], label: 'Masala peanuts (small pack)', cal: 300, protein: 11, carbs: 16, fat: 22 },
  { keys: ['banana chips'], label: 'Banana chips (small pack)', cal: 290, protein: 2, carbs: 34, fat: 16 },
  { keys: ['pringles'], label: 'Pringles (small can)', cal: 300, protein: 3, carbs: 30, fat: 19 },
  { keys: ['cheetos'], label: 'Cheetos (1 pack)', cal: 290, protein: 3, carbs: 32, fat: 17 },
  { keys: ['bingo chips', 'bingo'], label: 'Bingo chips (1 pack)', cal: 310, protein: 3, carbs: 34, fat: 18 },
  { keys: ['uncle chips'], label: 'Uncle Chipps (1 pack)', cal: 300, protein: 3, carbs: 32, fat: 18 },
  { keys: ['balaji chips', 'balaji'], label: 'Balaji chips (1 pack)', cal: 310, protein: 3, carbs: 33, fat: 19 },
  { keys: ['popcorn'], label: 'Popcorn (medium)', cal: 270, protein: 5, carbs: 34, fat: 13 },
  { keys: ['ready to eat', 'mtr ready', 'haldiram ready'], label: 'Ready-to-eat meal pack', cal: 420, protein: 12, carbs: 56, fat: 16 },
  { keys: ['cup noodles'], label: 'Cup noodles', cal: 360, protein: 8, carbs: 50, fat: 14 },
  { keys: ['yippee noodles', 'yippee'], label: 'Yippee noodles (1 pack)', cal: 380, protein: 8, carbs: 52, fat: 15 },
  { keys: ['top ramen'], label: 'Top Ramen (1 pack)', cal: 370, protein: 8, carbs: 50, fat: 15 },
  { keys: ['pasta packet', 'instant pasta'], label: 'Instant pasta pack', cal: 340, protein: 9, carbs: 54, fat: 9 },
  { keys: ['oats packet', 'masala oats'], label: 'Masala oats (1 pack)', cal: 220, protein: 6, carbs: 36, fat: 5 },
  { keys: ['cornflakes', 'corn flakes'], label: 'Cornflakes with milk (1 bowl)', cal: 240, protein: 7, carbs: 44, fat: 3 },
  { keys: ['muesli'], label: 'Muesli with milk (1 bowl)', cal: 320, protein: 10, carbs: 48, fat: 9 },
  { keys: ['bournvita', 'horlicks', 'complan', 'boost drink'], label: 'Malt drink with milk (1 glass)', cal: 220, protein: 7, carbs: 36, fat: 5 },
  { keys: ['amul milk', 'toned milk'], label: 'Toned milk (1 glass)', cal: 130, protein: 7, carbs: 10, fat: 6 },
  { keys: ['full cream milk'], label: 'Full cream milk (1 glass)', cal: 170, protein: 8, carbs: 12, fat: 9 },
  { keys: ['flavoured milk', 'flavored milk', 'amul kool'], label: 'Flavoured milk (1 bottle)', cal: 200, protein: 7, carbs: 30, fat: 6 },
  { keys: ['buttermilk packet', 'amul chaas'], label: 'Packaged chaas (1 pack)', cal: 60, protein: 3, carbs: 7, fat: 2 },
  { keys: ['curd cup', 'dahi cup', 'amul curd'], label: 'Curd cup', cal: 110, protein: 6, carbs: 8, fat: 5 },
  { keys: ['greek yogurt cup', 'epigamia'], label: 'Greek yogurt cup', cal: 140, protein: 12, carbs: 14, fat: 4 },
  { keys: ['cheese cube', 'amul cheese'], label: 'Cheese cube', cal: 60, protein: 3, carbs: 1, fat: 5 },
  { keys: ['chicken nuggets', 'nuggets'], label: 'Chicken nuggets (6 pc)', cal: 300, protein: 16, carbs: 18, fat: 18 },
  { keys: ['frozen fries', 'mccain fries'], label: 'Frozen fries (medium)', cal: 340, protein: 4, carbs: 44, fat: 16 },
  { keys: ['frozen momos'], label: 'Frozen momos (6 pc)', cal: 320, protein: 12, carbs: 42, fat: 11 },
  { keys: ['frozen paratha', 'ready paratha'], label: 'Frozen paratha', cal: 260, protein: 5, carbs: 34, fat: 12 },
  { keys: ['sausage'], label: 'Sausages (2 pc)', cal: 240, protein: 12, carbs: 4, fat: 20 },
  { keys: ['salami'], label: 'Salami (4 slices)', cal: 160, protein: 10, carbs: 2, fat: 13 },
  { keys: ['tuna can', 'canned tuna'], label: 'Canned tuna', cal: 180, protein: 32, carbs: 0, fat: 5 },
  { keys: ['baked beans'], label: 'Baked beans (1 cup)', cal: 240, protein: 12, carbs: 42, fat: 2 },
  { keys: ['peanut butter jar'], label: 'Peanut butter (2 tbsp)', cal: 190, protein: 8, carbs: 6, fat: 16 },
  { keys: ['jam'], label: 'Jam (1 tbsp)', cal: 55, protein: 0, carbs: 14, fat: 0 },
  { keys: ['nutella'], label: 'Nutella (1 tbsp)', cal: 100, protein: 1, carbs: 11, fat: 6 },
  { keys: ['ketchup', 'tomato sauce'], label: 'Ketchup (1 tbsp)', cal: 20, protein: 0, carbs: 5, fat: 0 },
  { keys: ['mayonnaise', 'mayo'], label: 'Mayonnaise (1 tbsp)', cal: 95, protein: 0, carbs: 1, fat: 10 },
  { keys: ['cheese spread'], label: 'Cheese spread (1 tbsp)', cal: 70, protein: 2, carbs: 2, fat: 6 },
  { keys: ['sugar free cola', 'diet coke', 'coke zero'], label: 'Diet cola (1 can)', cal: 2, protein: 0, carbs: 0, fat: 0 },
  { keys: ['frooti', 'maaza', 'slice drink', 'mango drink'], label: 'Mango drink (1 pack)', cal: 150, protein: 0, carbs: 38, fat: 0 },
  { keys: ['appy fizz', 'appi fizz'], label: 'Appy Fizz (1 bottle)', cal: 110, protein: 0, carbs: 28, fat: 0 },
  { keys: ['limca'], label: 'Limca (1 can)', cal: 130, protein: 0, carbs: 33, fat: 0 },
  { keys: ['thums up'], label: 'Thums Up (1 can)', cal: 150, protein: 0, carbs: 39, fat: 0 },
  { keys: ['mirinda'], label: 'Mirinda (1 can)', cal: 160, protein: 0, carbs: 42, fat: 0 },
  { keys: ['7up', '7 up'], label: '7UP (1 can)', cal: 140, protein: 0, carbs: 37, fat: 0 },
  { keys: ['sting drink', 'sting'], label: 'Sting energy drink', cal: 150, protein: 0, carbs: 38, fat: 0 },
  { keys: ['gatorade'], label: 'Gatorade (1 bottle)', cal: 130, protein: 0, carbs: 34, fat: 0 },
  { keys: ['electral', 'ors drink', 'ors'], label: 'ORS drink (1 glass)', cal: 50, protein: 0, carbs: 13, fat: 0 },
  { keys: ['coconut water'], label: 'Coconut water (1 glass)', cal: 45, protein: 0, carbs: 11, fat: 0 },
  { keys: ['sugarcane juice', 'ganne ka juice'], label: 'Sugarcane juice (1 glass)', cal: 180, protein: 0, carbs: 45, fat: 0 },
  { keys: ['cold coffee'], label: 'Cold coffee (1 glass)', cal: 220, protein: 6, carbs: 32, fat: 8 },
  { keys: ['iced tea'], label: 'Iced tea (1 glass)', cal: 90, protein: 0, carbs: 23, fat: 0 },
  { keys: ['milkshake'], label: 'Milkshake (1 glass)', cal: 350, protein: 10, carbs: 52, fat: 11 },
  { keys: ['lassi packet', 'amul lassi'], label: 'Packaged lassi', cal: 190, protein: 6, carbs: 30, fat: 5 },
  { keys: ['protein bar', 'energy bar'], label: 'Protein bar', cal: 220, protein: 15, carbs: 24, fat: 7 },
  { keys: ['granola bar'], label: 'Granola bar', cal: 190, protein: 5, carbs: 28, fat: 7 },
  { keys: ['dry fruits mix', 'trail mix'], label: 'Trail mix (30g)', cal: 160, protein: 5, carbs: 14, fat: 10 },
  { keys: ['cashews', 'kaju'], label: 'Cashews (30g)', cal: 165, protein: 5, carbs: 9, fat: 13 },
  { keys: ['raisins', 'kishmish'], label: 'Raisins (30g)', cal: 90, protein: 1, carbs: 24, fat: 0 },
  { keys: ['figs', 'anjeer'], label: 'Dried figs (3 pc)', cal: 90, protein: 1, carbs: 22, fat: 0 },
  { keys: ['makhana', 'fox nuts'], label: 'Roasted makhana (1 bowl)', cal: 110, protein: 4, carbs: 20, fat: 2 },
  { keys: ['soya sticks'], label: 'Soya sticks (small pack)', cal: 260, protein: 12, carbs: 30, fat: 10 },
  { keys: ['khakhra'], label: 'Khakhra (2 pc)', cal: 180, protein: 5, carbs: 28, fat: 5 },
  { keys: ['mathri'], label: 'Mathri (4 pc)', cal: 240, protein: 4, carbs: 30, fat: 12 },
  { keys: ['shakarpara', 'shakkarpara'], label: 'Shakarpara (small bowl)', cal: 280, protein: 3, carbs: 42, fat: 11 },
  { keys: ['gujiya'], label: 'Gujiya (2 pc)', cal: 320, protein: 5, carbs: 44, fat: 14 },
  { keys: ['soan papdi'], label: 'Soan papdi (small pack)', cal: 260, protein: 3, carbs: 40, fat: 10 },
  { keys: ['mysore pak'], label: 'Mysore pak (2 pc)', cal: 340, protein: 4, carbs: 42, fat: 18 },
  { keys: ['rasgulla'], label: 'Rasgulla (2 pc)', cal: 220, protein: 5, carbs: 44, fat: 3 },
  { keys: ['rasmalai'], label: 'Rasmalai (2 pc)', cal: 280, protein: 8, carbs: 36, fat: 11 },
  { keys: ['barfi', 'burfi'], label: 'Barfi (2 pc)', cal: 300, protein: 6, carbs: 40, fat: 13 },
  { keys: ['peda'], label: 'Peda (2 pc)', cal: 240, protein: 6, carbs: 34, fat: 9 },
  { keys: ['modak'], label: 'Modak (2 pc)', cal: 260, protein: 4, carbs: 44, fat: 8 },
  { keys: ['fruit cake'], label: 'Fruit cake slice', cal: 300, protein: 5, carbs: 48, fat: 10 },
  { keys: ['muffin'], label: 'Muffin', cal: 320, protein: 6, carbs: 46, fat: 12 },
  { keys: ['brownie'], label: 'Brownie', cal: 330, protein: 5, carbs: 44, fat: 15 },
  { keys: ['waffle'], label: 'Waffle', cal: 310, protein: 7, carbs: 42, fat: 12 },
  { keys: ['pancakes', 'pancake'], label: 'Pancakes (2 pc)', cal: 350, protein: 8, carbs: 52, fat: 12 },
  { keys: ['instant soup', 'cup soup', 'knorr soup'], label: 'Instant soup cup', cal: 90, protein: 2, carbs: 16, fat: 2 },
  { keys: ['tomato soup'], label: 'Tomato soup (1 bowl)', cal: 120, protein: 3, carbs: 20, fat: 3 },
  { keys: ['sweet corn soup'], label: 'Sweet corn soup (1 bowl)', cal: 150, protein: 4, carbs: 26, fat: 3 },
  { keys: ['salad'], label: 'Salad bowl', cal: 60, protein: 2, carbs: 10, fat: 1 },
];

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const trimNum = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

/** Estimate a described meal from the local unit-food table. Returns null if nothing matched. */
export function estimateMealOffline(text: string): OfflineMeal | null {
  const lower = text.toLowerCase();
  const used: [number, number][] = [];
  const parts: {
    label: string; qty: number; cal: number; protein: number; carbs: number; fat: number;
    per100g: boolean; explicitGrams: boolean;
  }[] = [];

  const sorted = [...UNIT_FOODS].sort(
    (a, b) => Math.max(...b.keys.map((k) => k.length)) - Math.max(...a.keys.map((k) => k.length)),
  );

  for (const food of sorted) {
    const keyPattern = food.keys.map(escapeRegExp).join('|');
    // Optional grams for per-100g foods ("150g chicken")
    if (food.per100g) {
      const gre = new RegExp(`(\\d+(?:\\.\\d+)?)\\s*g(?:rams?)?\\s*(${keyPattern})\\b`, 'gi');
      let gm: RegExpExecArray | null;
      while ((gm = gre.exec(lower)) !== null) {
        const start = gm.index;
        const end = start + gm[0].length;
        if (used.some(([s, e]) => start < e && end > s)) continue;
        used.push([start, end]);
        const qty = parseFloat(gm[1]) / 100;
        parts.push({
          label: food.label, qty,
          cal: food.cal * qty, protein: food.protein * qty, carbs: food.carbs * qty, fat: food.fat * qty,
          per100g: true, explicitGrams: true,
        });
      }
    }
    const re = new RegExp(
      `(\\d+(?:\\.\\d+)?)?\\s*(?:glass(?:es)?|cups?|katoris?|bowls?|plates?|pieces?|pcs?|slices?|tbsp|tablespoons?)?\\s*\\b(${keyPattern})s?\\b`,
      'gi',
    );
    let m: RegExpExecArray | null;
    while ((m = re.exec(lower)) !== null) {
      const start = m.index;
      const end = start + m[0].length;
      if (used.some(([s, e]) => start < e && end > s)) continue;
      // Skip the bare-keyword hit when a grams hit already claimed nearby text is handled above;
      // also skip matches that are part of a longer food name already claimed.
      used.push([start, end]);
      const qty = m[1] ? parseFloat(m[1]) : 1;
      parts.push({
        label: food.label, qty,
        cal: food.cal * qty, protein: food.protein * qty, carbs: food.carbs * qty, fat: food.fat * qty,
        per100g: !!food.per100g, explicitGrams: false,
      });
    }
  }

  // A bare ingredient ("chicken") is part of the dish when a dish already
  // matched ("chicken biryani") — keep it only with an explicit gram amount.
  const hasDish = parts.some((p) => !p.per100g);
  const kept = hasDish ? parts.filter((p) => !p.per100g || p.explicitGrams) : parts;
  if (!kept.length) return null;

  const name = kept.map((p) => (p.qty !== 1 ? `${trimNum(p.qty)}× ${p.label}` : p.label)).join(', ');
  const sum = (f: (p: (typeof kept)[number]) => number) => kept.reduce((a, p) => a + f(p), 0);
  return {
    name: name.slice(0, 80),
    calories: Math.round(sum((p) => p.cal)),
    proteinG: Math.round(sum((p) => p.protein) * 10) / 10,
    carbsG: Math.round(sum((p) => p.carbs) * 10) / 10,
    fatG: Math.round(sum((p) => p.fat) * 10) / 10,
  };
}

// ── Exercise: MET-based burn ──────────────────────────────────────

interface Activity {
  keys: string[];
  name: string;
  met: number;
}

const ACTIVITIES: Activity[] = [
  { keys: ['brisk walk', 'power walk', 'fast walk'], name: 'Brisk walking', met: 4.3 },
  { keys: ['walk'], name: 'Walking', met: 3.5 },
  { keys: ['run', 'running', 'jog', 'jogging'], name: 'Running', met: 9 },
  { keys: ['cricket'], name: 'Cricket', met: 5 },
  { keys: ['football', 'soccer'], name: 'Football', met: 8 },
  { keys: ['cycling', 'cycle', 'cycled', 'bike', 'biking'], name: 'Cycling', met: 7 },
  { keys: ['swim', 'swimming'], name: 'Swimming', met: 7 },
  { keys: ['yoga'], name: 'Yoga', met: 3 },
  { keys: ['skipping', 'skip', 'jump rope', 'skipped'], name: 'Skipping', met: 11 },
  { keys: ['badminton'], name: 'Badminton', met: 5.5 },
  { keys: ['tennis'], name: 'Tennis', met: 7 },
  { keys: ['stairs', 'stair', 'climbing'], name: 'Stair climbing', met: 8 },
  { keys: ['dance', 'dancing'], name: 'Dancing', met: 5 },
  { keys: ['gym', 'weights', 'weightlifting', 'lifting', 'workout'], name: 'Gym workout', met: 5 },
  { keys: ['pushup', 'push-up', 'pullup', 'pull-up', 'squat', 'squats'], name: 'Bodyweight training', met: 6 },
  { keys: ['plank', 'core'], name: 'Core training', met: 4 },
  { keys: ['housework', 'cleaning', 'mopping', 'chores', 'sweeping'], name: 'Household chores', met: 3.3 },
  { keys: ['gardening'], name: 'Gardening', met: 4 },
  { keys: ['trek', 'trekking', 'hike', 'hiking'], name: 'Trekking / hiking', met: 6 },
  { keys: ['zumba'], name: 'Zumba', met: 6.5 },
  { keys: ['pilates'], name: 'Pilates', met: 3 },
  { keys: ['crossfit'], name: 'CrossFit', met: 8 },
  { keys: ['volleyball'], name: 'Volleyball', met: 4 },
  { keys: ['table tennis', 'ping pong'], name: 'Table tennis', met: 4 },
  { keys: ['squash'], name: 'Squash', met: 7.3 },
  { keys: ['karate', 'martial arts', 'taekwondo', 'judo'], name: 'Martial arts', met: 7 },
  { keys: ['aerobics', 'step aerobics'], name: 'Aerobics', met: 6.5 },
  { keys: ['rowing', 'rower'], name: 'Rowing', met: 6 },
  { keys: ['kabaddi'], name: 'Kabaddi', met: 7 },
  // Gym exercises (Dec 30, 2026, Salik-approved)
  { keys: ['bench press', 'incline bench', 'decline bench', 'chest press'], name: 'Bench press', met: 5 },
  { keys: ['deadlift', 'deadlifts', 'romanian deadlift', 'rdl'], name: 'Deadlift', met: 5.5 },
  { keys: ['barbell squat', 'back squat', 'front squat', 'goblet squat'], name: 'Barbell squat', met: 5.5 },
  { keys: ['leg press'], name: 'Leg press', met: 5 },
  { keys: ['leg extension', 'leg curl', 'hamstring curl', 'calf raise', 'calf raises'], name: 'Leg machine', met: 5 },
  { keys: ['lat pulldown', 'pulldown'], name: 'Lat pulldown', met: 5.5 },
  { keys: ['barbell row', 'bent over row', 'cable row', 'seated row', 'dumbbell row', 't-bar row'], name: 'Rows', met: 5 },
  { keys: ['shoulder press', 'overhead press', 'military press', 'arnold press'], name: 'Shoulder press', met: 5.5 },
  { keys: ['lateral raise', 'lateral raises', 'front raise', 'face pull'], name: 'Shoulder raises', met: 4.5 },
  { keys: ['bicep curl', 'bicep curls', 'hammer curl', 'preacher curl', 'cable curl', 'curls'], name: 'Bicep curls', met: 4.5 },
  { keys: ['tricep pushdown', 'tricep extension', 'skull crusher', 'kickback'], name: 'Tricep work', met: 4.5 },
  { keys: ['dips', 'dip'], name: 'Dips', met: 5 },
  { keys: ['chest fly', 'pec deck', 'cable fly', 'flyes'], name: 'Chest fly', met: 5 },
  { keys: ['hip thrust', 'glute bridge'], name: 'Hip thrust', met: 5 },
  { keys: ['kettlebell swing', 'kettlebell'], name: 'Kettlebell work', met: 8 },
  { keys: ['battle ropes', 'battle rope'], name: 'Battle ropes', met: 10 },
  { keys: ['box jump', 'box jumps'], name: 'Box jumps', met: 9 },
  { keys: ['farmers walk', "farmer's walk", 'farmer walk'], name: "Farmer's walk", met: 7 },
  { keys: ['plank'], name: 'Plank', met: 4 },
  { keys: ['ab workout', 'abs workout', 'core workout', 'crunches', 'leg raises', 'russian twist'], name: 'Core workout', met: 5 },
  { keys: ['cardio'], name: 'Cardio', met: 7 },
  { keys: ['weight training', 'weights session', 'lifting weights', 'gymming', 'gym session', 'workout session'], name: 'Gym workout', met: 5.5 },
  { keys: ['push day', 'pull day', 'upper body', 'lower body', 'full body workout', 'full body'], name: 'Strength training', met: 5 },
  { keys: ['smith machine'], name: 'Smith machine', met: 5.5 },
  { keys: ['hack squat', 'bulgarian split squat', 'split squat'], name: 'Squat variation', met: 5.5 },
  { keys: ['incline walk', 'incline treadmill'], name: 'Incline walking', met: 6 },
  { keys: ['stairmaster', 'stair master', 'stepper'], name: 'Stairmaster', met: 8 },
  { keys: ['assault bike', 'air bike'], name: 'Assault bike', met: 10 },
  { keys: ['sled push', 'prowler'], name: 'Sled push', met: 9 },
  { keys: ['muscle up', 'muscle ups'], name: 'Muscle-ups', met: 9 },
  { keys: ['stretching', 'stretch'], name: 'Stretching', met: 2.5 },
  { keys: ['treadmill'], name: 'Treadmill', met: 7 },
  { keys: ['elliptical', 'cross trainer'], name: 'Elliptical', met: 5 },
  { keys: ['stationary bike', 'spin class', 'spinning'], name: 'Stationary cycling', met: 7 },
  { keys: ['rowing machine'], name: 'Rowing machine', met: 7 },
  { keys: ['hiit', 'interval training'], name: 'HIIT', met: 10 },
  { keys: ['calisthenics'], name: 'Calisthenics', met: 8 },
  { keys: ['deadlift', 'bench press', 'leg day', 'chest day', 'back day', 'arm day', 'shoulder day'], name: 'Strength training', met: 5 },
  { keys: ['boxing', 'kickboxing', 'mma'], name: 'Boxing', met: 9 },
  { keys: ['wrestling', 'kushti'], name: 'Wrestling', met: 10 },
  { keys: ['basketball'], name: 'Basketball', met: 8 },
  { keys: ['volleyball game'], name: 'Volleyball', met: 6 },
  { keys: ['hockey'], name: 'Hockey', met: 8 },
  { keys: ['golf'], name: 'Golf', met: 4.3 },
  { keys: ['skating', 'ice skating', 'roller skating'], name: 'Skating', met: 7 },
  { keys: ['skiing'], name: 'Skiing', met: 7 },
  { keys: ['climbing wall', 'rock climbing', 'bouldering'], name: 'Climbing', met: 8 },
  { keys: ['surya namaskar', 'sun salutation'], name: 'Surya namaskar', met: 4 },
  { keys: ['pranayama', 'breathing exercise'], name: 'Pranayama', met: 1.5 },
  { keys: ['meditation'], name: 'Meditation', met: 1.3 },
  { keys: ['playing with kids', 'playing outside'], name: 'Active play', met: 5 },
  { keys: ['farming', 'field work'], name: 'Farming', met: 5.5 },
  { keys: ['construction work', 'manual labour', 'manual labor'], name: 'Manual labour', met: 6 },
  { keys: ['carrying water', 'carrying load'], name: 'Carrying load', met: 6 },
  { keys: ['snow shoveling', 'shoveling'], name: 'Shoveling', met: 6 },
  { keys: ['morning walk', 'evening walk', 'walked', 'walking'], name: 'Walking', met: 3.5 },
  { keys: ['jogged', 'ran'], name: 'Running', met: 9 },
  { keys: ['cycled'], name: 'Cycling', met: 7 },
  { keys: ['swam'], name: 'Swimming', met: 7 },
];

/** Rep-based moves ("50 pushups") — the MET formula assumes a 30-minute
 *  session when no duration is given, which turns 50 pushups into 255 kcal.
 *  Count the reps instead: ~0.4 kcal per pushup rep for a 70kg person,
 *  scaled by body weight. Only when no duration is stated — a timed
 *  session ("pushups for 10 minutes") uses the MET path instead. */
const REP_MOVES: { keys: string[]; name: string; kcalPerRep70kg: number }[] = [
  { keys: ['pushup', 'push-up', 'pushups', 'push-ups'], name: 'Pushups', kcalPerRep70kg: 0.4 },
  { keys: ['pullup', 'pull-up', 'pullups', 'pull-ups', 'chinup', 'chin-up'], name: 'Pull-ups', kcalPerRep70kg: 0.5 },
  { keys: ['squat', 'squats'], name: 'Squats', kcalPerRep70kg: 0.35 },
  { keys: ['situp', 'sit-up', 'situps', 'sit-ups', 'crunch', 'crunches'], name: 'Sit-ups', kcalPerRep70kg: 0.3 },
  { keys: ['lunge', 'lunges'], name: 'Lunges', kcalPerRep70kg: 0.3 },
  { keys: ['burpee', 'burpees'], name: 'Burpees', kcalPerRep70kg: 0.8 },
  { keys: ['dip', 'dips'], name: 'Dips', kcalPerRep70kg: 0.5 },
  { keys: ['bench press reps', 'bench reps'], name: 'Bench press', kcalPerRep70kg: 0.6 },
  { keys: ['deadlift reps', 'deadlifts'], name: 'Deadlifts', kcalPerRep70kg: 0.7 },
  { keys: ['kettlebell swings', 'kettlebell swing'], name: 'Kettlebell swings', kcalPerRep70kg: 0.6 },
  { keys: ['box jumps', 'box jump'], name: 'Box jumps', kcalPerRep70kg: 0.7 },
  { keys: ['muscle ups', 'muscle up'], name: 'Muscle-ups', kcalPerRep70kg: 0.9 },
  { keys: ['jumping jacks', 'jumping jack'], name: 'Jumping jacks', kcalPerRep70kg: 0.2 },
  { keys: ['mountain climbers', 'mountain climber'], name: 'Mountain climbers', kcalPerRep70kg: 0.3 },
  { keys: ['leg raises', 'leg raise'], name: 'Leg raises', kcalPerRep70kg: 0.3 },
  { keys: ['russian twists', 'russian twist'], name: 'Russian twists', kcalPerRep70kg: 0.25 },
  { keys: ['bicep curls', 'curls'], name: 'Bicep curls', kcalPerRep70kg: 0.25 },
  { keys: ['calf raises', 'calf raise'], name: 'Calf raises', kcalPerRep70kg: 0.2 },
];

/** Estimate workout burn from MET values. Returns null if no known activity matched. */
export function estimateExerciseOffline(text: string, weightKg: number): OfflineExercise | null {
  const lower = text.toLowerCase();

  let minutes = 30;
  let hasDuration = false;
  const dm = lower.match(/(\d+(?:\.\d+)?)\s*(hours?|hrs?|h\b|minutes?|mins?|m\b)/);
  if (dm) {
    const v = parseFloat(dm[1]);
    minutes = dm[2].startsWith('h') ? v * 60 : v;
    hasDuration = true;
  }
  minutes = Math.min(300, Math.max(1, minutes));

  const kg = weightKg > 0 ? weightKg : 70;

  if (!hasDuration) {
    const repKeys = REP_MOVES.flatMap((m) => m.keys).sort((a, b) => b.length - a.length);
    const rm = lower.match(new RegExp(`(\\d+)\\s*(${repKeys.map(escapeRegExp).join('|')})s?\\b`));
    if (rm) {
      const reps = parseInt(rm[1], 10);
      const move = REP_MOVES.find((m) => m.keys.some((k) => new RegExp(`^${escapeRegExp(k)}s?$`).test(rm[2])));
      if (move && reps > 0 && reps <= 1000) {
        return {
          name: move.name,
          caloriesBurned: Math.max(5, Math.round((move.kcalPerRep70kg * (kg / 70) * reps) / 5) * 5),
          durationMin: Math.max(1, Math.round((reps * 3) / 60)),
        };
      }
    }
  }

  const sorted = [...ACTIVITIES].sort(
    (a, b) => Math.max(...b.keys.map((k) => k.length)) - Math.max(...a.keys.map((k) => k.length)),
  );
  const found = sorted.find((a) =>
    a.keys.some((k) => new RegExp(`\\b${escapeRegExp(k)}s?\\b`).test(lower)),
  );
  if (!found) return null;

  const caloriesBurned = Math.max(10, Math.round((found.met * kg * (minutes / 60)) / 10) * 10);
  return {
    name: found.name,
    caloriesBurned: Math.min(2000, caloriesBurned),
    ...(hasDuration ? { durationMin: Math.round(minutes) } : {}),
  };
}
