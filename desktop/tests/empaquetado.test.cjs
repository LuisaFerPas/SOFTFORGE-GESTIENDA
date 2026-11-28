const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const r=path.resolve(__dirname,'..');
const p=JSON.parse(fs.readFileSync(path.join(r,'package.json'),'utf8'));
test('SD-203: Electron contiene un instalador Windows NSIS',()=>{
  assert.ok(p.build.win.target.includes('nsis'));
  assert.ok(p.scripts['dist:win']);
});
test('SD-203: paquete incluye backend y frontend offline',()=>{
  assert.ok(p.build.extraResources.some(x=>x.to==='backend'));
  assert.ok(p.build.extraResources.some(x=>x.to==='web'));
});
test('SD-203: configuración excluye credenciales y bases de desarrollo',()=>{
  const b=p.build.extraResources.find(x=>x.to==='backend');
  assert.ok(b.filter.includes('!**/.env'));
  assert.ok(b.filter.includes('!**/*.db'));
});
test('SD-203: Electron no expone Node al frontend',()=>{
  const main=fs.readFileSync(path.join(r,'main.cjs'),'utf8');
  assert.match(main,/contextIsolation:\s*true/);
  assert.match(main,/nodeIntegration:\s*false/);
  assert.match(main,/127\.0\.0\.1/);
});
