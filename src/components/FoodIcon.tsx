'use client';

import { useEffect, useState } from 'react';
import {
  cachedFoodImage,
  loadFoodImage,
  type FoodImageName,
} from './food-images';

/* One real 3D food render set: every item from the same sheet,
   same studio light and camera, cut to transparency and seated
   in a tinted glass well. No emoji. Renders ship as embedded
   data URIs, one lazy chunk per food. */

export function stripLeadingEmoji(text: string): string {
  return text.replace(/^[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}\s]+/u, '').trim();
}

type Kind =
  | 'egg' | 'milk' | 'bowl' | 'nuts' | 'oil' | 'garlic' | 'tomato'
  | 'veg' | 'banana' | 'apple' | 'berries' | 'water' | 'spice'
  | 'bread' | 'cheese' | 'beans' | 'rice' | 'coconut' | 'leaf'
  | 'fish' | 'wheat' | 'lemon' | 'meat' | 'chicken' | 'jar'
  | 'noodles' | 'corn' | 'avocado' | 'tea' | 'plate';

const RULES: [Kind, RegExp][] = [
  ['egg', /\b(egg|eggs|anda|omelette|bhurji)\b/i],
  ['tea', /\b(chai|tea|kahwa|kehwa|coffee|kahva)\b/i],
  ['milk', /\b(milk|doodh|curd|dahi|yogurt|yoghurt|lassi|chaas|buttermilk|cream)\b/i],
  ['cheese', /\b(paneer|cheese|feta|parmesan|mozzarella|kaladi|chaman)\b/i],
  ['fish', /\b(fish|salmon|tuna|rohu|catla|hilsa|sea bass|sea bream|hammour)\b/i],
  ['chicken', /\b(chicken|poultry)\b/i],
  ['meat', /\b(mutton|lamb|beef|pork|meat|keema|rogan|harissa)\b/i],
  ['avocado', /\b(avocado|guacamole)\b/i],
  ['banana', /\b(banana|kela|plantain)\b/i],
  ['apple', /\b(apple|seb|fruit|mango|aam|orange|santra|papaya|pear|peach|plum)\b/i],
  ['berries', /\b(berr|grapes|angoor|pomegranate|anar|dates|khajoor)\b/i],
  ['lemon', /\b(lemon|nimbu|lime|citrus)\b/i],
  ['tomato', /\b(tomato|tamatar|tomatillo)\b/i],
  ['garlic', /\b(garlic|lehsun|ginger|adrak|onion|pyaaz)\b/i],
  ['corn', /\b(corn|makki|tortilla)\b/i],
  ['coconut', /\b(coconut|nariyal)\b/i],
  ['nuts', /\b(nut|nuts|almond|badam|walnut|akhrot|peanut|groundnut|seed|seeds|til|sesame)\b/i],
  ['oil', /\b(oil|ghee|butter|makhan|olive)\b/i],
  ['water', /\b(water|paani|filter)\b/i],
  ['spice', /\b(spice|masala|chilli|chili|mirch|turmeric|haldi|cumin|jeera|coriander powder|garam|mustard seed|hing|cardamom|elaichi)\b/i],
  ['noodles', /\b(noodle|pasta|spaghetti|ramen|maggi|chowmein|skyu)\b/i],
  ['rice', /\b(rice|chawal|biryani|pulao|poha|khichdi|idli|dosa)\b/i],
  ['beans', /\b(dal|daal|lentil|chana|chickpea|rajma|beans|bean|moong|masoor|urad|toor|arhar|besan|sprout|tofu|edamame|hummus|tahini)\b/i],
  ['bread', /\b(bread|roti|paratha|naan|atta|kulcha|girda|lavasa|tsot|sheermal|toast|chilla|cheela|pancake|tortillas)\b/i],
  ['wheat', /\b(wheat|flour|maida|oats|oat|suji|semolina|rava|quinoa|millet|bajra|jowar|ragi|barley|dalia|protein powder)\b/i],
  ['veg', /\b(vegetable|veg|broccoli|spinach|palak|saag|haak|haakh|capsicum|cauliflower|gobi|cabbage|carrot|gajar|potato|aloo|peas|matar|bhindi|okra|lauki|karela|methi|fenugreek|nadru|lotus|mushroom|cucumber|kheera|brinjal|baingan|pumpkin|kaddu|greens|salad|sabzi)\b/i],
  ['leaf', /\b(leaf|leaves|herb|herbs|mint|pudina|coriander|cilantro|dhaniya|basil|parsley|curry leaves|nori)\b/i],
  ['jar', /\b(jar|pickle|achaar|jam|sauce|soy|vinegar|honey|shahad)\b/i],
  ['bowl', /\b(oats|porridge|soup|stew|curry|katori|bowl|upma|halwa|kheer)\b/i],
];

