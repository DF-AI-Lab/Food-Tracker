// Dates typed or read as day + month only: near the new year they belong to next year
const test = require("node:test");
const assert = require("node:assert/strict");
const FT = require("../demo/js/logic.js");

test("typed 0501 in December = next January", () => {
  assert.equal(FT.parseDDMM("0501", "2026-12-06"), "2027-01-05");
  assert.equal(FT.countdown(FT.parseDDMM("0501", "2026-12-06"), "2026-12-06"), "Tue 5 Jan");
});

test("typed date a few days ago stays this year (out of date)", () => {
  assert.equal(FT.parseDDMM("0112", "2026-12-06"), "2026-12-01");
});

test("typed date later this year stays this year", () => {
  assert.equal(FT.parseDDMM("2012", "2026-12-06"), "2026-12-20");
});

test("6 digits keep the year given", () => {
  assert.equal(FT.parseDDMM("050126", "2026-12-06"), "2026-01-05");
});

test("photo date read with this year in December rolls to next year", () => {
  const row = FT.quickFillRow({ name: "Ham", date: "2026-01-05" }, [], "2026-12-06");
  assert.equal(row.date, "2027-01-05");
});

test("photo date a few days out stays", () => {
  const row = FT.quickFillRow({ name: "Ham", date: "2026-12-03" }, [], "2026-12-06");
  assert.equal(row.date, "2026-12-03");
});

// Common sense for food already saved: nobody adds food that was over 2 months out of date
for (const dir of ["demo", "live"]) {
  const L = require(`../${dir}/js/logic.js`);
  test(`${dir}: saved food added today with last January's date moves to next January`, () => {
    const packs = [
      { id: "a", name: "Lasagne sheets", date: "2026-01-15", added: "2026-12-06" },
      { id: "b", name: "Ham", date: "2026-12-03", added: "2026-12-01" },
      { id: "c", name: "Peas", date: null, added: "2026-12-06" },
      { id: "d", name: "Old pie", date: "2026-11-01", added: "2026-10-20" }
    ];
    const fixes = L.wrongYearFixes(packs);
    assert.deepEqual(fixes.map(p => [p.id, p.date]), [["a", "2027-01-15"]]);
    assert.equal(packs[0].date, "2026-01-15"); // the list itself is not changed
  });
}
