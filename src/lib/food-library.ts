// Food library matching for free-text food entry ("foods you love").
// People type comma lists, space lists, and multiword foods in one
// breath: "paneer butter masala, cucumber rajma". Commas separate
// entries; inside a comma segment we greedily match the longest known
// food names first so multiword foods stay one entity, then fall back
// to single words. Near-miss spellings get a did-you-mean suggestion.

export const FOOD_LIBRARY: string[] = [
  // Multiword first in spirit — matching is longest-first regardless.
  'paneer butter masala', 'palak paneer', 'butter chicken', 'chicken curry',
  'mutton curry', 'fish curry', 'egg curry', 'dal makhani', 'dal tadka',
  'rajma chawal', 'chole bhature', 'aloo paratha', 'gobi paratha',
  'masala dosa', 'idli sambar', 'vegetable biryani', 'chicken biryani',
  'mutton biryani', 'egg biryani', 'fried rice', 'jeera rice', 'lemon rice',
  'curd rice', 'khichdi', 'poha', 'upma', 'uttapam', 'vada pav', 'pav bhaji',
  'bhel puri', 'pani puri', 'dahi puri', 'aloo chaat', 'samosa', 'pakora',
  'rogan josh', 'gushtaba', 'rista', 'yakhni', 'haak', 'nadru yakhni',
  'dum aloo', 'modur pulao', 'kahwa', 'nun chai', 'noon chai', 'masala chai',
  'green tea', 'herbal tea', 'black coffee', 'filter coffee', 'cold coffee',
  'peanut butter', 'almond butter', 'olive oil', 'coconut oil', 'mustard oil',
  'brown rice', 'white rice', 'basmati rice', 'whole wheat', 'sweet potato',
  'bell pepper', 'green beans', 'kidney beans', 'black beans', 'chickpeas',
  'soy milk', 'almond milk', 'oat milk', 'coconut milk', 'coconut water',
  'greek yogurt', 'cottage cheese', 'cream cheese', 'ice cream',
  'dark chocolate', 'milk chocolate', 'protein shake', 'whey protein',
  'egg white', 'boiled egg', 'scrambled eggs', 'omelette', 'omelet',
  'grilled chicken', 'roast chicken', 'chicken tikka', 'paneer tikka',
  'fish fry', 'prawn curry', 'crab', 'lobster', 'salmon', 'tuna', 'sardine',
  // Single-word staples, produce, proteins.
  'rice', 'roti', 'chapati', 'paratha', 'naan', 'bread', 'oats', 'oatmeal',
  'dal', 'rajma', 'chole', 'chana', 'lentils', 'moong', 'masoor', 'arhar',
  'paneer', 'curd', 'dahi', 'yogurt', 'yoghurt', 'milk', 'cheese', 'butter',
  'ghee', 'egg', 'eggs', 'chicken', 'mutton', 'lamb', 'beef', 'pork', 'fish',
  'prawns', 'shrimp', 'tofu', 'soya', 'soy', 'tempeh', 'quinoa', 'millet',
  'ragi', 'jowar', 'bajra', 'corn', 'maize', 'wheat', 'barley', 'pasta',
  'noodles', 'pizza', 'burger', 'sandwich', 'salad', 'soup', 'sprouts',
  'cucumber', 'tomato', 'onion', 'potato', 'aloo', 'carrot', 'beetroot',
  'spinach', 'palak', 'methi', 'cabbage', 'cauliflower', 'gobi', 'broccoli',
  'peas', 'beans', 'okra', 'bhindi', 'brinjal', 'eggplant', 'pumpkin',
  'gourd', 'lauki', 'karela', 'bitter gourd', 'capsicum', 'mushroom',
  'garlic', 'ginger', 'chilli', 'chili', 'lemon', 'lime', 'tamarind',
  'apple', 'banana', 'mango', 'orange', 'papaya', 'guava', 'pear', 'peach',
  'plum', 'grapes', 'watermelon', 'melon', 'pineapple', 'kiwi', 'fig',
  'dates', 'raisins', 'apricot', 'pomegranate', 'strawberry', 'blueberry',
  'avocado', 'coconut', 'almonds', 'almond', 'walnuts', 'walnut', 'cashew',
  'cashews', 'peanuts', 'peanut', 'pistachio', 'hazelnut', 'seeds', 'flax',
  'chia', 'sesame', 'honey', 'jaggery', 'sugar', 'coffee', 'tea', 'chai',
  'lassi', 'chaas', 'buttermilk', 'juice', 'smoothie', 'kebab', 'biryani',
  'pulao', 'curry', 'sabzi', 'sabji', 'halwa', 'kheer', 'gulab jamun',
  'rasgulla', 'jalebi', 'ladoo', 'barfi', 'cake', 'biscuit', 'cookies',
  'chocolate', 'chips', 'namkeen', 'muesli', 'granola', 'pancakes',
  'waffles', 'cereal', 'porridge', 'dosa', 'idli', 'vada', 'dhokla',
  'thepla', 'khakhra', 'momos', 'thukpa', 'sushi', 'ramen', 'tacos',
  'burrito', 'falafel', 'hummus', 'katori',
];

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();

