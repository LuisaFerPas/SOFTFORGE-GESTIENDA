const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const raiz=path.resolve(__dirname,'..');
function existe(r){ return fs.existsSync(path.join(raiz,r)); }
const pkg=JSON.parse(fs.readFileSync(path.join(__dirname,'package.json'),'utf8'));
assert.ok(pkg.build?.extraResources?.some(x=>x.to==='web'),'Falta frontend para el .exe');
assert.ok(pkg.build?.extraResources?.some(x=>x.to==='backend'),'Falta backend para el .exe');
assert.ok(pkg.build?.win?.target?.includes('nsis'),'Se requiere NSIS');
for(const ruta of ['desktop/main.cjs','desktop/preload.cjs','backend/src/server.js',
  'backend/src/modulos/reportes/servicios/EstadisticasService.js'])
  assert.ok(existe(ruta),`No existe ${ruta}`);
if(!existe('frontend/dist/index.html')){
  console.error('Falta frontend/dist/index.html. Ejecuta: cd frontend && npm run build');
  process.exitCode=1;
}else console.log('Preparación de Electron verificada. Falta instalar y probar el .exe en Windows.');
