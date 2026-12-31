/* One lazy chunk per food render: only the foods on screen load. */

export type FoodImageName =
  | 'almonds'
  | 'apple'
  | 'ayran'
  | 'banana'
  | 'bread'
  | 'butter'
  | 'carrot'
  | 'chaas'
  | 'chicken'
  | 'chili'
  | 'coconut-water'
  | 'coffee'
  | 'dal'
  | 'eggs'
  | 'fish'
  | 'green-tea'
  | 'greens'
  | 'herbal-tea'
  | 'honey'
  | 'infused-water'
  | 'kahwa'
  | 'lassi'
  | 'masala-chai'
  | 'matcha'
  | 'milk'
  | 'nun-chai'
  | 'olive-oil'
  | 'onion'
  | 'paneer'
  | 'potato'
  | 'rice'
  | 'tomato'
  | 'walnuts'
  | 'yogurt';

const LOADERS: Record<FoodImageName, () => Promise<{ default: string }>> = {
  almonds: () => import('./almonds'),
  apple: () => import('./apple'),
  ayran: () => import('./ayran'),
  banana: () => import('./banana'),
  bread: () => import('./bread'),
  butter: () => import('./butter'),
  carrot: () => import('./carrot'),
  chaas: () => import('./chaas'),
  chicken: () => import('./chicken'),
  chili: () => import('./chili'),
  'coconut-water': () => import('./coconut-water'),
  coffee: () => import('./coffee'),
  dal: () => import('./dal'),
  eggs: () => import('./eggs'),
  fish: () => import('./fish'),
  'green-tea': () => import('./green-tea'),
  greens: () => import('./greens'),
  'herbal-tea': () => import('./herbal-tea'),
  honey: () => import('./honey'),
  'infused-water': () => import('./infused-water'),
  kahwa: () => import('./kahwa'),
  lassi: () => import('./lassi'),
  'masala-chai': () => import('./masala-chai'),
  matcha: () => import('./matcha'),
  milk: () => import('./milk'),
  'nun-chai': () => import('./nun-chai'),
  'olive-oil': () => import('./olive-oil'),
  onion: () => import('./onion'),
  paneer: () => import('./paneer'),
  potato: () => import('./potato'),
  rice: () => import('./rice'),
  tomato: () => import('./tomato'),
  walnuts: () => import('./walnuts'),
  yogurt: () => import('./yogurt'),
};

const cache = new Map<FoodImageName, string>();

export function cachedFoodImage(name: FoodImageName): string | undefined {
  return cache.get(name);
}

export async function loadFoodImage(name: FoodImageName): Promise<string> {
  const hit = cache.get(name);
  if (hit) return hit;
  const mod = await LOADERS[name]();
  cache.set(name, mod.default);
  return mod.default;
}
