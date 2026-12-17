const test = require("node:test");
const assert = require("node:assert/strict");
const { corporateGift } = require("../../assets/js/soutenir.js");

test("Plafond minimal ou proportionnel, report et deux tranches", () => {
  assert.deepEqual(corporateGift(10000), {cost: 4000, reduction: 6000, carry: 0});
  assert.deepEqual(corporateGift(30000, 1000000), {cost: 18000, reduction: 12000, carry: 10000});
  assert.deepEqual(corporateGift(30000, 5000000), {cost: 15000, reduction: 15000, carry: 5000});
  assert.deepEqual(corporateGift(3000000, 600000000), {cost: 1400000, reduction: 1600000, carry: 0});
});
