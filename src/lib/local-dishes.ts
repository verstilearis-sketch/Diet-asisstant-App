// Local J&K additions (Dec 30, 2026, Salik-approved): bakery breakfasts,
// Jammu, Ladakh, street/snack, veg high-protein and seasonal dishes to
// balance the Kashmir pool (breakfast/snack were thin). Nutrition is
// estimated per serving, same basis as the curated pool. Names carry
// pattern keywords so dataset/template recipes resolve instantly.
import type { FoodItem } from './ai-engine';

export const LOCAL_DISHES: Partial<Record<'breakfast' | 'lunch' | 'dinner' | 'snack', FoodItem[]>> = {
  breakfast: [
    { name: 'Noon Chai & Tsot', emoji: '🫓', cal: 330, protein: 9, carbs: 52, fat: 9, prepTime: '10 min', description: 'Kashmiri bakery — Pink salt tea with milk, tandoori tsot bread · Contains: Dairy, Gluten', tags: ['vegetarian'] },
    { name: 'Kehwa & Girda', emoji: '🫓', cal: 320, protein: 8, carbs: 50, fat: 8, prepTime: '10 min', description: 'Kashmiri bakery — Saffron kehwa with almonds, girda bread · Contains: Dairy, Gluten, Nuts', tags: ['vegetarian'] },
    { name: 'Lavasa & Noon Chai', emoji: '🫓', cal: 360, protein: 11, carbs: 58, fat: 9, prepTime: '10 min', description: 'Kashmiri bakery — Thin lavasa flatbread, pink noon chai · Contains: Dairy, Gluten', tags: ['vegetarian'] },
    { name: 'Kaladi Kulcha & Chutney (Jammu)', emoji: '🧀', cal: 480, protein: 20, carbs: 48, fat: 22, prepTime: '15 min', description: 'Jammu street — Seared kaladi cheese in kulcha with chutney · Contains: Dairy, Gluten', tags: ['vegetarian', 'high-protein'] },
    { name: 'Butter Tea & Tingmo (Ladakh)', emoji: '🍵', cal: 380, protein: 9, carbs: 55, fat: 14, prepTime: '20 min', description: 'Ladakhi — Salted butter tea, steamed tingmo buns · Contains: Dairy, Gluten', tags: ['vegetarian'] },
    { name: 'Skyu Breakfast Bowl (Ladakh)', emoji: '🍲', cal: 420, protein: 16, carbs: 58, fat: 13, prepTime: '35 min', description: 'Ladakhi — Wheat pasta thumbprints, vegetables, butter broth · Contains: Dairy, Gluten', tags: ['vegetarian'] },
    { name: 'Harissa & Girda', emoji: '🥣', cal: 540, protein: 30, carbs: 48, fat: 24, prepTime: '20 min', description: 'Kashmiri winter — Slow mutton-rice harissa, girda for dipping · Contains: Dairy, Gluten', tags: ['high-protein'] },
    { name: 'Anda Bhurji & Lavasa', emoji: '🍳', cal: 390, protein: 21, carbs: 38, fat: 17, prepTime: '15 min', description: 'Kashmiri home — Spiced scrambled eggs, lavasa bread · Contains: Egg, Gluten', tags: ['high-protein'] },
    { name: 'Chaman Bhurji & Tsot', emoji: '🧀', cal: 430, protein: 22, carbs: 40, fat: 20, prepTime: '20 min', description: 'Kashmiri — Crumbled paneer bhurji, tsot bread · Contains: Dairy, Gluten', tags: ['vegetarian', 'high-protein'] },
    { name: 'Rajma & Girda Breakfast', emoji: '🍲', cal: 450, protein: 18, carbs: 62, fat: 13, prepTime: '25 min', description: 'Jammu — Spiced rajma curry, girda bread · Contains: Gluten', tags: ['vegetarian', 'vegan', 'high-protein'] },
    { name: 'Nadru Monje & Kehwa', emoji: '🍵', cal: 340, protein: 7, carbs: 44, fat: 15, prepTime: '20 min', description: 'Kashmiri street — Lotus stem fritters, saffron kehwa · Contains: Gluten, Nuts', tags: ['vegetarian'] },
    { name: 'Doodh & Sheermal', emoji: '🥛', cal: 400, protein: 12, carbs: 58, fat: 13, prepTime: '10 min', description: 'Kashmiri bakery — Warm milk, saffron sheermal bread · Contains: Dairy, Gluten', tags: ['vegetarian'] },
    { name: 'Kashmiri Oats & Walnut Porridge', emoji: '🥣', cal: 370, protein: 13, carbs: 50, fat: 14, prepTime: '12 min', description: 'Kashmiri — Oats, milk, Kashmiri walnuts, honey · Contains: Dairy, Nuts', tags: ['vegetarian'] },
    { name: 'Haak & Girda Breakfast', emoji: '🥬', cal: 350, protein: 12, carbs: 48, fat: 11, prepTime: '20 min', description: 'Kashmiri — Collard greens haak, girda bread · Contains: Gluten', tags: ['vegetarian', 'vegan'] },
    { name: 'Thukpa Breakfast (Ladakh)', emoji: '🍜', cal: 430, protein: 20, carbs: 55, fat: 14, prepTime: '30 min', description: 'Ladakhi — Noodle soup, vegetables, egg · Contains: Egg, Gluten', tags: ['high-protein'] },
    { name: 'Ambal & Babru (Jammu)', emoji: '🍲', cal: 460, protein: 12, carbs: 64, fat: 17, prepTime: '30 min', description: 'Dogri — Tangy pumpkin ambal, urad babru bread · Contains: Gluten', tags: ['vegetarian', 'vegan'] },
    { name: 'Sattu & Noon Chai', emoji: '🥤', cal: 350, protein: 16, carbs: 45, fat: 11, prepTime: '10 min', description: 'Jammu — Roasted gram sattu drink, noon chai · Contains: Dairy', tags: ['vegetarian', 'gluten-free', 'high-protein'] },
    { name: 'Kashmiri Apple Walnut Salad Bowl', emoji: '🥗', cal: 300, protein: 8, carbs: 36, fat: 15, prepTime: '10 min', description: 'Kashmiri — Apple, walnuts, curd, honey · Contains: Dairy, Nuts', tags: ['vegetarian', 'gluten-free'] },
    { name: 'Mokthuk Soup (Ladakh)', emoji: '🍲', cal: 400, protein: 22, carbs: 42, fat: 15, prepTime: '35 min', description: 'Ladakhi — Dumpling soup, vegetables, broth · Contains: Gluten', tags: ['high-protein'] },
    { name: 'Tsot & Chaman Kaliya', emoji: '🧀', cal: 470, protein: 21, carbs: 46, fat: 22, prepTime: '25 min', description: 'Kashmiri — Tsot bread, yellow paneer chaman kaliya · Contains: Dairy, Gluten', tags: ['vegetarian', 'high-protein'] },
  ],
  lunch: [
    { name: 'Jammu Rajma Chawal & Anardana Chutney', emoji: '🍛', cal: 620, protein: 24, carbs: 88, fat: 18, prepTime: '45 min', description: 'Jammu — Bhaderwahi rajma, rice, pomegranate chutney', tags: ['vegetarian', 'vegan', 'gluten-free', 'high-protein'] },
    { name: 'Ladakhi Thukpa & Tingmo', emoji: '🍜', cal: 600, protein: 28, carbs: 78, fat: 18, prepTime: '40 min', description: 'Ladakhi — Chicken noodle thukpa, steamed tingmo · Contains: Gluten', tags: ['high-protein'] },
    { name: 'Skyu & Butter Tea Lunch (Ladakh)', emoji: '🍲', cal: 580, protein: 20, carbs: 76, fat: 20, prepTime: '40 min', description: 'Ladakhi — Vegetable skyu pasta, butter tea · Contains: Dairy, Gluten', tags: ['vegetarian'] },
    { name: 'Kaladi & Rajma Plate (Jammu)', emoji: '🧀', cal: 640, protein: 30, carbs: 70, fat: 26, prepTime: '30 min', description: 'Jammu — Seared kaladi, rajma curry, rice · Contains: Dairy', tags: ['vegetarian', 'gluten-free', 'high-protein'] },
    { name: 'Chaman Kaliya & Rice', emoji: '🍛', cal: 600, protein: 26, carbs: 68, fat: 24, prepTime: '35 min', description: 'Kashmiri — Yellow paneer kaliya, steamed rice · Contains: Dairy', tags: ['vegetarian', 'gluten-free', 'high-protein'] },
    { name: 'Haak, Rajma & Rice', emoji: '🍛', cal: 590, protein: 22, carbs: 84, fat: 16, prepTime: '40 min', description: 'Kashmiri — Haak greens, rajma, rice', tags: ['vegetarian', 'vegan', 'gluten-free', 'high-protein'] },
    { name: 'Nadru Yakhni Rice Bowl', emoji: '🍛', cal: 560, protein: 14, carbs: 72, fat: 23, prepTime: '40 min', description: 'Kashmiri — Lotus stem in yogurt yakhni, rice · Contains: Dairy', tags: ['vegetarian', 'gluten-free'] },
    { name: 'Tujj Seekh & Girda Plate', emoji: '🍢', cal: 620, protein: 36, carbs: 52, fat: 27, prepTime: '30 min', description: 'Kashmiri street — Charcoal seekh kebab, girda, chutney · Contains: Gluten', tags: ['high-protein'] },
    { name: 'Ambal, Babru & Salad (Jammu)', emoji: '🍲', cal: 580, protein: 16, carbs: 78, fat: 22, prepTime: '35 min', description: 'Dogri — Pumpkin ambal, babru, onion salad · Contains: Gluten', tags: ['vegetarian', 'vegan'] },
    { name: 'Wopal Haakh & Rice', emoji: '🍛', cal: 540, protein: 15, carbs: 76, fat: 18, prepTime: '35 min', description: 'Kashmiri — Kohlrabi greens wopal haakh, rice', tags: ['vegetarian', 'vegan', 'gluten-free'] },
    { name: 'Soya Yakhni & Rice', emoji: '🍛', cal: 580, protein: 30, carbs: 66, fat: 21, prepTime: '35 min', description: 'Kashmiri — Soya chunks in yogurt yakhni, rice · Contains: Dairy, Soy', tags: ['vegetarian', 'gluten-free', 'high-protein'] },
    { name: 'Monje Haakh & Rajma Rice', emoji: '🍛', cal: 600, protein: 23, carbs: 82, fat: 19, prepTime: '40 min', description: 'Kashmiri — Kohlrabi monje haakh, rajma rice', tags: ['vegetarian', 'vegan', 'gluten-free', 'high-protein'] },
  ],
  dinner: [
    { name: 'Rista & Rice Dinner', emoji: '🍛', cal: 640, protein: 36, carbs: 62, fat: 27, prepTime: '50 min', description: 'Kashmiri Wazwan — Mutton meatballs in red gravy, rice', tags: ['gluten-free', 'high-protein'] },
    { name: 'Gushtaba & Girda Dinner', emoji: '🍲', cal: 620, protein: 34, carbs: 50, fat: 30, prepTime: '50 min', description: 'Kashmiri Wazwan — Velvet meatballs in yogurt sauce, girda · Contains: Dairy, Gluten', tags: ['high-protein'] },
    { name: 'Tabak Maaz & Haak Dinner', emoji: '🍖', cal: 660, protein: 38, carbs: 34, fat: 41, prepTime: '45 min', description: 'Kashmiri Wazwan — Fried lamb ribs, haak greens', tags: ['gluten-free', 'high-protein'] },
    { name: 'Ladakhi Mokthuk Dinner', emoji: '🍲', cal: 560, protein: 30, carbs: 58, fat: 21, prepTime: '40 min', description: 'Ladakhi — Dumplings in rich broth, vegetables · Contains: Gluten', tags: ['high-protein'] },
    { name: 'Jammu Khatta Meat & Rice', emoji: '🍛', cal: 640, protein: 36, carbs: 64, fat: 25, prepTime: '55 min', description: 'Dogri — Tangy anardana mutton curry, rice', tags: ['gluten-free', 'high-protein'] },
    { name: 'Chaman Tikka & Lavasa Dinner', emoji: '🍢', cal: 580, protein: 30, carbs: 52, fat: 26, prepTime: '30 min', description: 'Kashmiri — Grilled paneer tikka, lavasa, chutney · Contains: Dairy, Gluten', tags: ['vegetarian', 'high-protein'] },
    { name: 'Dum Aloo & Girda Dinner', emoji: '🥔', cal: 560, protein: 14, carbs: 68, fat: 25, prepTime: '40 min', description: 'Kashmiri — Baby potatoes in yogurt gravy, girda · Contains: Dairy, Gluten', tags: ['vegetarian'] },
    { name: 'Rajma Gogji & Rice Dinner', emoji: '🍛', cal: 590, protein: 22, carbs: 82, fat: 18, prepTime: '45 min', description: 'Kashmiri — Rajma with turnips gogji, rice', tags: ['vegetarian', 'vegan', 'gluten-free', 'high-protein'] },
    { name: 'Gaad Yakhni & Rice Dinner', emoji: '🐟', cal: 600, protein: 34, carbs: 62, fat: 23, prepTime: '40 min', description: 'Kashmiri — Fish in yogurt yakhni, rice · Contains: Dairy, Seafood', tags: ['gluten-free', 'high-protein'] },
    { name: 'Hokh Syun Sabzi & Rice', emoji: '🍛', cal: 540, protein: 16, carbs: 74, fat: 19, prepTime: '40 min', description: 'Kashmiri winter — Dried vegetables hokh syun, rice', tags: ['vegetarian', 'vegan', 'gluten-free'] },
    { name: 'Thukpa & Momos Dinner (Ladakh)', emoji: '🍜', cal: 620, protein: 28, carbs: 76, fat: 21, prepTime: '45 min', description: 'Ladakhi — Noodle thukpa, steamed momos · Contains: Gluten', tags: ['high-protein'] },
    { name: 'Soya Chaman Curry & Rice', emoji: '🍛', cal: 590, protein: 32, carbs: 64, fat: 22, prepTime: '35 min', description: 'Kashmiri — Soya and paneer curry, rice · Contains: Dairy, Soy', tags: ['vegetarian', 'gluten-free', 'high-protein'] },
  ],
  snack: [
    { name: 'Nadru Monje Snack', emoji: '🍟', cal: 260, protein: 5, carbs: 32, fat: 12, prepTime: '20 min', description: 'Kashmiri street — Crisp lotus stem fritters · Contains: Gluten', tags: ['vegetarian', 'vegan'] },
    { name: 'Tujj Seekh Snack', emoji: '🍢', cal: 300, protein: 24, carbs: 10, fat: 18, prepTime: '20 min', description: 'Kashmiri street — Charcoal seekh kebab, onion, lemon', tags: ['gluten-free', 'high-protein'] },
    { name: 'Kaladi Fry Snack (Jammu)', emoji: '🧀', cal: 320, protein: 18, carbs: 14, fat: 21, prepTime: '12 min', description: 'Jammu — Pan-seared kaladi cheese, chaat masala · Contains: Dairy', tags: ['vegetarian', 'gluten-free', 'high-protein'] },
    { name: 'Kehwa & Almonds Snack', emoji: '🍵', cal: 180, protein: 5, carbs: 16, fat: 11, prepTime: '10 min', description: 'Kashmiri — Saffron kehwa, almonds · Contains: Nuts', tags: ['vegetarian', 'gluten-free'] },
    { name: 'Noon Chai & Kulcha Snack', emoji: '🫓', cal: 300, protein: 9, carbs: 42, fat: 10, prepTime: '10 min', description: 'Kashmiri bakery — Noon chai, kulcha · Contains: Dairy, Gluten', tags: ['vegetarian'] },
    { name: 'Masala Tsot Snack', emoji: '🫓', cal: 280, protein: 8, carbs: 44, fat: 8, prepTime: '10 min', description: 'Kashmiri bakery — Spiced tsot, butter · Contains: Dairy, Gluten', tags: ['vegetarian'] },
    { name: 'Ladakhi Butter Tea Snack', emoji: '🍵', cal: 220, protein: 6, carbs: 18, fat: 14, prepTime: '15 min', description: 'Ladakhi — Salted butter tea, roasted barley · Contains: Dairy, Gluten', tags: ['vegetarian'] },
    { name: 'Momos & Chutney Snack (Ladakh)', emoji: '🥟', cal: 320, protein: 14, carbs: 42, fat: 11, prepTime: '25 min', description: 'Ladakhi — Steamed momos, spicy chutney · Contains: Gluten', tags: ['high-protein'] },
    { name: 'Chaman Tikka Snack', emoji: '🍢', cal: 300, protein: 20, carbs: 12, fat: 19, prepTime: '20 min', description: 'Kashmiri — Grilled paneer tikka · Contains: Dairy', tags: ['vegetarian', 'gluten-free', 'high-protein'] },
    { name: 'Rajma Chaat Bowl Snack', emoji: '🥗', cal: 290, protein: 14, carbs: 42, fat: 7, prepTime: '15 min', description: 'Jammu — Rajma chaat, onion, lemon, coriander', tags: ['vegetarian', 'vegan', 'gluten-free', 'high-protein'] },
    { name: 'Haak Soup Snack', emoji: '🍲', cal: 180, protein: 7, carbs: 20, fat: 8, prepTime: '20 min', description: 'Kashmiri — Light haak greens soup', tags: ['vegetarian', 'vegan', 'gluten-free'] },
    { name: 'Walnut Apple Salad Snack', emoji: '🍎', cal: 240, protein: 6, carbs: 26, fat: 13, prepTime: '5 min', description: 'Kashmiri — Apple slices, walnuts · Contains: Nuts', tags: ['vegetarian', 'vegan', 'gluten-free'] },
    { name: 'Sattu Drink Snack (Jammu)', emoji: '🥤', cal: 250, protein: 14, carbs: 34, fat: 6, prepTime: '5 min', description: 'Jammu — Sattu, lemon, roasted cumin', tags: ['vegetarian', 'vegan', 'gluten-free', 'high-protein'] },
    { name: 'Shufta Dessert Snack', emoji: '🍮', cal: 320, protein: 6, carbs: 44, fat: 14, prepTime: '25 min', description: 'Kashmiri — Dry fruit and paneer shufta · Contains: Dairy, Nuts', tags: ['vegetarian', 'gluten-free'] },
    { name: 'Kashmiri Fruit Chaat Snack', emoji: '🥗', cal: 200, protein: 4, carbs: 42, fat: 3, prepTime: '10 min', description: 'Kashmiri — Seasonal fruit, chaat masala, lemon', tags: ['vegetarian', 'vegan', 'gluten-free'] },
    { name: 'Egg Bhurji & Girda Snack', emoji: '🍳', cal: 330, protein: 19, carbs: 30, fat: 15, prepTime: '15 min', description: 'Kashmiri — Egg bhurji, girda · Contains: Egg, Gluten', tags: ['high-protein'] },
  ],
};

