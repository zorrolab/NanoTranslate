import { test } from 'node:test';
import assert from 'node:assert/strict';

import * as LocalRouting from '../web/src/translation/languages.js';
import * as Engines from '../web/src/translation/engines.js';
import * as Policy from '../web/src/translation/policy.js';

test('language aliases normalize regions and preserve explicit Chinese scripts', () => {
  for (const [input, expected] of [
    [' EN_us ', 'en'],
    ['auto-detect', 'auto'],
    ['jp', 'ja'],
    ['iw', 'he'],
    ['zh-CN', 'zh'],
    ['zh_HK', 'zh-Hant'],
    ['zh-Hans-TW', 'zh'],
    ['zh-Hant-CN', 'zh-Hant'],
    ['繁體中文', 'zh-Hant'],
    ['zh-Latn', null],
    ['invalid tag', null],
    [null, null],
  ])
    assert.equal(LocalRouting.canonical(input), expected, String(input));
});

test('all language codes round-trip, including Greek and Traditional Chinese', () => {
  assert.equal(LocalRouting.codes.length, 39);
  for (const code of LocalRouting.codes) {
    assert.equal(LocalRouting.canonical(code), code);
    assert.ok(LocalRouting.label(code));
  }
  assert.equal(LocalRouting.label('el'), '希腊语');
});

test('automatic routing orders eligible engines by language pair', () => {
  assert.deepEqual(Policy.plan('en', 'zh'), ['native', 'nano']);
  for (const [from, to] of [
    ['zh', 'en'],
    ['zh', 'ja'],
    ['ja', 'zh'],
  ]) {
    assert.deepEqual(Policy.plan(from, to), ['nano', 'native']);
  }
  assert.deepEqual(Policy.plan('ko', 'zh'), ['native']);
  assert.deepEqual(Policy.plan('zh', 'zh'), ['copy']);
});

test('manual routing never adds a fallback or uses an unsupported Nano pair', async () => {
  assert.deepEqual(Policy.plan('en', 'zh', 'nano'), ['nano']);
  for (const engine of ['native', 'translator']) {
    assert.deepEqual(Policy.plan('zh', 'en', engine), ['native']);
  }
  await assert.rejects(
    Policy.translate({ source: 'ko', target: 'zh-CN', engine: 'nano' }, '안녕하세요'),
    { code: 'unsupported' },
  );
});

test('URLs, numbers, and text already in the target language pass through unchanged', async () => {
  for (const [source, text] of [
    ['auto', 'https://example.org/info'],
    ['auto', '  123.45 {count}  '],
    ['zh-CN', '你好'],
  ]) {
    const result = await Policy.translate({ source, target: 'zh' }, text);
    assert.equal(result.engine, 'copy');
    assert.equal(result.row.text, text);
  }
});

test('placeholder validation checks order, multiplicity, and numbered tags', () => {
  const source = '<b1>Hello {name}</b1> {0}';
  assert.ok(Engines.valid(source, '<b1>你好 {name}</b1> {0}'));
  for (const invalid of [
    '<b1>你好</b1> {0}',
    '<b1>你好 {0}</b1> {name}',
    '<b1>你好 {name}</b1> {0} {0}',
    '<b2>你好 {name}</b2> {0}',
  ])
    assert.equal(Engines.valid(source, invalid), false, invalid);
  assert.equal(Engines.valid('Hello', '   '), false);
});

test('a lost placeholder triggers a retry only in automatic mode', async (t) => {
  // Stub Chrome at the API boundary so the real engine adapters still run.
  const calls = [];
  const available = async () => 'available';
  globalThis.Translator = {
    availability: available,
    create: async () => ({
      translate: async () => {
        calls.push('native');
        return '你好';
      },
      destroy() {},
    }),
  };
  globalThis.LanguageModel = {
    availability: available,
    create: async () => ({
      prompt: async () => {
        calls.push('nano');
        return '你好 {name}';
      },
      destroy() {},
    }),
  };
  t.after(() => {
    delete globalThis.Translator;
    delete globalThis.LanguageModel;
  });
  const job = { source: 'auto', target: 'zh-CN' };
  const text = '  Hello {name}  ';
  const result = await Policy.translate(job, text);
  assert.deepEqual(calls, ['native', 'nano']);
  assert.equal(result.engine, 'nano');
  assert.equal(result.row.detected_source_lang, 'en');
  assert.equal(result.row.text, '  你好 {name}  ');
  calls.length = 0;
  await assert.rejects(Policy.translate({ ...job, engine: 'native' }, text));
  assert.deepEqual(calls, ['native']);
});
