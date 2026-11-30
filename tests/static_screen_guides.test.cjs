const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { screenGuide } = require('../public/core.js');

const publicDir = path.resolve(__dirname, '../public');
const tabs = [...fs.readFileSync(path.join(publicDir, 'index.html'), 'utf8').matchAll(/<a[^>]*data-tab="([^"]+)"/g)];

test('Mỗi mục điều hướng có hướng dẫn riêng và ảnh minh họa cục bộ', () => {
  const seen = new Set();
  for (const [, tab] of tabs) {
    const guide = screenGuide(tab);
    assert.ok(!seen.has(guide.title), `Mục ${tab} phải có hướng dẫn riêng`);
    seen.add(guide.title);
    assert.ok(guide.steps.length >= 3);
    assert.match(guide.illustration?.src || '', /^assets\/huong-dan\/[a-z-]+\.jpg$/);
    assert.ok(guide.illustration.alt && guide.illustration.caption);
    assert.equal(fs.readFileSync(path.join(publicDir, guide.illustration.src)).readUInt16BE(0), 0xffd8);
  }
});

test('Cẩm nang PDF có sẵn dưới đường dẫn phát hành Pages', () => {
  const pdf = fs.readFileSync(path.join(publicDir, 'assets/huong-dan/huong-dan-exammatrix.pdf'));
  assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
});