const LIBRARY_SET = new Set(FOOD_LIBRARY.map(norm));
// Longest (most words, then most chars) first for greedy matching.
const LIBRARY_BY_LENGTH = [...LIBRARY_SET].sort(
  (a, b) => b.split(' ').length - a.split(' ').length || b.length - a.length,
);

function levenshtein(a: string, b: string): number {
  const m = a.length; const n = b.length;
  if (!m) return n; if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(
        prev[j] + 1,
        cur[j - 1] + 1,
        prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    prev = cur;
  }
  return prev[n];
}

/** Closest library food for a near-miss spelling, or undefined. */
export function suggestFood(raw: string): string | undefined {
  const q = norm(raw);
  if (!q || LIBRARY_SET.has(q)) return undefined;
  let best: string | undefined;
  let bestDist = Infinity;
  for (const food of LIBRARY_SET) {
    // Only compare like-shaped entries: same word count keeps
    // "cucumbr" -> "cucumber" and avoids wild multiword guesses.
    if (food.split(' ').length !== q.split(' ').length) continue;
    const d = levenshtein(q, food);
    if (d < bestDist) { bestDist = d; best = food; }
  }
  const tolerance = q.length <= 4 ? 1 : q.length <= 7 ? 2 : 3;
  return best && bestDist <= tolerance ? best : undefined;
}

export interface ParsedFoods {
  foods: string[];
  /** Near-miss spellings found, mapped to the suggested library food. */
  suggestions: { typed: string; suggestion: string }[];
}

/**
 * Parse a typed food list. Commas separate entries; spaces separate
 * too, except known multiword foods stay together. Unknown single
 * words are kept as typed (the user's food, their words) and may
 * carry a did-you-mean suggestion.
 */
export function parseFoodList(input: string): ParsedFoods {
  const foods: string[] = [];
  const suggestions: ParsedFoods['suggestions'] = [];
  const push = (food: string) => {
    const f = norm(food);
    if (f && !foods.includes(f)) foods.push(f);
  };
  for (const segment of input.split(',')) {
    let rest = norm(segment);
    while (rest) {
      const hit = LIBRARY_BY_LENGTH.find(
        (food) => rest === food || rest.startsWith(food + ' '),
      );
      if (hit) {
        push(hit);
        rest = rest.slice(hit.length).trim();
        continue;
      }
      const [word, ...tail] = rest.split(' ');
      push(word);
      const suggestion = suggestFood(word);
      if (suggestion) suggestions.push({ typed: word, suggestion });
      rest = tail.join(' ');
    }
  }
  return { foods, suggestions };
}
