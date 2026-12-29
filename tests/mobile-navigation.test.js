const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('primary navigation keeps the five agreed destinations', () => {
  const nav = html.match(/<nav aria-label="Головна навігація">([\\s\\S]*?)<\\/nav>/);
  assert.ok(nav, 'primary navigation landmark exists');
  for (const label of ['Огляд', 'Гроші', 'Капітал', 'План', 'Ще']) {
    assert.match(nav[1], new RegExp('>' + label + '<'));
  }
  assert.equal((nav[1].match(/<button\\b/g) || []).length, 5);
});

test('mobile primary navigation uses five equal columns and thumb-sized controls', () => {
  assert.match(html, /grid-template-columns:\\s*repeat\\(5,\\s*minmax\\(0,\\s*1fr\\)\\)/);
  assert.match(html, /min-height:\\s*56px/);
  assert.match(html, /touch-action:\\s*manipulation/);
});
