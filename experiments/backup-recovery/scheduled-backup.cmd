@echo off
setlocal

set "BACKUP_DIR=%USERPROFILE%\SouqHubBackups"

if not exist "%BACKUP_DIR%" mkdir "%BACKUP_DIR%"

for /f %%i in ('powershell -NoProfile -Command "Get-Date -Format yyyyMMdd_HHmmss"') do set "STAMP=%%i"

if not defined STAMP exit /b 1

set "FILE=%BACKUP_DIR%\backup_%STAMP%.sql"

docker exec souqhub-backup-lab sh -c "MYSQL_PWD=$MYSQL_ROOT_PASSWORD mysqldump -u root --single-transaction --source-data=2 --set-gtid-purged=OFF --no-tablespaces --databases souqhub_backup_lab" > "%FILE%.tmp"

if errorlevel 1 goto failed

findstr /C:"Dump completed" "%FILE%.tmp" >nul
if errorlevel 1 goto failed

move /Y "%FILE%.tmp" "%FILE%" >nul
if errorlevel 1 goto failed

echo [%STAMP%] SUCCESS >> "%BACKUP_DIR%\backup.log"
echo Backup completed successfully.
echo %FILE%
exit /b 0

:failed
echo [%STAMP%] FAILED >> "%BACKUP_DIR%\backup.log"
echo Backup failed.
exit /b 1