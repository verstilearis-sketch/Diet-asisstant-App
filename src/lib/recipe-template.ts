// ── Template recipe engine ────────────────────────────────────
// No-AI recipes assembled in code: dish name → cooking pattern
// (dal, curry, biryani, dosa…) + main ingredient → ingredients and
// steps with quantities scaled to servings. Only fires when the
// pattern is recognisable; anything else falls through to AI.

import type { Recipe } from '@/lib/recipe-lookup';

type Pattern =
  | 'dal' | 'curry' | 'sabzi' | 'rice' | 'dosa' | 'bread' | 'soup'
  | 'salad' | 'grill' | 'pasta' | 'egg' | 'porridge' | 'drink'
  | 'dessert' | 'snack' | 'sandwich';

const PATTERN_KEYWORDS: [Pattern, RegExp][] = [
  ['dal', /\b(dal|daal|lentil|sambar|rasam|pithla)\b/],
  ['rice', /\b(biryani|pulao|pulav|fried rice|khichdi|tehri|rice bowl|jeera rice|lemon rice|curd rice|risotto|bibimbap|paella|feijoada|sticky rice|couscous)\b/],
  ['dosa', /\b(dosa|idli|uttapam|appam|pesarattu|adai|cheela|chilla)\b/],
  ['bread', /\b(paratha|roti|chapati|naan|kulcha|puri|poori|bhature|thepla|phulka|thalipeeth|litti|babru|girda|tsot|lavasa|tingmo|bhakri)\b/],
  ['soup', /\b(soup|shorba|broth|stew|thukpa|mokthuk|skyu|tagine|ratatouille|wat)\b/],
  ['salad', /\b(salad|raita|chaat|sprouts)\b/],
  ['grill', /\b(tikka|kebab|kabab|grilled|tandoori|seekh|malai boti|kaladi|tujj|teriyaki|sushi|satay)\b/],
  ['pasta', /\b(pasta|noodles|noodle|spaghetti|macaroni|hakka|chowmein|maggi|ramen|pho|pad thai|congee|fettuccine|penne|lasagna)\b/],
  ['egg', /\b(omelette|omelet|scrambled|bhurji|anda|shakshuka|frittata|rancheros)\b/],
  ['porridge', /\b(oats|porridge|dalia|upma|poha|pongal|harissa)\b/],
  ['drink', /\b(smoothie|shake|lassi|juice|chai|tea|coffee|kehwa|kahwa|milkshake|sattu)\b/],
  ['dessert', /\b(halwa|kheer|pudding|payasam|ladoo|laddu|barfi|gulab jamun|custard|shufta)\b/],
  ['snack', /\b(yogurt|pakora|pakoda|bhaji|cutlet|tikki|chaat|samosa|vada|dhokla|momos|momo|edamame|guacamole|hummus|skewers|tempura|spring rolls)\b/],
  ['sandwich', /\b(sandwich|burger|wrap|roll|toast|tacos|taco|burrito|pizza|shawarma|enchiladas|fajita|bruschetta|croissant|pav)\b/],
  ['sabzi', /\b(sabzi|sabji|bhindi|aloo gobi|baingan|bharta|masala fry|dry fry|poriyal|thoran|haak|haakh|saag)\b/],
  ['curry', /\b(curry|masala|gravy|korma|makhani|butter|kadai|karahi|handi|rogan|yakhni|do pyaza|vindaloo|madras|chettinad|kofta|paneer|chole|rajma|chana|rista|gushtaba|ambal|khatta|kolhapuri|misal|kaliya|qaliya|chaman|stir-fry|stir-fried|kung pao|mapo|sweet & sour|piccata|carne asada|pad krapow|steamed fish|stuffed peppers|sea bass|full english|breakfast)\b/],
];

