const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const assert=require("node:assert/strict");
const scope=vm.createContext({});
scope.window=scope;
for(const file of ["data","model","field-model","metrics","refine","balance","planner","mediation"]){
  vm.runInContext(fs.readFileSync(path.join(__dirname,"../dist",file+".js"),"utf8"),scope);
}
const data=scope.SAN14_DATA,api=scope.SAN14,model=api.createModel(data);
const observedPanel=require("./observed-panel.cjs");
// Public observations, not new CE measurements. Source https://hideroubook.com/san14-butainouryoku/
// [troops, multiplier, fish-scales attack increment]. Run separately from planner regression tests.
const levels=[[0,0,0],
  [500,1.1,33],
  [1000,1.58,47],
  [1500,1.92,57],
  [2000,2.22,66],
  [2500,2.5,75],
  [3000,2.72,81],
  [3500,2.94,88],
  [4000,3.16,94],
  [4500,3.34,100],
  [5000,3.52,105],
  [5500,3.7,111],
  [6000,3.86,115],
  [6500,4.02,120],
  [7000,4.18,125],
  [7500,4.32,129],
  [8000,4.46,133],
  [8500,4.6,138],
  [9000,4.74,142],
  [9500,4.86,145],
  [10000,5,150],
  [11000,5.24,157],
  [12000,5.46,163],
  [13000,5.7,171],
  [14000,5.9,177],
  [15000,6.12,183],
  [16000,6.32,189],
  [17000,6.5,195]];
const limits=[[100,17689],[90,14400],[80,11236],[70,8649],[60,6400],[50,4356],[40,2809],[30,1600],[25,1089]];
let previous=0;
for(const [troops,bonus,attack] of levels){
  assert.equal(api.troopBonus(100,troops),bonus);
  assert.equal(Math.floor(api.troopBonus(100,troops)*30+1e-8),attack);
  if(Math.floor(Math.sqrt(troops)*1.5)===attack)previous++;
}
for(const [lead,cap] of limits){
  assert.equal(api.troopCap(lead),cap);
  assert.equal(api.fieldBase(lead,cap),api.fieldBase(lead,cap+10000));
}
console.log("Fish scales matches",previous,"->",levels.length,"of",levels.length,"/ leadership cap",limits.length);
for(const lead of [1,25,50,60,90,100]){
  let last=0;
  for(let n=1;n<=20000;n++){
    const b=api.troopBonus(lead,n);
    assert(b>=last && b<=api.troopBonus(lead,api.troopCap(lead)));
    last=b;
  }
}
// https://hideroubook.com/san14-senrenkei1/ and https://www.bilibili.com/read/cv9339302/
// Wilson intervals are descriptive only. Trial independence and CE transfer are not established.
function interval(k,n){
  const p=k/n,z=1.959964,f=1+z*z/n;
  const mid=(p+z*z/(2*n))/f,half=z*Math.sqrt((p*(1-p)+z*z/(4*n))/n)/f;
  return [mid-half,mid+half];
}
const samples=[["○",50,250,.20],["◎",68,225,.25],["★",104,175,.45]];
const pct=x=>(100*x).toFixed(1)+"%";
for(const [grade,k,n,cn] of samples){
  const [low,high]=interval(k,n);
  console.log(grade,k+"/"+n,pct(k/n),[pct(low),pct(high)],"CN",pct(cn),cn>=low&&cn<=high?"inside":"outside");
}
assert(samples.every(([,k,n,l],i)=>!i || (k/n>samples[i-1][1]/samples[i-1][2]&&l>samples[i-1][3])));
assert.equal(observedPanel(100,[1,1],30,.3,.3).attack,169);
assert.equal(observedPanel(100,[1,1],20,.3,.3).attack,156);
