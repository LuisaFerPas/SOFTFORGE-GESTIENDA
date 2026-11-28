# Guía del Sistema de Backup SQLite y Sincronización con OneDrive

## 1. Arquitectura del Respaldo
El sistema utiliza SQLite en modo **WAL (*Write-Ahead Logging*)** para soportar consultas simultáneas desde la caja y dispositivos móviles. Por esta razón, copiar el archivo `gestienda.db` directamente mientras la aplicación está abierta podría dejar transacciones recientes fuera de la copia (`gestienda.db-wal`).

El script [`backup-db.bat`](../backup-db.bat) delega en [`backend/scripts/backup-sqlite.mjs`](../backend/scripts/backup-sqlite.mjs) para:
1. Localizar automáticamente la base de datos activa en orden de prioridad:
   - `%APPDATA%\Gestienda Don Mati\datos\gestienda.db` (aplicación Electron instalada en Windows).
   - `%APPDATA%\gestienda-desktop\datos\gestienda.db` (Electron en desarrollo).
   - `<raiz_proyecto>\gestienda.db` (backend local).
2. Ejecutar `VACUUM INTO` sobre la base activa para generar una instantánea atómica e independiente con marca de tiempo (`gestienda_YYYY-MM-DD_HH-mm-ss.db`), sin detener ni bloquear la caja.
3. Verificar la integridad del respaldo con `PRAGMA integrity_check;`.
4. Conservar los últimos **30 respaldos** y rotar los anteriores automáticamente.

---

## 2. Programación Automática en Windows 10

### Opción A — Registro automático con PowerShell (recomendado)
1. Abrir **PowerShell** en la carpeta del proyecto.
2. Ejecutar:
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\scripts\registrar-tarea-backup.ps1
   ```
3. Esto crea la tarea diaria `Gestienda_Backup_Diario_OneDrive` a las **20:30** (cierre del negocio), habilitando la opción *StartWhenAvailable* para que se ejecute al encender el PC si estuvo apagado a la hora programada.

### Opción B — Configuración manual en Programador de Tareas (`taskschd.msc`)
1. Presionar `Win + R`, escribir `taskschd.msc` y pulsar Enter.
2. En el panel derecho elegir **Crear tarea básica...**.
3. **Nombre:** `Gestienda_Backup_Diario_OneDrive`.
4. **Desencadenador:** **Diariamente** ➔ Hora: `20:30:00`.
5. **Acción:** **Iniciar un programa**:
   - **Programa o script:** ruta completa a `backup-db.bat`.
   - **Iniciar en (opcional):** ruta de la carpeta raíz de `SOFTFORGE-GESTIENDA`.
6. Al finalizar, abrir las **Propiedades** de la tarea ➔ pestaña **Configuración** y marcar:
   - *"Ejecutar la tarea lo antes posible después de perder un inicio programado"*.

---

## 3. Vinculación con OneDrive
1. El script detecta automáticamente la variable de entorno `%OneDrive%` (o `%USERPROFILE%\OneDrive`) y crea la carpeta:
   `%OneDrive%\Respaldos-Gestienda`
2. Asegurar en Windows 10 que OneDrive tenga sesión iniciada con la cuenta del negocio (*Variedades Don Mati*).
3. Hacer clic derecho sobre la carpeta `Respaldos-Gestienda` en el Explorador de Windows y seleccionar **Mantener siempre en este dispositivo**, verificando el ícono de **check verde** tras ejecutar `backup-db.bat`.
4. Esto cumple el respaldo en la nube (**RNF-08**) sin costo mensual de servidores externos y manteniendo la operación 100% offline en la tienda.

---

## 4. Procedimiento de Restauración ante Pérdida de Datos
1. **Cerrar por completo** Gestienda Don Mati (si está abierto).
2. Ubicar la copia más reciente y sana en `%OneDrive%\Respaldos-Gestienda\gestienda_YYYY-MM-DD_HH-mm-ss.db`.
3. Ejecutar desde consola en la carpeta del proyecto:
   ```powershell
   node backend\scripts\backup-sqlite.mjs --restore="%OneDrive%\Respaldos-Gestienda\gestienda_YYYY-MM-DD_HH-mm-ss.db"
   ```
   *(El script valida primero `PRAGMA integrity_check`, limpia archivos `-wal`/`-shm` corruptos previos y restaura el archivo principal).*
4. Abrir nuevamente Gestienda Don Mati y confirmar el inventario, historial de ventas y apartados.
