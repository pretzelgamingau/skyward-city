// Loads the game's pure modules into one context for headless tests (with a controllable clock)
const fs=require('fs'),vm=require('vm'),path=require('path');
module.exports=function(){
const clock={t:1.7e12};
const FakeDate={now:()=>clock.t};
const ctx={console,Math,Date:FakeDate,JSON,Object,Array,Float32Array,Int32Array,Uint8Array,Map,Set,String,Number,isFinite,parseInt,module:undefined,localStorage:{getItem(){return null},setItem(){},removeItem(){}},btoa:s=>Buffer.from(s,'binary').toString('base64'),atob:s=>Buffer.from(s,'base64').toString('binary'),escape,unescape,encodeURIComponent,decodeURIComponent};
vm.createContext(ctx);
const src=['util','data','state','sim'].map(f=>fs.readFileSync(path.join(__dirname,'../src',f+'.js'),'utf8').replace("if (typeof module !== 'undefined')",'if(false)')).join('\n')+'\n;({U,D,ST,SIM})';
const M=vm.runInContext(src,ctx); M.clock=clock; return M;
};
