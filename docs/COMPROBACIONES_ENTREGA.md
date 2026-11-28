# SOFTFORGE — Gestienda | Cierre de Jira y publicación

Esta entrega **no modifica GitHub ni la base de datos**. Está diseñada para aplicar sobre
`feature/modulo-apartados` después de los incrementos de UX v4 e impresión.

## Qué incluye

- **SD-166 a SD-169**: se preservan el servicio y endpoint financiero ya desarrollados.
- **SD-170**: `backend/tests/estadisticas.test.js` con pruebas reales de finanzas, errores y roles.
- **SD-171**: se documenta una alternativa ligera y offline; biblioteca gráfica local sin nuevos paquetes npm. **La tarea pide instalar una biblioteca externa**: requiere aprobación del equipo si se acepta esta alternativa.
- **SD-172 / SD-173**: barras y distribución revisadas; se evitan `NaN%`, se agrupan categorías extensas y se muestran valores legibles.
- **SD-174**: pruebas HTTP de autorización para administrador, vendedor y sin sesión.
- **SD-175**: estado vacío cuando no existen ventas o ingresos válidos.
- **SD-198**: se conservan las mejoras responsive ya instaladas en el trabajo anterior. Se agregan casos límite de gráficas.
- **SD-193**: scripts y verificaciones de regresión; **se completa al ejecutar las pruebas de Windows y cerrar incidencias**.
- **SD-203**: Electron con NSIS, base de datos local, frontend offline y prueba de empaquetado; **el .exe no viene incluido**, debe generarse y probarse en Windows.

## Instalación

En PowerShell, desde la raíz del repositorio:

```powershell
node "C:\RUTA_AL_ZIP_EXTRAIDO\instalar_cierre_jira.mjs" --verificar
node "C:\RUTA_AL_ZIP_EXTRAIDO\instalar_cierre_jira.mjs"
```

Si el instalador encuentra una diferencia en un archivo existente se detendrá sin sobrescribirlo.
El respaldo se guarda en la carpeta Gestienda-Respaldos de tu usuario.

## Verificación

```powershell
cd "C:\Proyecto 1\SOFTFORGE-GESTIENDA\backend"
node --env-file=.env --test tests/estadisticas.test.js tests/estadisticasFinanciero.test.js

cd "C:\Proyecto 1\SOFTFORGE-GESTIENDA\frontend"
node --test tests/graficasCierre.test.mjs tests/apartadosUXV4.test.mjs tests/apartadosComponentesV4.test.mjs
npm run build

cd "C:\Proyecto 1\SOFTFORGE-GESTIENDA\desktop"
node --test tests/printContract.test.cjs tests/integracion.test.cjs tests/empaquetado.test.cjs
node verificarEmpaquetado.cjs
npm install
npm start
npm run dist:win
```

El instalador NSIS debe aparecer en `instaladores-gestienda` en la raíz del proyecto.
Prueba el .exe en Windows y comprueba arranque, ventas, Apartados e impresión con el hardware real.

## Git y publicación segura

1. `git branch --show-current`: debe indicar `feature/modulo-apartados`.
2. `git status --short`: revisar cambios; **no agregar `.env`, SQLite ni `node_modules`**.
3. `git fetch origin` y `git rev-list --left-right --count HEAD...origin/feature/modulo-apartados`.
4. Si Git está sincronizado y las pruebas pasan, `git add` solo de los archivos de código y pruebas previstos.
5. `git diff --cached --check` y `git diff --cached --stat`.
6. `git commit -m "test: cierra gráficos, acceso y entrega de escritorio"`.
7. `git fetch origin` y `git push origin feature/modulo-apartados` si el remoto no avanzó.

No uses `git push --force`. La rama es compartida.

## Límites no verificados en esta entrega

- Impresora de 80 mm: no se ha probado físicamente en este entorno; la aceptación del controlador de Windows no confirma que el papel salió correctamente.
- Corte automático ESC/POS: no implementado/validado.
- El instalador .exe no se ha ejecutado aquí (entorno Linux sin Windows).
- El archivo `estadisticas.test.js` depende de la instalación normal de `backend/node_modules` en tu PC.
- No se puede asegurar el 100 % de Jira sin comprobar los criterios de aceptación y obtener el cierre del equipo.
