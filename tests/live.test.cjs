const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const html=fs.readFileSync('index.html','utf8'), js=fs.readFileSync('live.js','utf8');
test('live script parses and UI is gated before auth',()=>{
 new vm.Script(js);
 assert.match(html, /id="app" hidden/);
 assert.match(html, /<script src="live.js"><\/script>/);
});
test('every static element lookup resolves',()=>{
 for(const m of js.matchAll(/\bel\('([A-Za-z][\w-]*)'\)/g)) assert.ok(html.includes('id="'+m[1]+'"'),m[1]);
});
test('public key only; no browser AI provider request',()=>{
 assert.match(js,/sb_publishable_/);
 assert.doesNotMatch(js,/service_role|sb_secret_/);
 assert.doesNotMatch(html,/api\.anthropic\.com/);
});
test('initial boot is safe with no session',()=>{
 const elements=new Map();
 const document={getElementById(id){if(!elements.has(id))elements.set(id,{hidden:false,value:'',textContent:'',style:{},classList:{remove(){}},replaceChildren(){},addEventListener(){}});return elements.get(id);},querySelectorAll(){return [];}};
 const context=vm.createContext({document,window:{},setInterval(){},closeAI(){},doubts:[],notices:[],polls:[],contacts:[],resources:[],isTeacher:false,activeContact:0,doubtFilter:'all'});
 new vm.Script(js).runInContext(context);
 assert.equal(elements.get('app').hidden,true);
 assert.equal(elements.get('liveAuth').hidden,false);
 assert.equal(typeof context.window.submitDoubt,'function');
 assert.equal(typeof context.window.sendDM,'function');
});

test('message refresh merges records without duplicating or dropping older history',()=>{
 const start=js.indexOf('function mergeMessages('),end=js.indexOf('async function refreshMessages(',start);
 const merge=vm.runInNewContext(js.slice(start,end)+'\nmergeMessages',{timeLabel:t=>t});
 const previous=[{id:'a',created:'2026-01-01',text:'older',mine:false}];
 const rows=[{id:'b',sender_id:'me',body:'new',created_at:'2026-01-02'},{id:'b',sender_id:'me',body:'new',created_at:'2026-01-02'}];
 const result=merge(previous,rows,'me');
 assert.equal(result.length,2);assert.equal(result[0].text,'older');assert.equal(result[1].mine,true);
});
test('direct message polling is scoped to current participants',()=>{
 assert.match(js,/sender_id\.eq\.'\+owner/);
 assert.match(js,/recipient_id\.eq\.'\+peer/);
 assert.match(js,/refreshMessages\(true\)/);
 assert.match(js,/limit=100/);
});
test('confirmed writes are not reported as failed when reload fails',async()=>{
 const start=js.indexOf('async function writeAndReload('),end=js.indexOf('function mergeMessages(',start);
 let writes=0,notice='';
 const fn=vm.runInNewContext(js.slice(start,end)+'\nwriteAndReload',{db:async()=>{writes++},loadAll:async()=>{throw Error('offline')},notify:m=>{notice=m}});
 await fn('doubts','POST',{});assert.equal(writes,1);assert.match(notice,/Saved, but refresh failed/);
});
test('API timeout covers response read and clears timer',()=>{
 assert.match(js,/new AbortController/);assert.match(js,/signal:controller.signal/);assert.match(js,/finally\{clearTimeout\(timer\)/);
});

test('reset removes prior dashboard identity and faculty controls',()=>{
 const elements=new Map(),stat={textContent:'27'};
 const document={getElementById(id){if(!elements.has(id))elements.set(id,{hidden:false,value:'old',textContent:'old',style:{},classList:{remove(){}},replaceChildren(){},addEventListener(){}});return elements.get(id);},querySelectorAll(q){return q.includes('.stat-num')?[stat]:[];}};
 const context=vm.createContext({document,window:{},setInterval(){},closeAI(){},doubts:[],notices:[],polls:[],contacts:[],resources:[],isTeacher:true,activeContact:3,doubtFilter:'mine'});
 new vm.Script(js).runInContext(context);
 assert.equal(stat.textContent,'—');assert.equal(elements.get('roleName').textContent,'');assert.equal(elements.get('postNoticeBtn').style.display,'none');assert.equal(elements.get('dmInput').disabled,true);assert.equal(context.doubtFilter,'all');
});
