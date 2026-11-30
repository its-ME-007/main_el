# Worker-scaling benchmark: how far parallel evaluation scales on this laptop (16 cores / 24 threads, 15.7 GB).
# urban.parallel, macro, baseline + 15 candidates = 16 scenarios (hebbal_tt has only ~20 selected, and 16 splits
# evenly over every P), P = 1,2,4,8,16, for hebbal_tt then baiyappanahalli_tt. ~5-6 h: run overnight, plugged in.
# Separate from run_tt_parallel.ps1: writes sim\bench_scale\ and parallel_scale.csv, the P=1,2,4 results stay intact.
# Free RAM is sampled every 60 s to data\overnight\tt_scaling_ram.txt (the likely limit at P=16).
# Run in the background:
#   cd D:\7_main_el\backend; Start-Process powershell -WindowStyle Minimized -ArgumentList '-ExecutionPolicy Bypass -File .\run_tt_scaling.ps1'
# Progress: data\overnight\tt_<area>_progress.txt ; rerun to resume (finished P rounds are reused).
# If P=16 fails (out of memory), rerun with "2,4,8" in $W below: the finished rounds are kept.
. "$PSScriptRoot\run_tt_common.ps1"
Remove-Item Env:FLYOVER_RATE, Env:OTHER_RATE, Env:SPEEDS, Env:DURATION, Env:MODE -ErrorAction SilentlyContinue
$W = "2,4,8,16"

$ram = Start-Job -ArgumentList (Resolve-Path $Log).Path {
    param($log)
    while ($true) {
        $os = Get-CimInstance Win32_OperatingSystem
        $line = "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') free_GB=$([math]::Round($os.FreePhysicalMemory / 1MB, 2))"
        Add-Content "$log\tt_scaling_ram.txt" $line
        Start-Sleep 60
    }
}

foreach ($A in "hebbal_tt", "baiyappanahalli_tt") {
    $ratesFile = "$Log\tt_${A}_rates.txt"   # baiyappanahalli_tt: the demand level its re-validation settled on
    if (Test-Path $ratesFile) {
        $env:FLYOVER_RATE, $env:OTHER_RATE = (Get-Content $ratesFile | Select-Object -First 1).Split(",")
    }
    [Tt.Power]::SetThreadExecutionState([uint32]"0x80000001") | Out-Null   # Finish-Run of the previous area cleared it
    Start-Run $A
    Note $A "RAM sampler job $($ram.Id) -> $Log\tt_scaling_ram.txt"
    Step $A "12_scaling" "uv run python -u -m urban.parallel $A --n 15 --workers $W --tag _scale"
    Remove-Item Env:FLYOVER_RATE, Env:OTHER_RATE -ErrorAction SilentlyContinue
    Finish-Run $A
}
Stop-Job $ram; Remove-Job $ram
