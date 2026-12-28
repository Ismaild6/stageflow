import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';

const root = path.dirname(fileURLToPath(import.meta.url));
const dataFile = process.env.DATA_FILE || path.join(root, 'boards.json');
const read = () => fs.existsSync(dataFile) ? JSON.parse(fs.readFileSync(dataFile, 'utf8')) : [];
function write(boards) {
  fs.mkdirSync(path.dirname(dataFile), { recursive: true });
  fs.writeFileSync(dataFile + '.tmp', JSON.stringify(boards, null, 2));
  fs.renameSync(dataFile + '.tmp', dataFile);
}
function validate(input) {
  if (!input || typeof input.title !== 'string' || !input.title.trim()) throw Error('A board title is required.');
  if (!Array.isArray(input.cues) || !input.cues.length || input.cues.length > 100) throw Error('Provide 1 to 100 cues.');
  return { title: input.title.trim().slice(0, 150), venue: String(input.venue || '').slice(0, 150),
    cues: input.cues.map(c => {
      if (!c || typeof c.name !== 'string' || !c.name.trim()) throw Error('Each cue needs a name.');
      return { name: c.name.slice(0, 150), time: String(c.time || '').slice(0, 30), owner: String(c.owner || '').slice(0, 100), notes: String(c.notes || '').slice(0, 500), done: !!c.done };
    }) };
}
function create(input) {
  const board = { id: randomUUID(), ...validate(input), updated: new Date().toISOString() };
  const boards = read(); boards.push(board); write(boards); return board;
}
function update(id, input) {
  const boards = read(), index = boards.findIndex(b => b.id === id);
  if (index < 0) throw Error('Board not found.');
  boards[index] = { id, ...validate(input), updated: new Date().toISOString() };
  write(boards); return boards[index];
}
const cueSchema = { type:'object', properties:{name:{type:'string'},time:{type:'string'},owner:{type:'string'},notes:{type:'string'},done:{type:'boolean'}}, required:['name'] };
const fields = { title:{type:'string'}, venue:{type:'string'}, cues:{type:'array',items:cueSchema} };
const tools = [
  {name:'create_board',description:'Publish an event run-of-show board.',inputSchema:{type:'object',properties:fields,required:['title','cues']}},
  {name:'list_boards',description:'List published event boards.',inputSchema:{type:'object',properties:{}}},
  {name:'get_board',description:'Get the current details and cues of one published board by ID.',inputSchema:{type:'object',properties:{id:{type:'string'}},required:['id']}},
  {name:'update_board',description:'Replace the details and cues of an existing board.',inputSchema:{type:'object',properties:{id:{type:'string'},...fields},required:['id','title','cues']}}
];
function rpc(message, origin) {
  const {id,method,params = {}} = message;
  const reply = result => ({jsonrpc:'2.0',id,result});
  if (id === undefined) return null;
  if (method === 'initialize') return reply({protocolVersion: ['2024-11-05','2025-03-26','2025-06-18','2025-11-25'].includes(params.protocolVersion) ? params.protocolVersion : '2025-03-26', capabilities:{tools:{}},serverInfo:{name:'stageflow',version:'1.0.0'}});
  if (method === 'ping') return reply({});
  if (method === 'tools/list') return reply({tools});
  if (method === 'tools/call') {
    try {
      const a = params.arguments || {};
      let result;
      if (params.name === 'create_board') result = create(a);
      else if (params.name === 'list_boards') result = read();
      else if (params.name === 'get_board') {
        result = read().find(b => b.id === a.id);
        if (!result) throw Error('Board not found.');
      }
      else if (params.name === 'update_board') result = update(a.id,a);
      else throw Error('Unknown tool.');
      const enrich = b => ({...b,url:origin + '/?board=' + b.id});
      result = Array.isArray(result) ? result.map(enrich) : enrich(result);
      return reply({content:[{type:'text',text:JSON.stringify(result)}]});
    } catch (e) { return reply({isError:true,content:[{type:'text',text:e.message}]}); }
  }
  return {jsonrpc:'2.0',id,error:{code:-32601,message:'Method not found'}};
}
const page = fs.readFileSync(path.join(root,'index.html'),'utf8');
const server = http.createServer(async (req,res) => {
  const url = new URL(req.url,'http://localhost');
  const send = (status,body,type='application/json') => {res.writeHead(status,{'Content-Type':type});res.end(type==='application/json' ? JSON.stringify(body) : body);};
  try {
    if (req.method === 'GET' && url.pathname === '/') return send(200,page,'text/html; charset=utf-8');
    if (req.method === 'GET' && url.pathname === '/api/boards') return send(200,read());
    if (req.method === 'GET' && url.pathname === '/mcp') {res.writeHead(405);return res.end();}
    if (req.method !== 'POST' || !['/mcp','/api/boards'].includes(url.pathname)) return send(404,{error:'Not found'});
    let body = ''; for await (const chunk of req) {body += chunk; if(body.length > 1000000) return send(413,{error:'Request too large'});}
    const input = JSON.parse(body);
    if (url.pathname === '/mcp') {
      const origin = process.env.PUBLIC_URL?.replace(/\/$/,'') || 'http://' + req.headers.host;
      const result = rpc(input,origin);
      if (!result) {res.writeHead(202);return res.end();}
      return send(200,result);
    }
    return send(200,input.id ? update(input.id,input) : create(input));
  } catch(e) {return send(400,{error:e.message});}
});
server.listen(process.env.PORT || 3000, '0.0.0.0', () => console.log('Stageflow listening on port ' + (process.env.PORT || 3000)));
