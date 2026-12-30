'use client';

import * as React from 'react';

/* One procedural food visual system: every item drawn from the
   same rounded forms, top-left light, gradient shading, specular
   highlight and soft ground shadow. No downloads, no emoji —
   scalable, tiny, and consistent in light and dark glass. */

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

/* Palette per kind: [light, mid, deep] under one top-left light. */
const PALETTE: Record<Kind, [string, string, string]> = {
  egg: ['#fff6e3', '#f6d488', '#e8a83e'],
  milk: ['#ffffff', '#dcefe4', '#a9cbb8'],
  bowl: ['#f3e2c2', '#dfae72', '#b97e3e'],
  nuts: ['#e8c39a', '#c98f5a', '#96603a'],
  oil: ['#f6e7a8', '#e3c84f', '#b8931f'],
  garlic: ['#fdf6ea', '#e9dcc2', '#c4ab7d'],
  tomato: ['#ffb59d', '#f2664a', '#c23a22'],
  veg: ['#b9e8c3', '#57b877', '#2f7d4a'],
  banana: ['#fff3b0', '#f2d24b', '#d9a91f'],
  apple: ['#ffb59d', '#ef6a4a', '#bf3a24'],
  berries: ['#c9b8f2', '#8a6fd6', '#5b439e'],
  water: ['#c4ecff', '#6fc3e8', '#2f86b8'],
  spice: ['#ffc59d', '#ef8a4a', '#bf5424'],
  bread: ['#f6dfae', '#e0aa5e', '#b57a34'],
  cheese: ['#fff0bd', '#f2cf6b', '#d9a52e'],
  beans: ['#e8c39a', '#c47f4a', '#8f5527'],
  rice: ['#ffffff', '#f0ead8', '#cfc2a0'],
  coconut: ['#f3e6d4', '#c9a87c', '#8a6a45'],
  leaf: ['#c4f0cd', '#63c47e', '#33854e'],
  fish: ['#c4ecff', '#6fb6d6', '#35779e'],
  wheat: ['#f6e2ae', '#dfb45e', '#b07f2e'],
  lemon: ['#fff6b0', '#f2dd4b', '#d9b91f'],
  meat: ['#ffb59d', '#d96a55', '#9e3a2a'],
  chicken: ['#ffe0bd', '#eda95e', '#c47a34'],
  jar: ['#ffd9a8', '#eda95e', '#b86a2e'],
  noodles: ['#fff0bd', '#f2cf6b', '#c99a2e'],
  corn: ['#fff3b0', '#f2d24b', '#d9a91f'],
  avocado: ['#d9f2b2', '#8ac45e', '#4a7d33'],
  tea: ['#ffd9c4', '#e89a7c', '#b85f3e'],
  plate: ['#e6f2e9', '#b9d6c2', '#7fae90'],
};

