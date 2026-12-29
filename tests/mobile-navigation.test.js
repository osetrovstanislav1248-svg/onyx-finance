const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('primary navigation keeps the five agreed destinations', () => {
  const nav = html.match(/<nav aria-label="Головна навігація">([\s\S]*?)<\/nav>/);
  assert.ok(nav, 'primary navigation landmark exists');
  for (const label of ['Огляд', 'Гроші', 'Капітал', 'План', 'Ще']) {
    assert.match(nav[1], new RegExp('>' + label + '<'));
  }
  assert.equal((nav[1].match(/<button\b/g) || []).length, 5);
});

test('mobile primary navigation uses five equal columns and thumb-sized controls', () => {
  assert.match(html, /grid-template-columns:\s*repeat\(5,\s*minmax\(0,\s*1fr\)\)/);
  assert.match(html, /min-height:\s*56px/);
  assert.match(html, /touch-action:\s*manipulation/);
});

test('mobile typography and icons stay within a balanced size range', () => {
  assert.match(html, /\.screen-title\s*\{\s*font-size:\s*21px/);
  assert.match(html, /\.big\s*\{\s*font-size:\s*clamp\(28px,\s*7vw,\s*32px\)/);
  assert.match(html, /button:before\s*\{\s*font-size:\s*17px/);
});


test('primary navigation exposes a visible keyboard focus state inside a stylesheet', () => {
  const styles = [...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)]
    .map(match => match[1])
    .join('\n');
  assert.match(styles, /nav\[aria-label="Головна навігація"\] button:focus-visible\s*\{[^}]*outline:\s*2px solid #00C878/);
});

test('final mobile navigation override preserves the full touch target height', () => {
  const rules = [...html.matchAll(/nav\[aria-label="Головна навігація"\] button\s*\{([^}]*)\}/g)];
  assert.ok(rules.length > 0, 'mobile navigation button rules exist');
  const heightRules = rules.filter(rule => /min-height\s*:/.test(rule[1]));
  assert.ok(heightRules.length > 0, 'mobile navigation declares an explicit touch target height');
  assert.match(heightRules[heightRules.length - 1][1], /min-height:\s*56px/);
});
