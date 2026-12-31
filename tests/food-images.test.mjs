import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

/* Every Tinder card label must resolve to its own render.
   A label that falls through to a kind fallback shows the
   wrong food under the text, which is how matcha and ayran
   once showed a bowl of rice. */
function loadFoodImage() {
  let s = readFileSync(new URL('../src/components/FoodIcon.tsx', import.meta.url), 'utf8');
  s = s.slice(s.indexOf('type Kind'), s.indexOf('export function FoodIcon'));
  s = s
    .replace(/type Kind =[^;]+;/s, '')
    .replace(/: \[Kind, RegExp\]\[\]/g, '')
    .replace(/: \[FoodImageName, RegExp\]\[\]/g, '')
    .replace(/: Record<Kind, FoodImageName>/g, '')
    .replace(/export function foodKind\(text: string\): Kind/, 'function foodKind(text)')
    .replace(/export function foodImage\(label: string\): FoodImageName/, 'function foodImage(label)')
    .replace(/const clean = stripLeadingEmoji\((label|text)\);/g, 'const clean = $1;');
  return new Function(`${s}; return foodImage;`)();
}

const FOOD_DECK = {
  Fish: 'fish', Carrot: 'carrot', Eggs: 'eggs', Milk: 'milk', Bread: 'bread',
  Rice: 'rice', Dal: 'dal', Chicken: 'chicken', Paneer: 'paneer',
  Yogurt: 'yogurt', Apple: 'apple', Banana: 'banana', Greens: 'greens',
  Tomato: 'tomato', Potato: 'potato', Onion: 'onion', Chili: 'chili',
  'Green tea': 'green-tea', Coffee: 'coffee', Almonds: 'almonds',
  Walnuts: 'walnuts', Honey: 'honey', 'Olive oil': 'olive-oil', Butter: 'butter',
};

const DRINK_DECK = {
  milk: 'milk', 'green tea': 'green-tea', coffee: 'coffee', kahwa: 'kahwa',
  'nun chai': 'nun-chai', 'herbal tea': 'herbal-tea',
  'infused water': 'infused-water', chaas: 'chaas',
  'coconut water': 'coconut-water', 'masala chai': 'masala-chai',
  lassi: 'lassi', matcha: 'matcha', ayran: 'ayran',
};

test('every food swipe card shows its own render', () => {
  const foodImage = loadFoodImage();
  for (const [label, image] of Object.entries(FOOD_DECK)) {
    assert.equal(foodImage(label), image, label);
  }
});

test('every drink swipe card shows its own render', () => {
  const foodImage = loadFoodImage();
  for (const [label, image] of Object.entries(DRINK_DECK)) {
    assert.equal(foodImage(label), image, label);
  }
});

test('every render named by the decks exists as a module', () => {
  for (const image of [...Object.values(FOOD_DECK), ...Object.values(DRINK_DECK)]) {
    const path = new URL(`../src/components/food-images/${image}.ts`, import.meta.url);
    assert.ok(existsSync(path), image);
  }
});
