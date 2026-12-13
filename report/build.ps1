# Builds report/main.pdf with MiKTeX's XeLaTeX (three passes for the contents and lists).
# Run from anywhere: powershell -ExecutionPolicy Bypass -File report\build.ps1
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot
foreach ($pass in 1..3) {
    xelatex -interaction=nonstopmode -halt-on-error main.tex | Out-Null
    if ($LASTEXITCODE -ne 0) {
        Get-Content main.log -Tail 40
        Write-Host "BUILD FAILED on pass $pass"
        exit 1
    }
}
$pages = (Select-String -Path main.log -Pattern "Output written on main.pdf \((\d+) pages").Matches.Groups[1].Value
Write-Host "BUILD OK: main.pdf, $pages pages"
