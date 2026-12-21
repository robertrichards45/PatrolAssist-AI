import { test } from "node:test";
import assert from "node:assert/strict";
import { decodeLeaveCatalog, readLeaveCatalog, exactIncrement, isoDay, CatalogResponseError } from "../src/core/leaveCatalog";
const day = "2026-12-09";
const entry = {code:"annual",version:1,label:"Annual leave",unit:"hours",increment:"0.125",bucket:"annual",effective:day,policy_reference:"Synthetic policy",enabled:true};
const payload = (patch: Record<string, unknown> = {}) => ({org_id:7,as_of:day,categories:[entry],...patch});

test("leave catalog preserves exact decimal quantities", () => {
  const r = decodeLeaveCatalog(payload(),7,day);
  assert.equal(r.categories[0].increment,"0.125");
  assert.equal(exactIncrement("9999999999.9999"),"9999999999.9999");
});
test("empty catalog is distinct from a failed response", () => {
  assert.deepEqual(decodeLeaveCatalog(payload({categories:[]}),7,day).categories,[]);
  assert.throws(()=>decodeLeaveCatalog({},7,day),CatalogResponseError);
});
test("leave catalog rejects wrong organization and date", () => {
  for (const patch of [{org_id:8},{org_id:"7"},{as_of:"2026-12-10"}]) {
    assert.throws(()=>decodeLeaveCatalog(payload(patch),7,day),CatalogResponseError);
  }
});
for (const [key,value] of Object.entries({enabled:false,effective:"2026-12-10",unit:"minutes",increment:0.125,version:0,code:"../x",bucket:"",policy_reference:" "})) {
  test("leave catalog rejects invalid " + key, () => {
    assert.throws(()=>decodeLeaveCatalog(payload({categories:[{...entry,[key]:value}]}),7,day),CatalogResponseError);
  });
}
test("leave catalog rejects duplicate category codes", () => {
  assert.throws(()=>decodeLeaveCatalog(payload({categories:[entry,{...entry,version:2}]}),7,day),CatalogResponseError);
});
test("strict decimal increments reject invalid input", () => {
  for (const v of ["0","0.0000","1e2","-1","NaN","0.00001","10000000000"," 1",null,1]) assert.throws(()=>exactIncrement(v),CatalogResponseError);
});
test("strict dates reject impossible dates", () => {
  for (const v of ["2026-02-29","2026-04-31","2026-13-01","0000-01-01","2026-1-01","2026-12-09T00:00:00Z"]) assert.throws(()=>isoDay(v),CatalogResponseError);
  assert.equal(isoDay("2028-02-29"),"2028-02-29");
});
test("read-only catalog requests only the selected agency and day", async () => {
  const signal = new AbortController().signal;
  const r = await readLeaveCatalog(async(path,s)=>{assert.equal(path,"/v1/orgs/7/leave-categories?as_of="+day);assert.equal(s,signal);return payload();},7,day,signal);
  assert.equal(r.org_id,7);
});
test("bad input fails before calling transport", async () => {
  let called=false;
  await assert.rejects(readLeaveCatalog(async()=>{called=true;return payload();},-1,day),CatalogResponseError);
  assert.equal(called,false);
});
test("transport failure is propagated and never returned as an empty catalog", async () => {
  await assert.rejects(readLeaveCatalog(async()=>{throw new Error("offline");},7,day),/offline/);
});
