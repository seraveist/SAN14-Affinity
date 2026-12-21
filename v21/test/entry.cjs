const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
global.self=global;
global.window=global;
require('../dist/data.js');
const elements=new Map(),storage=new Map();
const document={addEventListener(){},getElementById(k){
  if(!elements.has(k))elements.set(k,{id:k,value:'',innerHTML:'',hidden:false,
    selectionStart:0,selectionEnd:0,add(){},replaceChildren(){},setAttribute(){},
    classList:{toggle(){}},events:{},addEventListener(n,fn){this.events[n]=fn;},
    getBoundingClientRect(){return {bottom:0};},focus(){},select(){},querySelector(){return null;}
  });
  return elements.get(k);
}};
const ctx=vm.createContext({window:{SAN14_DATA,dispatchEvent(){}},assert,document,
 localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)},Event:class{},Option:class{},confirm:()=>true});
for(const file of ['roster','relations','board','app'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist/'+file+'.js'),'utf8'),ctx,{filename:file+'.js'});
const html=fs.readFileSync(path.join(__dirname,'../dist/index.html'),'utf8');
assert.doesNotMatch(html,/프리셋|data-key=|id="preset/);
vm.runInContext(`(async()=>{
 const click=(id,dataset={})=>$("editor").events.click({target:{closest:()=>({id,dataset})}});
 const paste=(target,text)=>{let stopped=false;target.events.paste({target,clipboardData:{getData:()=>text},preventDefault(){stopped=true}});assert.ok(stopped);};
 const enter=()=>lookup.events.keydown({key:"Enter",preventDefault(){}});
 assert.equal(roster.value,"");assert.equal($("editor").hidden,false);
 assert.equal($("run").disabled,true);assert.equal(Object.keys(db.presets).length,4);
 paste(roster,"유비,관우　장비\\n장포（2）  #658 147");
 assert.equal(canonicalNames(),"유비 관우 장비 장포(2)");
 assert.equal($("nameGrid").hidden,false);assert.match($("listMessage").textContent,/중복 2건/);
 assert.equal($("run").disabled,false);assert.equal(readRoster().repeats,0);
 assert.ok(searchOfficers("호위 방원").includes(db.byName["조운"][0]));
 lookup.events.paste({target:lookup,clipboardData:{getData:()=>"호위 방원"},preventDefault(){assert.fail("search terms must not replace the roster");}});
 assert.equal(searchOfficers("#658").join(), "658");
 lookup.value="조운";enter();assert.equal(readRoster().ids.length,5);
 lookup.value="조운";enter();assert.equal(readRoster().ids.length,5);
 await click("",{remove:"658"});assert.equal(readRoster().ids.length,4);
 paste(lookup,"장포 미등록장수");
 assert.equal($("run").disabled,true);assert.equal(readRoster().issues[0].options.length,2);
 await click("",{pos:"4",choice:"658"});assert.equal($("run").disabled,true);
 await click("",{skip:"5"});assert.equal($("run").disabled,false);
 assert.equal(canonicalNames(),"유비 관우 장비 조운 장포(2)");
 pins.set(658,2);await click("clearList");
 assert.equal($("undoClear").hidden,false);assert.equal($("run").disabled,true);assert.equal(pins.size,0);
 await click("undoClear");assert.equal(pins.get(658),2);assert.equal(readRoster().ids.length,5);
 const first=roster.value;
 solve=()=>{};loadScene("06",false,true);assert.equal(roster.value,first);
 roster.value="조조 장료";editRoster();assert.equal(pins.size,0);
 loadScene("01");assert.equal(roster.value,first);assert.equal(pins.get(658),2);
 $("reset").onclick();assert.equal(roster.value,"");assert.equal($("run").disabled,true);
 loadScene("06");assert.equal(canonicalNames(),"조조 장료");
})()`,ctx).then(()=>console.log("PASS · entry, paste, search, deduplication, resolution, undo and scenario drafts")).catch(err=>{console.error(err);process.exitCode=1});
