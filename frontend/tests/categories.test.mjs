import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { accountCategory, accountDescription, AccountMetadataCache } from '../src/identity/categories.ts';

test('signup categories and backend staging personas all have explicit category icons', () => {
  const signup = fs.readFileSync(new URL('../src/screens/SignupScreen.tsx', import.meta.url), 'utf8');
  const choices = JSON.parse(signup.match(/const CATEGORY_LIST = (\[[^;]+\]);/)[1]);
  const seed = fs.readFileSync(new URL('../../backend/seed_test_accounts.py', import.meta.url), 'utf8');
  const personas = [...seed.matchAll(/'partner', '([^']+)'/g)].map(match => match[1]);
  for (const label of [...choices, ...personas]) {
    const category = accountCategory({ user_type: 'partner', partner_details: `Category: ${label}` });
    assert.equal(category.name, label);
    assert.notEqual(category.key, 'account');
    if (label !== 'Other Business') assert.notEqual(category.key, 'business', label);
    assert.ok(category.icon.endsWith('-outline'));
    assert.ok(!/check|ribbon|shield/.test(category.icon), 'category must never imply verification');
  }
  assert.equal(accountCategory({user_type: 'normal'}).name, 'Student');
});
test('custom catalogs and hidden metadata get neutral icons without guessing; descriptions survive', () => {
  assert.deepEqual(accountCategory({user_type:'partner', partner_details:'Category: Custom studio'}), {key:'business', icon:'briefcase-outline', name:'Custom studio'});
  assert.equal(accountCategory({user_type:'partner', partner_details:'We serve college students'}).key, 'business');
  assert.equal(accountCategory({user_type:'partner', partner_details:null}).name, 'Business');
  assert.equal(accountCategory({}).name, 'Account');
  assert.equal(accountDescription('Category: Food & Cafe\nOpen weekdays'), 'Open weekdays');
  assert.equal(accountDescription('Cafe · Open weekdays'), 'Open weekdays');
  assert.equal(accountDescription('A friendly business'), 'A friendly business');
});
test('profile metadata reads coalesce, expire and remain isolated between sessions', async () => {
  let reads=0, now=0;
  const cache = new AccountMetadataCache(async id => {reads++;return {user_type:'partner',partner_details:'College'};},()=>now);
  const results = await Promise.all([cache.get(1),cache.get(1)]);
  assert.equal(reads,1);assert.equal(results[0].partner_details,'College');
  now=60001;await cache.get(1);assert.equal(reads,2);
  const otherSession = new AccountMetadataCache(async()=>({user_type:'partner',partner_details:null}));
  assert.equal((await otherSession.get(1)).partner_details,null);
});
test('denied/unavailable profiles use a short negative cache and can be retried', async () => {
  let reads=0,now=0;
  const cache=new AccountMetadataCache(async()=>{reads++;throw new Error('Denied');},()=>now);
  assert.equal(await cache.get(1),undefined);assert.equal(await cache.get(1),undefined);assert.equal(reads,1);
  now=10001;await cache.get(1);assert.equal(reads,2);
});
