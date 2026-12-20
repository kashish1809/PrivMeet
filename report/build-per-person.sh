#!/usr/bin/env bash
# Builds one copy of the report per student, whose Certificate names only that student, into
# report/per-person/ (TeX Live), the Linux counterpart of build-per-person.ps1.
# Run from anywhere: report/build-per-person.sh
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p per-person
while IFS='|' read -r key name; do
  job="PrivMeet_Project_Report_$key"
  for pass in 1 2 3; do
    if ! xelatex -interaction=nonstopmode -halt-on-error -jobname="$job" \
        "\\def\\certificatestudents{\\textbf{$name}}\\input{main}" >/dev/null; then
      tail -40 "$job.log"; echo "BUILD FAILED for $key on pass $pass"; exit 1
    fi
  done
  mv -f "$job.pdf" "per-person/$job.pdf"
  rm -f "$job".{aux,log,toc,lof,lot,out}
  echo "BUILD OK: per-person/$job.pdf"
done <<'LIST'
HM_Karthik|HM Karthik (4JK24CI040)
Harsha_GP|Harsha GP (4JK24CI041)
K_Vinayak_Kamath|K Vinayak Kamath (4JK24CI053)
Kashish_R_Shetty|Kashish R Shetty (4JK24CI056)
LIST