export function foodKind(text: string): Kind {
  const clean = stripLeadingEmoji(text);
  for (const [kind, re] of RULES) if (re.test(clean)) return kind;
  return 'plate';
}

/* Specific renders win over the kind fallback. */
const IMAGE_RULES: [FoodImageName, RegExp][] = [
  ['nun-chai', /\b(nun chai|noon chai|pink tea|salt tea)\b/i],
  ['masala-chai', /\b(masala chai|masala tea)\b/i],
  ['kahwa', /\b(kahwa|kehwa|kahva)\b/i],
  ['herbal-tea', /\b(herbal tea|chamomile|mint tea)\b/i],
  ['matcha', /\bmatcha\b/i],
  ['green-tea', /\bgreen tea\b/i],
  ['coconut-water', /\b(coconut water|nariyal pani)\b/i],
  ['infused-water', /\b(infused water|lemon water|detox water|cucumber water)\b/i],
  ['coffee', /\b(coffee|espresso|cappuccino|latte)\b/i],
  ['butter', /\b(butter|makhan)\b/i],
  ['chaas', /\b(chaas|buttermilk)\b/i],
  ['lassi', /\blassi\b/i],
  ['ayran', /\b(ayran|doogh)\b/i],
  ['yogurt', /\b(yogurt|yoghurt|curd|dahi)\b/i],
  ['almonds', /\b(almonds?|badam)\b/i],
  ['walnuts', /\b(walnuts?|akhrot)\b/i],
  ['carrot', /\b(carrot|gajar)\b/i],
  ['potato', /\b(potato|aloo)\b/i],
  ['onion', /\b(onion|pyaaz)\b/i],
  ['chili', /\b(chilli|chili|mirch)\b/i],
  ['honey', /\b(honey|shahad)\b/i],
  ['paneer', /\b(paneer|kaladi|chaman)\b/i],
  ['dal', /\b(dal|daal|lentil|moong|masoor|urad|toor|arhar)\b/i],
];

const KIND_IMAGE: Record<Kind, FoodImageName> = {
  egg: 'eggs', milk: 'milk', bowl: 'dal', nuts: 'almonds',
  oil: 'olive-oil', garlic: 'onion', tomato: 'tomato', veg: 'greens',
  banana: 'banana', apple: 'apple', berries: 'apple', water: 'infused-water',
  spice: 'chili', bread: 'bread', cheese: 'paneer', beans: 'dal',
  rice: 'rice', coconut: 'coconut-water', leaf: 'greens', fish: 'fish',
  wheat: 'bread', lemon: 'apple', meat: 'chicken', chicken: 'chicken',
  jar: 'honey', noodles: 'dal', corn: 'banana', avocado: 'greens',
  tea: 'green-tea', plate: 'rice',
};

export function foodImage(label: string): FoodImageName {
  const clean = stripLeadingEmoji(label);
  for (const [img, re] of IMAGE_RULES) if (re.test(clean)) return img;
  return KIND_IMAGE[foodKind(clean)];
}

export function FoodIcon({ label, size = 22 }: { label: string; size?: number }) {
  const img = foodImage(label);
  const inner = Math.round(size * 0.92);
  const [loaded, setLoaded] = useState<{ img: FoodImageName; uri: string } | null>(null);
  const src = cachedFoodImage(img) ?? (loaded?.img === img ? loaded.uri : undefined);

  useEffect(() => {
    if (cachedFoodImage(img)) return;
    let live = true;
    loadFoodImage(img)
      .then((uri) => {
        if (live) setLoaded({ img, uri });
      })
      .catch(() => {
        /* well stays empty, label text beside it still reads */
      });
    return () => {
      live = false;
    };
  }, [img]);

  return (
    <span className="food-icon-well" style={{ width: size, height: size }}>
      {src ? (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          src={src}
          alt={stripLeadingEmoji(label)}
          width={inner}
          height={inner}
          loading="lazy"
          decoding="async"
          draggable={false}
        />
      ) : null}
    </span>
  );
}
