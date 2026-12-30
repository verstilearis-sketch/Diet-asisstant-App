import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  findDatasetRecipe,
  normalizeDishName,
  recipeCacheKey,
  scaleIngredient,
} from '../src/lib/recipe-lookup.ts';

test('dataset recipe is instant for a Kashmiri dish', () => {
  const r = findDatasetRecipe('Rogan Josh', 2, []);
  assert.ok(r);
  assert.equal(r.servings, 2);
  assert.ok(r.ingredients.length >= 6);
  assert.ok(r.steps.length >= 4);
  // 800 g lamb for 4 servings scales to 400 g for 2.
  assert.ok(r.ingredients.some((i) => i.startsWith('400 g lamb')));
});

test('aliases and messy names resolve', () => {
  assert.ok(findDatasetRecipe('  Dama   Oluv! ', 2, []));
  assert.ok(findDatasetRecipe('Haak', 4, []));
  assert.equal(normalizeDishName('Rogan-Josh'), 'rogan josh');
});

test('unknown dish falls through to cache/AI', () => {
  assert.equal(findDatasetRecipe('Spaghetti Carbonara', 2, []), null);
});

test('restrictions are honoured: veg-only and exact-match rules', () => {
  assert.equal(findDatasetRecipe('Rogan Josh', 2, ['Vegetarian']), null);
  assert.ok(findDatasetRecipe('Dum Aloo', 2, ['Vegetarian']));
  // Ingredient-checked: Dum Aloo has curd, so vegan misses; halal veg hits.
  assert.equal(findDatasetRecipe('Dum Aloo', 2, ['Vegan']), null);
  assert.ok(findDatasetRecipe('Dum Aloo', 2, ['Halal']));
  assert.equal(findDatasetRecipe('Rogan Josh', 2, ['Halal']), null);
  // Goal-style preferences never skip the instant path.
  assert.ok(findDatasetRecipe('Rogan Josh', 2, ['High-protein']));
  assert.ok(findDatasetRecipe('Dum Aloo', 2, ['Gluten-free']));
});

test('ingredient scaling handles fractions and plain lines', () => {
  assert.equal(scaleIngredient('1/2 tsp salt', 0.5), '0.25 tsp salt');
  assert.equal(scaleIngredient('Salt to taste', 0.5), 'Salt to taste');
  assert.equal(scaleIngredient('2 cups water', 1), '2 cups water');
});

test('fuzzy plan names match the dataset', () => {
  assert.ok(findDatasetRecipe('Rogan Josh & Rice', 2, []));
  assert.ok(findDatasetRecipe('Dum Aloo (Light)', 2, []));
});

test('cache key separates constraints, ignores targets', () => {
  const a = recipeCacheKey({ name: 'Dal Makhani', servings: 2, calories: 400, protein: 10, region: 'Punjab' });
  const b = recipeCacheKey({ name: 'dal makhani', servings: 2, calories: 700, protein: 40, region: 'Kashmir' });
  const c = recipeCacheKey({ name: 'Dal Makhani', servings: 2, restrictions: ['Vegan'] });
  assert.equal(a, b);
  assert.notEqual(a, c);
});

import { templateRecipe } from '../src/lib/recipe-template.ts';

test('template engine builds no-AI recipes by pattern', () => {
  const dal = templateRecipe('Dal Tadka', 2, []);
  assert.ok(dal && dal.steps.length >= 4 && dal.ingredients.some((i) => i.includes('dal')));
  const grill = templateRecipe('Paneer Tikka', 4, ['Vegetarian']);
  assert.ok(grill && grill.ingredients.some((i) => i.startsWith('300 g paneer')));
  assert.equal(templateRecipe('Chicken Tikka', 2, ['Vegetarian']), null);
  const vegan = templateRecipe('Palak Paneer', 2, ['Vegan']);
  assert.ok(vegan && !vegan.ingredients.some((i) => /curd|ghee/.test(i)));
  assert.equal(templateRecipe('Mystery Dish Xyz', 2, []), null);
});
