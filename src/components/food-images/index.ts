/* One lazy chunk per food render: only the foods on screen load. */

export type FoodImageName =
  | 'almonds'
  | 'apple'
  | 'banana'
  | 'bread'
  | 'butter'
  | 'carrot'
  | 'chicken'
  | 'chili'
  | 'coffee'
  | 'dal'
  | 'eggs'
  | 'fish'
  | 'green-tea'
  | 'greens'
  | 'honey'
  | 'infused-water'
  | 'milk'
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
  banana: () => import('./banana'),
  bread: () => import('./bread'),
  butter: () => import('./butter'),
  carrot: () => import('./carrot'),
  chicken: () => import('./chicken'),
  chili: () => import('./chili'),
  coffee: () => import('./coffee'),
  dal: () => import('./dal'),
  eggs: () => import('./eggs'),
  fish: () => import('./fish'),
  'green-tea': () => import('./green-tea'),
  greens: () => import('./greens'),
  honey: () => import('./honey'),
  'infused-water': () => import('./infused-water'),
  milk: () => import('./milk'),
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
