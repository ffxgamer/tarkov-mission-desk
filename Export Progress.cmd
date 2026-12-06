@echo off
python "%USERPROFILE%\.codex\skills\tarkov-pve-quests\scripts\read_quest_events.py" > "%~dp0tarkov-pve-progress.json"
if errorlevel 1 (
  echo Export failed.
) else (
  echo Exported tarkov-pve-progress.json beside this script.
)
pause