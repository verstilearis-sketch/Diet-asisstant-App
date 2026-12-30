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
  // Any other restriction skips the dataset so AI can honour it exactly.
  assert.equal(findDatasetRecipe('Dum Aloo', 2, ['Vegan']), null);
  assert.equal(findDatasetRecipe('Dum Aloo', 2, ['Halal']), null);
});

test('ingredient scaling handles fractions and plain lines', () => {
  assert.equal(scaleIngredient('1/2 tsp salt', 0.5), '0.25 tsp salt');
  assert.equal(scaleIngredient('Salt to taste', 0.5), 'Salt to taste');
  assert.equal(scaleIngredient('2 cups water', 1), '2 cups water');
});

test('cache key separates constraints, buckets targets', () => {
  const a = recipeCacheKey({ name: 'Dal Makhani', servings: 2, calories: 512, protein: 18 });
  const b = recipeCacheKey({ name: 'dal makhani', servings: 2, calories: 518, protein: 19 });
  const c = recipeCacheKey({ name: 'Dal Makhani', servings: 2, restrictions: ['Vegan'] });
  assert.equal(a, b);
  assert.notEqual(a, c);
});