const MAINS: [RegExp, string, number, string][] = [
  // [match, display, grams per serving, prep note]
  [/\bpaneer\b/, 'paneer, cubed', 75, ''],
  [/\bchicken\b|\bmurg\b/, 'chicken, bite-size pieces', 120, ''],
  [/\bmutton\b|\blamb\b|\bgosht\b/, 'mutton, bone-in pieces', 130, ''],
  [/\bbeef\b/, 'beef strips', 130, ''],
  [/\b(salmon|sea bass|tuna)\b/, 'fish fillets', 130, ''],
  [/\bblack bean\b/, 'black beans, soaked overnight', 60, 'dry'],
  [/\bfish\b|\bgaad\b/, 'fish fillets', 120, ''],
  [/\b(prawn|shrimp)\b/, 'prawns, cleaned', 100, ''],
  [/\begg\b|\banda\b/, 'eggs', 2, 'count'],
  [/\b(tofu|soya|soy)\b/, 'tofu, cubed', 90, ''],
  [/\b(chole|chana|chickpea)\b/, 'chickpeas, soaked overnight', 60, 'dry'],
  [/\brajma\b/, 'rajma, soaked overnight', 60, 'dry'],
  [/\b(aloo|potato)\b/, 'potatoes, cubed', 150, ''],
  [/\b(palak|spinach|haak|saag)\b/, 'spinach / greens, chopped', 150, ''],
  [/\b(bhindi|okra)\b/, 'okra, sliced', 150, ''],
  [/\b(gobi|cauliflower)\b/, 'cauliflower florets', 150, ''],
  [/\b(baingan|brinjal|eggplant)\b/, 'brinjal, cubed', 150, ''],
  [/\bmushroom\b/, 'mushrooms, sliced', 120, ''],
  [/\b(dal|daal|lentil)\b/, 'dal, rinsed', 60, 'dry'],
  [/\b(moong|sprout)\b/, 'moong dal / sprouts', 60, 'dry'],
  [/\b(oats)\b/, 'rolled oats', 40, 'dry'],
  [/\b(quinoa)\b/, 'quinoa, rinsed', 50, 'dry'],
  [/\b(rice|biryani|pulao)\b/, 'basmati rice, soaked 20 min', 60, 'dry'],
];

function classify(name: string): Pattern | null {
  const n = name.toLowerCase();
  for (const [pattern, re] of PATTERN_KEYWORDS) if (re.test(n)) return pattern;
  return null;
}

function mainOf(name: string) {
  const n = name.toLowerCase();
  for (const [re, display, per, note] of MAINS) if (re.test(n)) return { display, per, note };
  return null;
}

