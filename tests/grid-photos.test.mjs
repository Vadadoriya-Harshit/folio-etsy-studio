import test from "node:test";
import assert from "node:assert/strict";
import { createPreviewSession } from "../lib/preview.js";
import { planPhoto } from "../lib/single-photo.js";
import { removeListingPhoto } from "../lib/photos.js";

const row={id:"one",keys:["first","second"],rev:7,status:"approved"};
function request(op,key="first",rev=7){
  const form=new FormData();
  for(const [k,v] of Object.entries({id:row.id,key,rev,op})) form.set(k,v);
  if(op!=="remove") form.set("image",new Blob([key+rev],{type:"image/jpeg"}),"ring.jpg");
  return form;
}
test("single listing photo changes reject stale versions, wrong photos, locked listings and limits",()=>{
  assert.throws(()=>planPhoto(row,request("remove","other")));
  assert.throws(()=>planPhoto(row,request("remove","first",6)));
  for(const status of ["published","publishing","check"]) assert.throws(()=>planPhoto({...row,status},request("add")));
  assert.throws(()=>planPhoto({...row,keys:["first"]},request("remove")));
  assert.throws(()=>planPhoto({...row,keys:Array(10).fill("a")},request("add")));
  const {next}=planPhoto(row,request("remove"));
  assert.deepEqual(next.keys,["second"]);
  assert.equal(next.status,"review");
  assert.equal(next.rev,8);
  assert.equal(row.keys.length,2);
});
test("preview adds, replaces and removes photos in order",async()=>{
  const preview=createPreviewSession({items:[row]});
  const edit=form=>preview.call("single-photo",form);
  const first=await edit(request("add"));
  assert.equal(first.keys.length,3);
  const second=await edit(request("replace","second",8));
  assert.notEqual(second.keys[1],"second");
  const last=await edit(request("remove","first",9));
  assert.deepEqual(last.keys,second.keys.slice(1));
  await assert.rejects(edit(request("remove","first",9)));
});
test("Etsy removal requires confirmation, ownership, membership and a remaining photo",async()=>{
  const original=globalThis.fetch;
  let images=[1,2],shop=99,calls=0;
  globalThis.fetch=async url=>({ok:true,json:async()=>url.endsWith("/images")?
    {results:images.map(listing_image_id=>({listing_image_id}))}:{shop_id:shop}});
  const remove=(image,yes=true)=>removeListingPhoto("token",{id:"33"},{},"123",image,yes,async(url,opts)=>{
    assert.ok(url.endsWith("/shops/33/listings/123/images/2"));
    assert.equal(opts.method,"DELETE");calls++;return {ok:true};
  });
  try{
    await assert.rejects(remove("2",false));
    await assert.rejects(remove("2"),/shop/);
    shop=33;
    await assert.rejects(remove("3"));
    images=[2];await assert.rejects(remove("2"));
    images=[1,2];assert.equal((await remove("2"))[0].id,"1");
    assert.equal(calls,1);
  }finally{globalThis.fetch=original;}
});
