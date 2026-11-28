# Gestienda — Reparación del arranque de Electron

Este incremento no cambia la base de datos ni el código de ventas, apartados o estadísticas.

## Qué cambia

- En **desarrollo** (`npm start`), Electron inicia el servidor con `node` instalado en Windows en lugar de ejecutar el proceso gráfico de Electron como Node. Requiere Node 22+; ya se comprobó en el proyecto con Node 24.
- En **aplicación instalada**, sigue utilizando el ejecutable interno de Electron para no depender de Node externo.
- Los mensajes estándar y los errores del backend se guardan en `logs/inicio-backend.log`, dentro del directorio de datos de Gestienda (se muestra la ruta exacta al fallar).
- Si el backend falla, se ve un resumen del error real en lugar de un mensaje genérico.
- Se conserva la carpeta de datos SQLite existente; no se borra ni se migra automáticamente.

## Comandos en Windows PowerShell

Cierra Gestienda. Desde la raíz del repositorio, instala el ZIP con `node instalar_fix_arranque_electron.mjs --verificar` y luego `node instalar_fix_arranque_electron.mjs` (siempre desde la raíz; el instalador debe estar extraído en otra carpeta, ver instrucciones de chat).

Comprueba las dependencias y compilación:

```powershell
cd 'C:\Proyecto 1\SOFTFORGE-GESTIENDA\backend'
npm ci
cd '..\frontend'
npm run build
cd '..\desktop'
node --test tests/backendStartup.test.cjs tests/printContract.test.cjs tests/integracion.test.cjs tests/empaquetado.test.cjs
npm start
```

Si vuelve a fallar, copia **el texto del error** que ahora muestra Electron o las últimas 40 líneas del archivo `inicio-backend.log` indicado en el cuadro de error (revisa y oculta cualquier dato privado antes de compartirlo).

**No vuelvas a ejecutar `npm run dist:win` hasta que `npm start` pueda abrir la aplicación y cargar `/api/health`.**

Para empaquetar, `desktop/package.json` incluye el archivo `backendLauncher.cjs`. El `.exe` definitivo se valida solamente al instalarlo y ejecutarlo en Windows.