// Everyday Indian daily dishes (Dec 30, 2026, Salik-approved): generic
// home dishes that were missing (only regional-prefixed variants existed).
export const INDIAN_DAILY_DISHES: Record<string, Partial<Record<'breakfast' | 'lunch' | 'dinner' | 'snack', FoodItem[]>>> = {
  'north-india': {
    breakfast: [
      { name: 'Aloo Paratha & Curd', emoji: '🫓', cal: 480, protein: 13, carbs: 62, fat: 20, prepTime: '25 min', description: 'North Indian daily — Potato-stuffed paratha, curd · Contains: Dairy, Gluten', tags: ['vegetarian'] },
      { name: 'Moong Dal Cheela', emoji: '🥞', cal: 340, protein: 16, carbs: 42, fat: 11, prepTime: '20 min', description: 'North Indian daily — Moong dal pancakes, mint chutney', tags: ['vegetarian', 'vegan', 'gluten-free', 'high-protein'] },
      { name: 'Besan Cheela & Chutney', emoji: '🥞', cal: 330, protein: 14, carbs: 40, fat: 12, prepTime: '20 min', description: 'North Indian daily — Besan pancakes, onion, chutney', tags: ['vegetarian', 'vegan', 'gluten-free'] },
    ],
    lunch: [
      { name: 'Dal Makhani & Naan', emoji: '🍛', cal: 680, protein: 24, carbs: 76, fat: 30, prepTime: '50 min', description: 'North Indian daily — Black dal makhani, naan · Contains: Dairy, Gluten', tags: ['vegetarian', 'high-protein'] },
      { name: 'Rajma Chawal Bowl', emoji: '🍛', cal: 620, protein: 24, carbs: 88, fat: 17, prepTime: '45 min', description: 'North Indian daily — Rajma curry, steamed rice', tags: ['vegetarian', 'vegan', 'gluten-free', 'high-protein'] },
      { name: 'Chole Bhature Plate', emoji: '🍛', cal: 700, protein: 22, carbs: 86, fat: 29, prepTime: '45 min', description: 'North Indian daily — Amritsari chole, bhature, onion · Contains: Gluten', tags: ['vegetarian', 'vegan', 'high-protein'] },
      { name: 'Bhindi Masala & Dal Rice', emoji: '🍛', cal: 590, protein: 20, carbs: 76, fat: 21, prepTime: '40 min', description: 'North Indian daily — Bhindi masala, dal, rice', tags: ['vegetarian', 'vegan', 'gluten-free'] },
      { name: 'Aloo Gobi & Dal Roti', emoji: '🍛', cal: 570, protein: 19, carbs: 72, fat: 21, prepTime: '40 min', description: 'North Indian daily — Aloo gobi, dal, roti · Contains: Gluten', tags: ['vegetarian', 'vegan'] },
      { name: 'Matar Paneer & Rice', emoji: '🧀', cal: 620, protein: 27, carbs: 70, fat: 25, prepTime: '35 min', description: 'North Indian daily — Peas and paneer curry, rice · Contains: Dairy', tags: ['vegetarian', 'gluten-free', 'high-protein'] },
      { name: 'Butter Chicken & Naan', emoji: '🍛', cal: 720, protein: 40, carbs: 62, fat: 34, prepTime: '45 min', description: 'North Indian daily — Tomato-butter chicken, naan · Contains: Dairy, Gluten', tags: ['high-protein'] },
      { name: 'Chicken Curry & Rice', emoji: '🍛', cal: 650, protein: 42, carbs: 66, fat: 23, prepTime: '45 min', description: 'North Indian daily — Home-style chicken curry, rice', tags: ['gluten-free', 'high-protein'] },
      { name: 'Paneer Butter Masala & Naan', emoji: '🧀', cal: 700, protein: 30, carbs: 68, fat: 34, prepTime: '40 min', description: 'North Indian daily — Paneer in tomato-butter gravy, naan · Contains: Dairy, Gluten', tags: ['vegetarian', 'high-protein'] },
    ],
    dinner: [
      { name: 'Jeera Aloo, Dal & Roti', emoji: '🍛', cal: 560, protein: 19, carbs: 74, fat: 19, prepTime: '35 min', description: 'North Indian daily — Jeera aloo, dal, roti · Contains: Gluten', tags: ['vegetarian', 'vegan'] },
      { name: 'Mix Veg & Dal Rice', emoji: '🍛', cal: 580, protein: 20, carbs: 78, fat: 19, prepTime: '40 min', description: 'North Indian daily — Mixed vegetable sabzi, dal rice', tags: ['vegetarian', 'vegan', 'gluten-free'] },
      { name: 'Aloo Matar & Roti', emoji: '🍛', cal: 540, protein: 15, carbs: 70, fat: 21, prepTime: '35 min', description: 'North Indian daily — Potato peas curry, roti · Contains: Gluten', tags: ['vegetarian', 'vegan'] },
      { name: 'Lauki Sabzi & Dal Roti', emoji: '🍲', cal: 520, protein: 18, carbs: 66, fat: 18, prepTime: '35 min', description: 'North Indian daily — Bottle gourd sabzi, dal, roti · Contains: Gluten', tags: ['vegetarian', 'vegan'] },
      { name: 'Dal Baati Plate', emoji: '🍛', cal: 680, protein: 24, carbs: 84, fat: 26, prepTime: '60 min', description: 'Rajasthani daily — Baked baati, panchmel dal, ghee · Contains: Dairy, Gluten', tags: ['vegetarian', 'high-protein'] },
      { name: 'Gatte Ki Sabzi & Roti', emoji: '🍛', cal: 580, protein: 20, carbs: 68, fat: 24, prepTime: '45 min', description: 'Rajasthani daily — Besan gatte in curd gravy, roti · Contains: Dairy, Gluten', tags: ['vegetarian'] },
    ],
  },
  'south-india': {
    breakfast: [
      { name: 'Idli Sambar Plate', emoji: '🍽️', cal: 420, protein: 14, carbs: 68, fat: 10, prepTime: '25 min', description: 'South Indian daily — Idli, sambar, coconut chutney · Contains: Nuts', tags: ['vegetarian', 'vegan', 'gluten-free'] },
      { name: 'Masala Dosa & Sambar', emoji: '🥞', cal: 520, protein: 13, carbs: 72, fat: 20, prepTime: '30 min', description: 'South Indian daily — Crisp masala dosa, sambar, chutney', tags: ['vegetarian', 'vegan', 'gluten-free'] },
      { name: 'Rava Dosa & Chutney', emoji: '🥞', cal: 460, protein: 11, carbs: 64, fat: 18, prepTime: '25 min', description: 'South Indian daily — Rava dosa, coconut chutney · Contains: Gluten, Nuts', tags: ['vegetarian'] },
      { name: 'Set Dosa & Saagu', emoji: '🥞', cal: 480, protein: 12, carbs: 70, fat: 16, prepTime: '30 min', description: 'Karnataka daily — Soft set dosa, vegetable saagu', tags: ['vegetarian', 'vegan', 'gluten-free'] },
      { name: 'Pongal & Sambar', emoji: '🍚', cal: 500, protein: 15, carbs: 70, fat: 17, prepTime: '35 min', description: 'South Indian daily — Ven pongal, sambar, ghee · Contains: Dairy, Nuts', tags: ['vegetarian', 'gluten-free'] },
      { name: 'Upma & Filter Coffee', emoji: '🍲', cal: 420, protein: 11, carbs: 58, fat: 15, prepTime: '20 min', description: 'South Indian daily — Rava upma, filter coffee · Contains: Dairy, Gluten, Nuts', tags: ['vegetarian'] },
    ],
    lunch: [
      { name: 'Sambar Rice & Poriyal', emoji: '🍛', cal: 600, protein: 20, carbs: 86, fat: 18, prepTime: '40 min', description: 'South Indian daily — Sambar rice, vegetable poriyal · Contains: Nuts', tags: ['vegetarian', 'vegan', 'gluten-free'] },
      { name: 'Lemon Rice & Peanut Salad', emoji: '🍋', cal: 560, protein: 14, carbs: 78, fat: 21, prepTime: '25 min', description: 'South Indian daily — Lemon rice, peanuts, curry leaves · Contains: Nuts', tags: ['vegetarian', 'vegan', 'gluten-free'] },
      { name: 'Bisibelebath & Raita', emoji: '🍛', cal: 620, protein: 20, carbs: 84, fat: 21, prepTime: '45 min', description: 'Karnataka daily — Bisibelebath, raita, papad · Contains: Dairy, Nuts', tags: ['vegetarian', 'gluten-free'] },
    ],
    dinner: [
      { name: 'Tomato Rasam & Rice', emoji: '🍲', cal: 500, protein: 14, carbs: 74, fat: 16, prepTime: '30 min', description: 'South Indian daily — Tomato rasam, rice, poriyal', tags: ['vegetarian', 'vegan', 'gluten-free'] },
      { name: 'Veg Biryani & Raita', emoji: '🍛', cal: 640, protein: 18, carbs: 88, fat: 22, prepTime: '50 min', description: 'South Indian daily — Vegetable biryani, raita · Contains: Dairy', tags: ['vegetarian', 'gluten-free'] },
      { name: 'Chicken Biryani & Raita', emoji: '🍛', cal: 700, protein: 40, carbs: 80, fat: 23, prepTime: '60 min', description: 'South Indian daily — Chicken biryani, raita, salna · Contains: Dairy', tags: ['gluten-free', 'high-protein'] },
    ],
  },
  'west-india': {
    breakfast: [
      { name: 'Poha & Chai', emoji: '🍲', cal: 400, protein: 10, carbs: 58, fat: 14, prepTime: '20 min', description: 'Maharashtrian daily — Kanda poha, peanuts, chai · Contains: Dairy, Nuts', tags: ['vegetarian', 'gluten-free'] },
      { name: 'Methi Thepla & Curd', emoji: '🫓', cal: 440, protein: 13, carbs: 58, fat: 17, prepTime: '25 min', description: 'Gujarati daily — Methi thepla, curd, pickle · Contains: Dairy, Gluten', tags: ['vegetarian'] },
      { name: 'Dhokla & Chutney', emoji: '🍰', cal: 360, protein: 12, carbs: 52, fat: 11, prepTime: '30 min', description: 'Gujarati daily — Khaman dhokla, green chutney', tags: ['vegetarian', 'vegan', 'gluten-free'] },
      { name: 'Sabudana Khichdi Bowl', emoji: '🍚', cal: 460, protein: 9, carbs: 68, fat: 17, prepTime: '30 min', description: 'Maharashtrian daily — Sabudana khichdi, peanuts · Contains: Nuts', tags: ['vegetarian', 'vegan', 'gluten-free'] },
    ],
    lunch: [
      { name: 'Pav Bhaji Plate', emoji: '🍛', cal: 640, protein: 16, carbs: 84, fat: 25, prepTime: '40 min', description: 'Mumbai daily — Pav bhaji, butter pav, onion lemon · Contains: Dairy, Gluten', tags: ['vegetarian'] },
      { name: 'Misal Pav Bowl', emoji: '🍲', cal: 600, protein: 22, carbs: 72, fat: 23, prepTime: '45 min', description: 'Maharashtrian daily — Sprout misal, pav, farsan · Contains: Gluten', tags: ['vegetarian', 'vegan', 'high-protein'] },
    ],
    dinner: [
      { name: 'Veg Kolhapuri & Bhakri', emoji: '🍛', cal: 600, protein: 18, carbs: 70, fat: 26, prepTime: '45 min', description: 'Maharashtrian daily — Spicy veg kolhapuri, jowar bhakri', tags: ['vegetarian', 'vegan', 'gluten-free'] },
      { name: 'Pithla Bhakri Plate', emoji: '🍲', cal: 560, protein: 22, carbs: 68, fat: 20, prepTime: '35 min', description: 'Maharashtrian daily — Besan pithla, bhakri, thecha', tags: ['vegetarian', 'vegan', 'gluten-free', 'high-protein'] },
      { name: 'Thalipeeth & Curd', emoji: '🫓', cal: 520, protein: 16, carbs: 62, fat: 22, prepTime: '30 min', description: 'Maharashtrian daily — Multigrain thalipeeth, curd · Contains: Dairy', tags: ['vegetarian'] },
    ],
    snack: [
      { name: 'Vada Pav Snack', emoji: '🍔', cal: 420, protein: 11, carbs: 56, fat: 17, prepTime: '25 min', description: 'Mumbai daily — Vada pav, garlic chutney · Contains: Gluten', tags: ['vegetarian', 'vegan'] },
    ],
  },
  'east-india': {
    lunch: [
      { name: 'Litti Chokha Plate', emoji: '🍛', cal: 620, protein: 20, carbs: 80, fat: 23, prepTime: '55 min', description: 'Bihari daily — Sattu litti, baingan chokha, ghee · Contains: Dairy, Gluten', tags: ['vegetarian', 'high-protein'] },
    ],
    dinner: [
      { name: 'Khichdi & Kadhi Bowl', emoji: '🍲', cal: 580, protein: 19, carbs: 80, fat: 18, prepTime: '40 min', description: 'East Indian daily — Moong dal khichdi, kadhi · Contains: Dairy', tags: ['vegetarian', 'gluten-free'] },
      { name: 'Veg Pulao & Raita', emoji: '🍛', cal: 600, protein: 16, carbs: 86, fat: 20, prepTime: '40 min', description: 'East Indian daily — Vegetable pulao, raita · Contains: Dairy', tags: ['vegetarian', 'gluten-free'] },
    ],
  },
};
