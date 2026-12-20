# Builds one copy of the report per student, whose Certificate names only that student, into
# report/per-person/. Everything else (cover, Declaration, chapters) is the same as main.pdf.
# Run from anywhere: powershell -ExecutionPolicy Bypass -File report\build-per-person.ps1
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot
$people = [ordered]@{
    "HM_Karthik"       = "HM Karthik (4JK24CI040)"
    "Harsha_GP"        = "Harsha GP (4JK24CI041)"
    "K_Vinayak_Kamath" = "K Vinayak Kamath (4JK24CI053)"
    "Kashish_R_Shetty" = "Kashish R Shetty (4JK24CI056)"
}
New-Item -ItemType Directory -Force per-person | Out-Null
foreach ($key in $people.Keys) {
    $job = "PrivMeet_Project_Report_$key"
    $tex = "\def\certificatestudents{\textbf{$($people[$key])}}\input{main}"
    foreach ($pass in 1..3) {
        xelatex -interaction=nonstopmode -halt-on-error "-jobname=$job" $tex | Out-Null
        if ($LASTEXITCODE -ne 0) {
            Get-Content "$job.log" -Tail 40
            Write-Host "BUILD FAILED for $key on pass $pass"
            exit 1
        }
    }
    Move-Item -Force "$job.pdf" "per-person\$job.pdf"
    Remove-Item "$job.aux", "$job.log", "$job.toc", "$job.lof", "$job.lot", "$job.out" -ErrorAction SilentlyContinue
    Write-Host "BUILD OK: per-person\$job.pdf"
}
