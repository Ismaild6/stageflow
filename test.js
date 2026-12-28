import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'stageflow-test-'));
const port=18347;
const proc=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:String(port),DATA_FILE:path.join(dir,'boards.json')},stdio:['ignore','pipe','pipe']});
try {
  await new Promise((resolve,reject)=>{proc.stdout.once('data',resolve);proc.once('error',reject);proc.once('exit',n=>reject(Error('Server exited '+n)))});
  const base='http://localhost:'+port;
  const rpc=async(method,params={})=>(await fetch(base+'/mcp',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})})).json();
  assert.equal((await rpc('initialize',{protocolVersion:'2025-03-26'})).result.serverInfo.name,'stageflow');
  assert.equal((await rpc('tools/list')).result.tools.length,4);
  const call=async(name,args)=>JSON.parse((await rpc('tools/call',{name,arguments:args})).result.content[0].text);
  const board=await call('create_board',{title:'Launch event',venue:'Hall A',cues:[{name:'Lights up',time:'09:00',owner:'AV'}]});
  assert.ok(board.url.includes(board.id));
  const updated=await call('update_board',{id:board.id,title:'Launch event',venue:'Hall A',cues:[{name:'Lights up',done:true}]});
  assert.equal(updated.cues[0].done,true);
  assert.equal((await call('get_board',{id:board.id})).cues[0].done,true);
  assert.equal((await call('list_boards',{}))[0].id,board.id);
  assert.equal((await (await fetch(base+'/api/boards')).json())[0].cues[0].done,true);
  assert.equal((await fetch(base+'/')).status,200);
  const res=await fetch(base+'/api/boards',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({id:board.id,title:'Edited',cues:[{name:'Music'}]})});
  assert.equal((await res.json()).title,'Edited');
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir,'boards.json'),'utf8'))[0].title,'Edited');
  console.log('Passed: MCP initialization, tools, creation, editing, listing, page and persistence.');
} finally {proc.kill();fs.rmSync(dir,{recursive:true,force:true});}
