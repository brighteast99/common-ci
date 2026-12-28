'use strict';

const test = require('node:test');
const assert = require('node:assert');

test('verify PR gate failure', () => {
  assert.strictEqual(1, 2);
});
