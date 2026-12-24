const {chromium}=require('playwright');const fs=require('fs');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1024,height:1024},deviceScaleFactor:1});
const shot=async(svg,out,size,mac)=>{const s=fs.readFileSync(svg,'utf8');
 const html=mac?`<body style="margin:0;background:transparent"><div style="width:1024px;height:1024px;display:grid;place-items:center"><div style="width:824px;height:824px;border-radius:185px;overflow:hidden;box-shadow:0 10px 24px rgba(0,0,0,.28)">${s.replace('width="200" height="200"','width="824" height="824"').replace('rx="44"/></clipPath>','rx="0"/></clipPath>')}</div></div></body>`
 :`<body style="margin:0">${s.replace('width="200" height="200"',`width="${size}" height="${size}"`)}</body>`;
 await p.setViewportSize({width:mac?1024:size,height:mac?1024:size});await p.setContent(html);await p.screenshot({path:out,omitBackground:!!mac});};
const D='/tmp/ic/out/';fs.mkdirSync(D,{recursive:true});
for(const [k,n] of [[0,'light'],[1,'dark'],[2,'tinted']]) await shot(`F${k}.svg`,D+`AppIcon-${n}.png`,1024);
await shot('F0.svg',D+'mac-1024.png',1024,true);
for(const n of [512,192,180]) await shot('F0.svg',D+`web-${n}.png`,n);
await b.close()})()