export function templateRecipe(
  name: string,
  servings = 2,
  restrictions: string[] = [],
): Recipe | null {
  const pattern = classify(name);
  if (!pattern) return null;
  const main = mainOf(name);
  const s = Number(servings) > 0 ? Math.round(Number(servings)) : 2;
  const wants = restrictions.map((r) => r.toLowerCase());
  const vegan = wants.some((r) => r.includes('vegan'));
  const vegetarian = vegan || wants.some((r) => r.includes('vegetarian'));
  const glutenFree = wants.some((r) => r.includes('gluten'));
  const mainName = main ? main.display.split(',')[0] : 'mixed vegetables';
  if (vegetarian && main && /\b(chicken|mutton|fish|prawn|egg)/.test(main.display)) return null;

  const qty = (per: number, unit: string) => `${Math.round(per * s)} ${unit}`;
  const mainLine = main
    ? main.note === 'count'
      ? `${main.per * s} ${main.display}`
      : `${qty(main.per, 'g')} ${main.display}`
    : `${qty(150, 'g')} mixed vegetables, chopped`;
  const fat = vegan ? 'mustard / sunflower oil' : 'oil or ghee';
  const aromatics = [
    `${s} onion${s > 1 ? 's' : ''}, finely chopped`,
    `${s} tomato${s > 1 ? 'es' : ''}, chopped`,
    `${s} tsp ginger-garlic paste`,
    `${Math.max(1, Math.round(s / 2))} green chilli, slit`,
  ];
  const spices = [
    '1 tsp cumin seeds',
    `${Math.max(1, Math.round(s / 2))} tsp turmeric`,
    `${s} tsp coriander powder`,
    `${Math.max(1, Math.round(s / 2))} tsp red chilli powder`,
    `${Math.max(1, Math.round(s / 2))} tsp garam masala`,
    'Salt to taste',
    'Fresh coriander, chopped',
  ];

  const base: Record<Pattern, { ingredients: string[]; steps: string[]; prepTime: string }> = {
    dal: {
      ingredients: [mainLine, `${qty(350, 'ml')} water`, ...aromatics, `${s} tbsp ${fat}`, ...spices],
      steps: [
        `Pressure-cook the ${mainName} with water, turmeric and salt for 3–4 whistles until soft.`,
        `Heat ${fat}, add cumin seeds and let them crackle.`,
        'Add onion and green chilli; fry until golden, then ginger-garlic paste for a minute.',
        'Add tomato and powdered spices; cook until the oil separates.',
        'Pour the tadka into the dal, simmer 5 minutes, adjust salt and water.',
        'Garnish with coriander and serve hot with rice or roti.',
      ],
      prepTime: '30 min',
    },
    curry: {
      ingredients: [mainLine, ...aromatics, `${s} tbsp ${fat}`, ...(vegan ? [] : [`${qty(50, 'g')} curd, whisked`]), ...spices],
      steps: [
        `Heat ${fat} in a kadai; add cumin seeds.`,
        'Fry onion until deep golden — this is the base of the gravy.',
        'Add ginger-garlic paste and green chilli; cook 1 minute.',
        'Add tomato and powdered spices; cook down to a thick masala.',
        `Add the ${mainName} and salt; stir to coat. ${vegan ? '' : 'Lower the heat and stir in curd.'}`,
        'Add a splash of water, cover and simmer 12–15 minutes until cooked through.',
        'Finish with garam masala and coriander. Serve with rice or roti.',
      ],
      prepTime: '35 min',
    },
    sabzi: {
      ingredients: [mainLine, ...aromatics.slice(0, 3), `${s} tbsp ${fat}`, ...spices],
      steps: [
        `Heat ${fat}; add cumin seeds and let them crackle.`,
        'Add onion; fry until light golden, then ginger-garlic paste.',
        `Add the ${mainName}, turmeric, chilli and salt. Toss well.`,
        'Cover and cook on low 10–12 minutes, stirring now and then, until tender.',
        'Sprinkle garam masala and coriander. Serve with roti or dal-rice.',
      ],
      prepTime: '25 min',
    },
    rice: {
      ingredients: [
        `${qty(60, 'g')} basmati rice, soaked 20 min`,
        main && !/rice/.test(main.display) ? mainLine : `${qty(100, 'g')} mixed vegetables`,
        ...aromatics, `${s} tbsp ${fat}`, '2 bay leaves, 4 cloves, 2 cardamoms, 1-inch cinnamon',
        `${qty(110, 'ml')} water`, ...spices.slice(2),
      ],
      steps: [
        `Heat ${fat}; add whole spices and cumin.`,
        'Fry onion until golden; add ginger-garlic paste and tomato.',
        `Add the ${main && !/rice/.test(main.display) ? mainName : 'vegetables'} with powdered spices and salt; cook 5 minutes.`,
        'Add drained rice and water. Bring to a boil, then cover on the lowest heat 12 minutes.',
        'Rest 10 minutes without opening, fluff with a fork, garnish with coriander.',
      ],
      prepTime: '40 min',
    },
    dosa: {
      ingredients: [
        `${qty(90, 'g')} dosa batter (fermented)`,
        mainLine, `${s} tbsp oil`, '1 tsp mustard seeds', '8–10 curry leaves', 'Salt to taste',
      ],
      steps: [
        `Cook the ${mainName} filling: temper mustard seeds and curry leaves, add the filling with salt and turmeric, cook until soft.`,
        'Heat a tawa until hot; sprinkle water — it should sizzle away.',
        'Pour a ladle of batter and spread in a spiral to a thin round.',
        'Drizzle oil around the edges; cook until crisp and golden underneath.',
        'Place filling in the centre, fold, and serve with chutney and sambar.',
      ],
      prepTime: '20 min',
    },
    bread: {
      ingredients: [
        `${qty(60, 'g')} ${glutenFree ? 'rice / jowar flour' : 'whole-wheat flour (atta)'}`,
        main && !/potato/.test(main.display) ? mainLine : `${qty(100, 'g')} filling of choice (mashed potato / paneer / onion)`,
        `${s} tbsp ${fat}`, 'Salt to taste', 'Warm water, to knead',
      ],
      steps: [
        'Knead flour, salt and warm water into a soft dough; rest 15 minutes.',
        `Season the ${mainName} filling with salt, chilli and coriander.`,
        'Roll a small disc, place filling in the centre, seal and roll out gently.',
        `Roast on a hot tawa with ${fat} on both sides until golden spots appear.`,
        'Serve hot with curd or pickle.',
      ],
      prepTime: '30 min',
    },
    soup: {
      ingredients: [mainLine, `${qty(300, 'ml')} water or stock`, ...aromatics.slice(0, 3), `${s} tbsp ${fat}`, '1 tsp black pepper', 'Salt to taste', 'Lemon juice, to finish'],
      steps: [
        `Heat ${fat}; sauté onion and ginger-garlic until soft.`,
        `Add the ${mainName}, water/stock, salt and pepper.`,
        'Simmer 15–20 minutes until everything is tender.',
        'Blend half for body if you like, or keep it chunky.',
        'Finish with lemon juice and coriander. Serve hot.',
      ],
      prepTime: '25 min',
    },
    salad: {
      ingredients: [mainLine, `${s} cucumber, diced`, `${s} tomato, diced`, `${s} onion, finely chopped`, '1 lemon, juiced', '1 tsp roasted cumin powder', 'Salt and black pepper to taste', 'Fresh coriander'],
      steps: [
        `Prep the ${mainName} (boil sprouts/chickpeas until just tender if using).`,
        'Combine all chopped vegetables in a large bowl.',
        'Whisk lemon juice, cumin, salt and pepper; pour over.',
        'Toss well, rest 5 minutes, garnish with coriander and serve.',
      ],
      prepTime: '15 min',
    },
    grill: {
      ingredients: [mainLine, vegan ? `${qty(50, 'g')} cashew / coconut curd` : `${qty(60, 'g')} hung curd`, `${s} tbsp mustard oil`, `${s} tsp ginger-garlic paste`, `${s} tsp Kashmiri chilli powder`, '1 tsp garam masala', '1 tsp roasted cumin', 'Salt to taste', 'Lemon wedges'],
      steps: [
        'Whisk curd, oil, ginger-garlic and all spices into a marinade.',
        `Coat the ${mainName} well; marinate at least 30 minutes (overnight is best).`,
        'Grill / air-fry / roast at 220°C for 12–18 minutes, turning once, until charred at the edges.',
        'Rest 5 minutes, squeeze lemon over, serve with onion rings and mint chutney.',
      ],
      prepTime: '45 min',
    },
    pasta: {
      ingredients: [`${qty(70, 'g')} ${glutenFree ? 'gluten-free pasta' : 'pasta / noodles'}`, mainLine, ...aromatics.slice(0, 3), `${s} tbsp oil`, '1 tsp chilli flakes', '1 tsp mixed herbs / garam masala', 'Salt to taste'],
      steps: [
        'Boil pasta/noodles in salted water until just done; reserve a cup of the water.',
        'Heat oil; sauté onion and ginger-garlic.',
        `Add the ${mainName} with spices; cook until done.`,
        'Toss in the pasta with a splash of reserved water until glossy.',
        'Serve hot with coriander / herbs on top.',
      ],
      prepTime: '20 min',
    },
    egg: {
      ingredients: [`${2 * s} eggs`, `${s} onion, finely chopped`, `${s} tomato, chopped`, '1 green chilli, chopped', `${s} tbsp ${fat}`, '1/2 tsp turmeric', '1/2 tsp red chilli powder', 'Salt to taste', 'Fresh coriander'],
      steps: [
        'Whisk eggs with salt, turmeric and chilli powder.',
        `Heat ${fat}; fry onion and green chilli until soft, add tomato and cook down.`,
        'Pour in eggs; stir gently on low heat until just set and fluffy.',
        'Garnish with coriander. Serve with toast or paratha.',
      ],
      prepTime: '12 min',
    },
    porridge: {
      ingredients: [mainLine, `${qty(200, 'ml')} ${vegan ? 'water / plant milk' : 'milk or water'}`, `${s} tbsp chopped nuts / seeds`, '1/2 tsp cinnamon or cardamom', 'Honey / jaggery to taste (optional)', 'Pinch of salt'],
      steps: [
        `Bring the liquid to a gentle boil; stir in the ${mainName}.`,
        'Simmer on low 4–6 minutes, stirring, until thick and creamy.',
        'Add cinnamon/cardamom and sweetener if using.',
        'Top with nuts and seeds. Serve warm.',
      ],
      prepTime: '10 min',
    },
    drink: {
      ingredients: [main && !/rice/.test(main.display) ? mainLine : `${qty(100, 'g')} fruit of choice`, `${qty(200, 'ml')} ${vegan ? 'plant milk / water' : 'milk or curd'}`, 'Honey / jaggery to taste', 'Pinch of cardamom', 'Ice cubes'],
      steps: [
        'Add everything to a blender.',
        'Blend until completely smooth.',
        'Taste, adjust sweetness, pour over ice and serve immediately.',
      ],
      prepTime: '5 min',
    },
    dessert: {
      ingredients: [mainLine, `${qty(200, 'ml')} ${vegan ? 'coconut milk' : 'milk'}`, `${qty(30, 'g')} sugar / jaggery`, `${s} tbsp ${vegan ? 'coconut oil' : 'ghee'}`, '1/2 tsp cardamom powder', 'Chopped nuts, to garnish'],
      steps: [
        `Heat ${vegan ? 'coconut oil' : 'ghee'}; roast the ${mainName} base until fragrant.`,
        'Add milk gradually, stirring to avoid lumps.',
        'Cook on low until thick, then add sugar/jaggery and cardamom.',
        'Garnish with nuts. Serve warm or chilled.',
      ],
      prepTime: '30 min',
    },
    snack: {
      ingredients: [mainLine, `${qty(40, 'g')} besan (chickpea flour)`, ...aromatics.slice(0, 2), '1 tsp ajwain / cumin', '1/2 tsp turmeric', '1/2 tsp red chilli powder', 'Salt to taste', 'Oil, for shallow frying'],
      steps: [
        `Mix the ${mainName} with besan, onion, spices and salt; add water a spoon at a time to a thick batter.`,
        'Heat oil in a pan; drop spoonfuls of batter.',
        'Fry on medium heat, turning, until crisp and golden.',
        'Drain on paper; serve hot with mint chutney.',
      ],
      prepTime: '20 min',
    },
    sandwich: {
      ingredients: [`${2 * s} slices ${glutenFree ? 'gluten-free bread' : 'whole-wheat bread'}`, mainLine, `${s} tbsp mint chutney / hummus`, 'Sliced tomato, cucumber and onion', 'Salt and chaat masala to taste'],
      steps: [
        'Spread chutney/hummus on the bread slices.',
        `Layer the ${mainName} and sliced vegetables; season with salt and chaat masala.`,
        'Close, press gently, and toast until crisp if you like.',
        'Cut diagonally and serve.',
      ],
      prepTime: '10 min',
    },
  };

  const t = base[pattern];
  return { ingredients: t.ingredients, steps: t.steps, servings: s, prepTime: t.prepTime };
}
