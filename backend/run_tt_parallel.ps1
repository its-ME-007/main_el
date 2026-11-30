# Phase 5 parallel benchmark (urban.parallel: macro, baseline + 16 candidates, P = 1,2,4) for the TomTom-speed
# areas hebbal_tt and baiyappanahalli_tt, then re-export so parallel.json reaches the UI. ~1-1.5 h total.
# Run in the background from any PowerShell window:
#   cd D:\7_main_el\backend; Start-Process powershell -WindowStyle Minimized -ArgumentList '-ExecutionPolicy Bypass -File .\run_tt_parallel.ps1'
# Progress: data\overnight\tt_<area>_progress.txt ; rerun the same command to resume (finished P rounds are reused).
# Uses the same lock as run_tt_*.ps1, so it waits if one of those is still simulating.
. "$PSScriptRoot\run_tt_common.ps1"
Remove-Item Env:FLYOVER_RATE, Env:OTHER_RATE, Env:SPEEDS, Env:DURATION, Env:MODE -ErrorAction SilentlyContinue

foreach ($A in "hebbal_tt", "baiyappanahalli_tt") {
    $ratesFile = "$Log\tt_${A}_rates.txt"   # baiyappanahalli_tt: the demand level its re-validation settled on
    if (Test-Path $ratesFile) {
        $env:FLYOVER_RATE, $env:OTHER_RATE = (Get-Content $ratesFile | Select-Object -First 1).Split(",")
    }
    [Tt.Power]::SetThreadExecutionState([uint32]"0x80000001") | Out-Null   # Finish-Run of the previous area cleared it
    Start-Run $A
    Step $A "10_parallel" "uv run python -u -m urban.parallel $A --n 16 --workers 2,4"
    Step $A "11_export"   "uv run python -u -m urban.export $A"
    Remove-Item Env:FLYOVER_RATE, Env:OTHER_RATE -ErrorAction SilentlyContinue
    Finish-Run $A
}
