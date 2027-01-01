import test from "node:test";
import assert from "node:assert/strict";
import { zipSync,unzipSync } from "fflate";
import {readBatch,archive,tint,renderPhoto,inspect} from "../lib/photo-review.js";

test("archive keeps paths, extra files, empty files and media beyond listing limits",async()=>{
 const members={"a/sub/.note":new Uint8Array(), "b/test.mp4":new Uint8Array([8,3])};
 for(let n=0;n<13;n++)members["a/sub/"+n+".jpg"]=new Uint8Array([n]);
 const rows=await readBatch([new File([zipSync(members)],"input.zip")]);
 assert.equal(rows.length,15);
 rows.find(r=>r.path==="a/sub/0.jpg").edited=new Blob([new Uint8Array([77])]);
 members["a/sub/0.jpg"][0]=77;
 assert.deepEqual({...unzipSync(new Uint8Array(await (await archive(rows,()=>{})).arrayBuffer()))},members);
});
test("reject archive traversal or conflicting names",async()=>{
 for(const paths of [["../x.jpg"],["a\\x"],["a.jpg","A.JPG"]])
 await assert.rejects(readBatch(paths.map(path=>({path,file:new File(["test"],"file")}))));
});
test("preserve enclosed light detail and change outer background",()=>{
 const p=new Uint8ClampedArray(5*5*4).fill(255);
 for(const i of [7,11,13,17])p[i*4]=0;
 tint(p,5,5,[230,240,250]);
 assert.equal(p[0],230);assert.equal(p[12*4],255);assert.equal(p[7*4],0);
});
test("flagged originals cannot be re-encoded",async()=>{
 const row=await inspect({path:"Cartier/p.jpg",file:new File(["Shutterstock https://some-shop.com/"],"p.jpg")});
 assert.ok(row.flags.some(f=>f.includes("Brand")));
 assert.ok(row.flags.some(f=>f.includes("some-shop.com")));
 await assert.rejects(renderPhoto({flags:[],marks:["logo"]},null));
});

import { reviewFolders } from "../lib/photo-review.js";
test("review groups interleaved paths in numeric order and preserves folder counts under filters",()=>{
 const rows=["Box 10/Ring/cover.jpg","Box 2/Ring/10.jpg","Box 2/Ring/2.jpg","Root/a.jpg","b.jpg"].map((path,i)=>({path,flags:i===1?["flag"]:[]}));
 const groups=reviewFolders(rows);
 assert.deepEqual(groups.map(f=>f.path),["","Box 2/Ring","Box 10/Ring","Root"]);
 assert.deepEqual(groups[1].items,[rows[2],rows[1]]);
 const [filtered]=reviewFolders(rows,[rows[1]]);
 assert.equal(filtered.total,2);
 assert.equal(filtered.flagged,1);
 assert.equal(filtered.parent,"Box 2");
 assert.deepEqual(filtered.items,[rows[1]]);
 assert.deepEqual(reviewFolders(rows,[]),[]);
});

import {visualPlan,scanPhotos} from "../lib/photo-review.js";
test("visual scan reports the exact folder and resumes past completed negative results",async()=>{
 const photos=["B/one.jpg","A/2.jpg","A/1.jpg","B/skipped.jpg"].map((path,i)=>({path,flags:[],blocked:i===3}));
 const seen=[];
 const callbacks={begin:j=>seen.push([j.folder,j.position,j.row.path]), stopped:()=>seen.length===1,
   check:async()=>[],commit:(r,marks)=>{r.marks=marks;}};
 assert.equal(await scanPhotos(visualPlan(photos),callbacks),"paused");
 const p=visualPlan(photos);
 assert.deepEqual([p.checked,p.jobs.length,p.skipped,p.total],[1,2,1,3]);
 assert.equal(await scanPhotos(p,{...callbacks,stopped:()=>false,check:async()=>["logo"]}),"complete");
 assert.deepEqual(seen,[["A",1,"A/1.jpg"],["A",2,"A/2.jpg"],["B",1,"B/one.jpg"]]);
 assert.equal(visualPlan(photos).flagged,2);
 assert.equal(visualPlan(photos).jobs.length,0);
});
test("failed visual response keeps the current photo pending and stops later requests",async()=>{
 const photos=["A/1.jpg","A/2.jpg","B/3.jpg"].map(path=>({path,flags:[]}));
 const seen=[];
 await assert.rejects(scanPhotos(visualPlan(photos),{stopped:()=>false,begin:j=>seen.push(j.row.path),
  check:async()=>seen.length===1?[]:undefined,commit:(r,marks)=>{r.marks=marks;}}));
 assert.deepEqual(seen,["A/1.jpg","A/2.jpg"]);
 assert.equal(visualPlan(photos).jobs[0].row.path,"A/2.jpg");
});
