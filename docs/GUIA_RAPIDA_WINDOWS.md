# Instalación de Gestienda para Windows (SD-203)

## Requisitos de construcción (solo desarrollador)
Node.js 24, npm, Windows 10/11 x64, conexión para descargar dependencias por primera vez.

```powershell
cd "C:\Proyecto 1\SOFTFORGE-GESTIENDA\backend"
npm ci
cd ..\frontend
npm ci
npm run build
cd ..\desktop
npm install
node verificarEmpaquetado.cjs
npm run dist:win
```

## Instalar en el PC del negocio

1. Copiar el instalador `.exe` generado en `instaladores-gestienda`.
2. Ejecutarlo; elegir carpeta y completar el asistente.
3. Abrir Gestienda Don Mati desde el menú Inicio.
4. Realizar una venta de prueba, consultar facturas y seleccionar la impresora de Windows.
5. Conectar el lector USB y verificar lectura con Enter en Ventas y Apartados.
6. Verificar persistencia después de cerrar/reabrir el programa.
7. Cambiar las contraseñas predeterminadas antes de utilizar datos reales.

**Base de datos**: Electron guarda SQLite en su directorio de datos de usuario (Windows AppData); no copia automáticamente la BD de demostración. Hacer respaldo antes de una migración.

**Impresora**: instalar el driver del modelo físico y seleccionar papel de 80 mm. El diálogo de Windows permite elegir el dispositivo. La impresión silenciosa y el corte automático no se activan en esta versión.

**Comprobación obligatoria**: instalar en un Windows distinto de la máquina de desarrollo y verificar la creación de tickets. Antes de ese paso, SD-203 no puede marcarse plenamente validado.
