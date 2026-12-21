// Build one offline HTML file from the same UI and worker sources.
const fs=require("node:fs"),path=require("node:path");
const read=f=>fs.readFileSync(path.join(__dirname,"../dist",f),"utf8");
const icon="data:image/svg+xml;base64,"+Buffer.from(read("crest.svg")).toString("base64");
const worker=read("worker.js").replace(/importScripts\((.*?)\);/,(_,args)=>
  JSON.parse("["+args+"]").map(file=>file==="data.js"?"":read(file)).join("\n;\n"));
if(/<\/script/i.test(worker+read("data.js")))throw Error("Script closing tag in source");
const makeWorker=`
function offlineWorker(){
  const code='self.window=self;\\n'+document.getElementById('officer-data').textContent+'\\n'+document.getElementById('solver').textContent;
  const url=URL.createObjectURL(new Blob([code],{type:'text/javascript'}));
  try{return new Worker(url);}finally{URL.revokeObjectURL(url);}
}
`;
let page=read("index.html").replaceAll("crest.svg",icon)
  .replace(/<link rel="stylesheet" href="(.*?\.css)">/g,(_,file)=>'<style>'+read(file)+'</style>');
const out=[];
page=page.replace(/<script defer src="(.*?)"><\/script>/g,(_,file)=>{
  let body=read(file);
  if(file==="app.js")body=makeWorker+body.replace('new Worker("worker.js")','offlineWorker()');
  if(/<\/script/i.test(body))throw Error("Script closing tag in "+file);
  out.push('<script'+(file==="data.js"?' id="officer-data"':'')+'>'+body+'</script>');return "";
});
out.unshift('<script type="text/plain" id="solver">'+worker+'</script>');
page=page.replace("</body>",()=>out.join("\n")+"</body>");
fs.writeFileSync(process.argv[2]||"SAN14CE_v21_Offline.html",page);

