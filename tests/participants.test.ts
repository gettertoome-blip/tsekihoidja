import { test } from "node:test";
import assert from "node:assert/strict";
import { databaseTarget, generatePassword, PARTICIPANT_CODES, purgeNameKeys } from "../lib/participants";
import { registrationOpen } from "../lib/registration";

test("ten participant codes", () => {
  assert.equal(PARTICIPANT_CODES.length, 10);
  assert.equal(PARTICIPANT_CODES[0], "P01");
  assert.equal(PARTICIPANT_CODES[9], "P10");
});

test("passwords are 12 readable characters and differ", () => {
  const many = Array.from({ length: 200 }, () => generatePassword());
  for (const p of many) {
    assert.equal(p.length, 12);
    assert.doesNotMatch(p, /[0O1lI]/);
  }
  assert.equal(new Set(many).size, many.length);
});

test("purge leaves the admin out unless named", () => {
  assert.equal(purgeNameKeys([], "P01").includes("p01"), false);
  assert.equal(purgeNameKeys([], undefined).length, 10);
  assert.deepEqual(purgeNameKeys(["Getter Toome"], "Getter Toome"), ["getter toome"]);
});

test("database target never shows credentials", () => {
  assert.equal(databaseTarget("postgresql://user:secret@db.example:5432/app"), "db.example:5432/app");
});

test("registration is closed unless set to true", () => {
  for (const [value, open] of [[undefined, false], ["false", false], ["1", false], ["true", true]] as const) {
    if (value === undefined) delete process.env.REGISTRATION_OPEN;
    else process.env.REGISTRATION_OPEN = value;
    assert.equal(registrationOpen(), open);
  }
});
