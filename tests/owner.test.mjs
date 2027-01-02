import test from "node:test";
import assert from "node:assert/strict";
import sift from "sift";
import { Secret } from "otpauth";
import { begin, finish, otp, passwordHash, session } from "../lib/auth.js";
import { hash, later, random, seal } from "../lib/store.js";
import { ownerAction } from "../lib/owner.js";

function mockDB() {
  const records = {};
  return { collection(name) {
    const rows = records[name] ||= [];
    function change(query, update, options = {}) {
      let row = rows.find(sift(query));
      if (!row && options.upsert) rows.push(row = {_id:query._id});
      if (!row) return null;
      const before = structuredClone(row);
      Object.assign(row, update.$set);
      for (const k in update.$unset) delete row[k];
      for (const k in update.$inc) row[k] = (row[k] || 0) + update.$inc[k];
      return options.returnDocument === "after" ? row : before;
    }
    return {
      insertOne: row => rows.push(row),
      findOne: query => structuredClone(rows.find(sift(query)) ?? null),
      updateOne: (query, update) => ({ modifiedCount: Number(!!change(query, update)) }),
      findOneAndUpdate: change,
      deleteOne(query) {
        const i = rows.findIndex(sift(query));
        return {deletedCount:i < 0 ? 0 : rows.splice(i,1).length};
      },
      find(query) {
        return {sort: () => ({limit:n => ({toArray:() => rows.filter(sift(query)).slice(0,n)})})};
      },
    };
  }};
}

test("owner enrollment, session separation, replay protection and seller recovery", async () => {
  process.env.APP_KEY = "a".repeat(64);
  const db = mockDB(), users = db.collection("users");
  const owner = random(), seller = random(), email = "owner@example.org";
  const password = random(), next = random(), salt = random();
  const secret = new Secret({size:20}).base32;
  const original = (await passwordHash(password, salt)).toString("hex");
  for (const key of [owner,seller]) users.insertOne({
    _id:key, email:key === owner ? email : "seller@example.org", salt, password:original,
    version:random(), lastStep:0, factor:seal(secret, "mfa:"+key),
  });
  const code = () => otp(email, secret).generate();
  const setup = {op:"setup", email, password, next, code:code()};
  delete process.env.SERVER_LOGS_ADMIN_ID;
  assert.equal((await ownerAction(db, setup)).status,503);
  process.env.SERVER_LOGS_ADMIN_ID = owner;
  assert.equal((await ownerAction(db,{...setup,email:"seller@example.org"})).status,401);
  const result = await ownerAction(db, setup);
  assert.ok(result.token);
  assert.equal(await session(db,result.token),null);
  const call = (op, args = {}) => ownerAction(db,{...args,op},result.token);
  const fresh = () => {
    users.updateOne({_id:owner},{$set:{lastStep:0}});
    return code();
  };
  assert.equal((await call("rotate",{password:next, next:random(), code:setup.code})).status,400);
  assert.equal((await call("setup",{...setup, code:fresh()})).status,401);
  assert.equal((await ownerAction(db,{op:"list"},random())).status,401);
  assert.deepEqual(await call("request",{email:"unknown@example.org"}),{ok:true});
  await call("request",{email});
  assert.equal((await call("list",{pending:true})).rows.length,0);
  const target = () => users.findOne({_id:seller});
  const oldVersion = target().version;
  const sid = random();
  db.collection("sessions").insertOne({_id:hash(sid),owner:seller,version:oldVersion,expires:later(600)});
  assert.equal((await ownerAction(db,{op:"list"},sid)).status,401);
  async function approve() {
    await call("request",{email:target().email});
    const [row] = (await call("list",{pending:true})).rows;
    assert.equal(row.password,undefined);
    const action = {id:seller,revision:row.revision,request:row.request.id};
    const grant = await call("approve",{...action,code:fresh()});
    assert.equal((await call("approve",{...action,code:fresh()})).status,400);
    assert.equal(target().password,original);
    return {invite:grant.link.split("#invite=")[1],email:row.email,password:random()};
  }
  const first = await approve();
  const pending = await begin(db,first);
  await call("revoke",{id:seller,revision:hash(oldVersion),grantUntil:target().grant.until,code:fresh()});
  assert.equal(await finish(db,pending.challenge,{code:otp(first.email,pending.secret).generate()}),null);
  assert.ok(await session(db,sid));
  const second = await approve();
  const enrollment = await begin(db,second);
  const token = await finish(db,enrollment.challenge,{code:otp(second.email,enrollment.secret).generate()});
  assert.ok(token);
  assert.equal(await begin(db,second),null);
  assert.equal(await session(db,sid),null);
  assert.equal((await session(db,token)).owner,seller);
  assert.equal(target().recoveryHash,hash(enrollment.recoveryKey));
  assert.equal((await call("email",{id:seller,revision:hash(target().version),email:"new@example.org",code:fresh()})).ok,true);
  assert.equal(target().email,"new@example.org");
  assert.equal(await session(db,token),null);
  await call("logout");
  assert.equal((await call("list")).status,401);
  const login = await ownerAction(db,{op:"login",email,password:next,code:fresh()});
  assert.ok(login.token);
  users.updateOne({_id:owner},{$set:{version:random()}});
  assert.equal((await ownerAction(db,{op:"list"},login.token)).status,401);
});
