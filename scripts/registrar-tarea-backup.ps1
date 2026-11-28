<#
.SYNOPSIS
  Registra la tarea diaria de respaldo automático de Gestienda en Windows 10.
.DESCRIPTION
  Configura el Programador de Tareas de Windows para ejecutar backup-db.bat
  todos los días al cierre del negocio (por defecto 20:30).
#>
param(
  [string]$HoraCierre = "20:30",
  [string]$NombreTarea = "Gestienda_Backup_Diario_OneDrive"
)

$ErrorActionPreference = "Stop"

$RaizProyecto = Split-Path -Parent $PSScriptRoot
$ScriptBackup = Join-Path $RaizProyecto "backup-db.bat"

if (-not (Test-Path $ScriptBackup)) {
  throw "No se encontró el script de respaldo en: $ScriptBackup"
}

$Accion = New-ScheduledTaskAction -Execute "cmd.exe" -Argument "/c `"$ScriptBackup`"" -WorkingDirectory $RaizProyecto
$Desencadenador = New-ScheduledTaskTrigger -Daily -At $HoraCierre
$Configuracion = New-ScheduledTaskSettingsSet `
  -StartWhenAvailable `
  -AllowStartIfOnBatteries `
  -DontStopIfGoingOnBatteries `
  -ExecutionTimeLimit (New-TimeSpan -Minutes 10)

Register-ScheduledTask `
  -TaskName $NombreTarea `
  -Action $Accion `
  -Trigger $Desencadenador `
  -Settings $Configuracion `
  -Description "Respaldo diario automático de la base de datos SQLite de Gestienda hacia OneDrive." `
  -Force | Out-Null

Write-Host "[Gestienda Backup] Tarea '$NombreTarea' registrada exitosamente para las $HoraCierre todos los días." -ForegroundColor Green
Write-Host "[Gestienda Backup] Puedes probarla ahora ejecutando: Start-ScheduledTask -TaskName '$NombreTarea'"