function Shape({ kind, g }: { kind: Kind; g: string }) {
  const fill = `url(#${g})`;
  switch (kind) {
    case 'egg':
      return (<><ellipse cx="12" cy="13" rx="6.4" ry="7.6" fill={fill} /><circle cx="12" cy="14.5" r="3.1" fill="#f2a93b" /></>);
    case 'milk':
      return (<><path d="M9 3h6l1 4v13a1.5 1.5 0 0 1-1.5 1.5h-5A1.5 1.5 0 0 1 8 20V7Z" fill={fill} /><path d="M8 11h8v9a1.5 1.5 0 0 1-1.5 1.5h-5A1.5 1.5 0 0 1 8 20Z" fill="#ffffff" opacity=".55" /></>);
    case 'banana':
      return <path d="M4 5c1 9 7 14.5 16 15-1.5 1.6-4 2.4-6.6 2C7.5 21.2 3.6 14.5 4 5Z" fill={fill} />;
    case 'apple':
      return (<><path d="M12 8c1.8-2.2 6-2.4 7.8.4 1.9 3 .4 8.4-2.8 11.2-1.4 1.2-3 .8-5 .8s-3.6.4-5-.8C3.8 16.8 2.3 11.4 4.2 8.4 6 5.6 10.2 5.8 12 8Z" fill={fill} /><path d="M12 8c0-2.4 1.2-4 3.4-4.6-.2 2.4-1.4 4-3.4 4.6Z" fill="#57b877" /></>);
    case 'tomato':
      return (<><circle cx="12" cy="14" r="7.4" fill={fill} /><path d="M12 7c-.6-2 .4-3.6 2.4-4.4.2 2-.8 3.6-2.4 4.4Zm0 0c-2.2-1-4.6-.6-6.4.8 1.8 1.2 4.2 1 6.4-.8Zm0 0c2.2-1 4.6-.6 6.4.8-1.8 1.2-4.2 1-6.4-.8Z" fill="#3f9e5f" /></>);
    case 'lemon':
      return <ellipse cx="12" cy="13" rx="8.2" ry="6" transform="rotate(-24 12 13)" fill={fill} />;
    case 'avocado':
      return (<><path d="M12 2.8c4.8 0 7.6 5.2 7.6 10.4 0 4.6-3.2 8-7.6 8s-7.6-3.4-7.6-8C4.4 8 7.2 2.8 12 2.8Z" fill="#4a7d33" /><path d="M12 5.4c3.6 0 5.8 4.2 5.8 8.2 0 3.8-2.5 6.6-5.8 6.6s-5.8-2.8-5.8-6.6c0-4 2.2-8.2 5.8-8.2Z" fill={fill} /><circle cx="12" cy="15.4" r="2.7" fill="#8a5a33" /></>);
    case 'fish':
      return (<><path d="M3 12c3.4-4.4 8-6.6 12.4-5.4L21 3.8v16.4l-5.6-2.8C11 18.6 6.4 16.4 3 12Z" fill={fill} /><circle cx="8" cy="11" r="1.3" fill="#173324" /></>);
    case 'chicken':
      return (<><ellipse cx="11" cy="11" rx="7" ry="6.2" transform="rotate(-28 11 11)" fill={fill} /><path d="m15.6 15.4 3.2 3.2M18.8 15.8a2 2 0 1 1 2.4 2.4 2 2 0 0 1-2.4-2.4Z" stroke="#f3e6d4" strokeWidth="2.4" strokeLinecap="round" fill="none" /></>);
    case 'meat':
      return (<><path d="M5 15c-2-4.6 1.4-10 6.6-11.4C16.8 2.2 21 5 21 9.4c0 5-4.6 9-9.6 9.4C8.6 19 6 17.4 5 15Z" fill={fill} /><ellipse cx="13.4" cy="11" rx="3.4" ry="2.6" fill="#f6d9c9" opacity=".8" /></>);
    case 'cheese':
      return (<><path d="M3 16.5 20.4 7a1.6 1.6 0 0 1 2.3 1.4l-.8 9A1.8 1.8 0 0 1 20.1 19H4.6A1.8 1.8 0 0 1 3 16.5Z" fill={fill} /><circle cx="9" cy="14.6" r="1.7" fill="#d9a52e" opacity=".65" /><circle cx="16" cy="12.4" r="1.2" fill="#d9a52e" opacity=".65" /></>);
    case 'bread':
      return (<><ellipse cx="12" cy="13.4" rx="8.6" ry="6.2" fill={fill} /><path d="M7.5 10.4c1.4-1 3-1 4.4 0M12.4 9.8c1.4-1 3-1 4.4 0" stroke="#b57a34" strokeWidth="1.7" strokeLinecap="round" fill="none" opacity=".7" /></>);
    case 'rice':
      return (<><path d="M4 13h16a8 6.4 0 0 1-16 0Z" fill="#7fae90" /><path d="M6.4 12.6c.8-3.4 3-5.2 5.6-5.2s4.8 1.8 5.6 5.2Z" fill={fill} /><circle cx="10" cy="9.6" r=".8" fill="#e3d9bd" /><circle cx="13.6" cy="10.4" r=".8" fill="#e3d9bd" /></>);
    case 'bowl':
      return (<><path d="M3.6 11.4h16.8a8.4 6.8 0 0 1-16.8 0Z" fill={fill} /><ellipse cx="12" cy="11.4" rx="8.4" ry="2" fill="#fff6e3" opacity=".8" /><path d="M8.4 8.2c1-1.6 2.6-2.2 4.4-1.8M12.8 7.4c1.4-.8 3-.6 4.2.4" stroke="#b97e3e" strokeWidth="1.7" strokeLinecap="round" fill="none" /></>);
    case 'noodles':
      return (<><path d="M3.6 12.4h16.8a8.4 6.8 0 0 1-16.8 0Z" fill="#7fae90" /><path d="M6 11.6c1.6-2.4 4-3.4 6-2.6 2 .8 4.4-.2 6-2.6M7.4 9.4c1.4-2 3.4-2.8 5.2-2 1.8.8 3.8 0 5.2-2" stroke={fill} strokeWidth="2.2" strokeLinecap="round" fill="none" /></>);
    case 'tea':
      return (<><path d="M4 9h13v6a5.4 5.4 0 0 1-5.4 5.4h-2.2A5.4 5.4 0 0 1 4 15Z" fill={fill} /><path d="M17 10.4h1.2a3.2 3.2 0 0 1 0 6.4H17" stroke={fill} strokeWidth="2.2" fill="none" /><path d="M8 6.2c0-1.4 1-1.8 1-3.2M12.4 6.2c0-1.4 1-1.8 1-3.2" stroke="#b85f3e" strokeWidth="1.7" strokeLinecap="round" fill="none" opacity=".75" /></>);
    case 'water':
      return <path d="M12 3c3.6 4.6 6.4 8.2 6.4 11.6a6.4 6.4 0 1 1-12.8 0C5.6 11.2 8.4 7.6 12 3Z" fill={fill} />;
    case 'oil':
      return (<><path d="M10 2.8h4v3.4l2.2 3v10.3A1.8 1.8 0 0 1 14.4 21.3H9.6A1.8 1.8 0 0 1 7.8 19.5V9.2l2.2-3Z" fill={fill} /><path d="M7.8 13.4h8.4v6.1a1.8 1.8 0 0 1-1.8 1.8H9.6a1.8 1.8 0 0 1-1.8-1.8Z" fill="#fff6d8" opacity=".6" /></>);
    case 'jar':
      return (<><rect x="6" y="6.4" width="12" height="14" rx="2.6" fill={fill} /><rect x="7" y="3" width="10" height="3.2" rx="1.4" fill="#8a6a45" /><ellipse cx="12" cy="14" rx="3.4" ry="2.6" fill="#fff6e3" opacity=".75" /></>);
    case 'spice':
      return (<><path d="M5 20.4c-.6-6.4 3-12.4 9.6-15.6 2.6-1.2 4.8-1 5.8.2-1 1-2.6 1.4-4.6 1.2C11 8.8 7.6 13.4 8.4 19.6c.2 1.4-2.8 2.2-3.4.8Z" fill={fill} /><path d="M15.4 5.6c.4-1.8 1.8-3 3.8-3.4-.4 1.8-1.8 3-3.8 3.4Z" fill="#3f9e5f" /></>);
    case 'garlic':
      return (<><path d="M12 3.4c1 3 5.8 5.6 5.8 10.6a5.8 5.8 0 1 1-11.6 0C6.2 9 11 6.4 12 3.4Z" fill={fill} /><path d="M12 8.4v10M8.8 10.4c-.6 2.6-.4 5.4.6 7.8M15.2 10.4c.6 2.6.4 5.4-.6 7.8" stroke="#c4ab7d" strokeWidth="1.4" fill="none" opacity=".8" /></>);
    case 'veg':
      return (<><path d="M12 21c-4.8-.6-7.6-3.6-7.4-8 .2-4 3-6.8 7.4-6.8s7.2 2.8 7.4 6.8c.2 4.4-2.6 7.4-7.4 8Z" fill={fill} /><path d="M12 6.2c0-2 .8-3.4 2.6-4.4.4 2-.6 3.6-2.6 4.4Zm0 0C10.6 4.6 8.8 4 6.8 4.6c.8 1.8 2.6 2.6 5.2 1.6Z" fill="#2f7d4a" /><path d="M12 9v10" stroke="#2f7d4a" strokeWidth="1.6" opacity=".65" /></>);
    case 'leaf':
      return <path d="M5 19C4.4 10.6 9.4 4.6 19.4 3.6c.4 10-4.6 15.6-13 15.8-.6 0-1.2-.2-1.4-.4Zm0 0c2.4-5.4 6-9.4 10.6-12" fill={fill} stroke="#33854e" strokeWidth="1.4" />;
    case 'berries':
      return (<><circle cx="9" cy="14.6" r="4.6" fill={fill} /><circle cx="15.4" cy="11.8" r="4" fill={fill} opacity=".88" /><circle cx="14.8" cy="17.4" r="3.6" fill={fill} opacity=".76" /><path d="M13.4 7.6c.2-2 1.4-3.4 3.4-4 .2 2-.8 3.6-3.4 4Z" fill="#57b877" /></>);
    case 'nuts':
      return (<><ellipse cx="9.4" cy="13.6" rx="4.6" ry="6" transform="rotate(-18 9.4 13.6)" fill={fill} /><ellipse cx="15.8" cy="15.2" rx="3.8" ry="5" transform="rotate(20 15.8 15.2)" fill={fill} opacity=".85" /></>);
    case 'beans':
      return (<><ellipse cx="9.6" cy="12" rx="4.4" ry="6.4" transform="rotate(-22 9.6 12)" fill={fill} /><ellipse cx="15.6" cy="14.6" rx="3.8" ry="5.4" transform="rotate(24 15.6 14.6)" fill={fill} opacity=".85" /><path d="M8 8.4c1.8 1.8 2.4 4.4 1.6 7" stroke="#8f5527" strokeWidth="1.5" fill="none" opacity=".7" /></>);
    case 'coconut':
      return (<><path d="M4.4 10.6h15.2a7.6 7.6 0 0 1-15.2 0Z" fill={fill} /><ellipse cx="12" cy="10.6" rx="7.6" ry="2.2" fill="#fffaf0" /><ellipse cx="12" cy="10.6" rx="5" ry="1.4" fill="#e9dcc2" /></>);
    case 'wheat':
      return (<><path d="M12 21.4V9" stroke="#b07f2e" strokeWidth="2" strokeLinecap="round" /><path d="M12 9C9.4 9 7.6 7.2 7.4 4.4 10 4.6 11.8 6.4 12 9Zm0 0c2.6 0 4.4-1.8 4.6-4.6C14 4.6 12.2 6.4 12 9Zm0 5c-2.6 0-4.4-1.8-4.6-4.6 2.6.2 4.4 2 4.6 4.6Zm0 0c2.6 0 4.4-1.8 4.6-4.6-2.6.2-4.4 2-4.6 4.6Z" fill={fill} /></>);
    case 'corn':
      return (<><rect x="8.6" y="3.4" width="6.8" height="14.4" rx="3.4" fill={fill} /><path d="M8.6 15.6C6 17 4.6 19 4.4 21.4c2.8-.4 5-2 6.2-4.4M15.4 15.6c2.6 1.4 4 3.4 4.2 5.8-2.8-.4-5-2-6.2-4.4" fill="#57b877" /><path d="M10.8 5.4v10M13.2 5.4v10" stroke="#d9a91f" strokeWidth="1.3" opacity=".7" /></>);
    default:
      return (<><circle cx="12" cy="12.6" r="8.4" fill={fill} /><circle cx="12" cy="12.6" r="5.2" fill="#ffffff" opacity=".55" /><circle cx="12" cy="12.6" r="2.6" fill={fill} /></>);
  }
}

export function FoodIcon({ label, size = 22 }: { label: string; size?: number }) {
  const kind = foodKind(label);
  const [light, mid, deep] = PALETTE[kind];
  const raw = React.useId().replace(/[^a-zA-Z0-9]/g, '');
  const g = `food-${kind}-${raw}`;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" style={{ flexShrink: 0, display: 'block' }}>
      <defs>
        <linearGradient id={g} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={light} />
          <stop offset="52%" stopColor={mid} />
          <stop offset="100%" stopColor={deep} />
        </linearGradient>
      </defs>
      <ellipse cx="12" cy="21.6" rx="6.8" ry="1.5" fill="#173324" opacity=".16" />
      <Shape kind={kind} g={g} />
      <ellipse cx="8.6" cy="7.4" rx="3.4" ry="2" transform="rotate(-28 8.6 7.4)" fill="#ffffff" opacity=".38" />
    </svg>
  );
}
