# scripts

Helper scripts. None of them is needed to use PrivMeet through the desktop app; they are for running the
stack without it, for measuring, and for development.

| Script | What it does |
|---|---|
| `privmeet.sh`, `privmeet.ps1` | Start, stop, update and inspect the Docker stack without the desktop app: `up`, `down`, `logs`, `update`, `status` (Linux/macOS and Windows). `up` adds `compose.gpu.yml` when `nvidia-smi` works. |
| `download_models.sh` | Download the sherpa-onnx speaker-diarization models for a local run without Docker. Safe to re-run. |
| `bench.sh` | Process one recording several times through a fresh `privmeet-server` and report the peak memory and time of each run; the numbers in `docs/BENCHMARKS.md` come from it. |
| `mem.py` | Read a process tree's RSS and PSS now, or its peak until a meeting is done; used by `bench.sh`. |
| `render-slides.sh` | Render `report/PrivMeet_Final_Presentation.pptx` to one 1920x1080 JPEG per slide in `site/slides/`, for the website's slideshow. Needs LibreOffice and Poppler, or a Docker image with both (`SLIDES_DOCKER_IMAGE`). |
| `legacy/cleanup-old-backend.sh`, `.ps1` | Only for a checkout that once ran the old Python backend: moves what is still useful into `native/server/data` and deletes the rest (about 9 GB). The git hooks in `.githooks` run it after a pull when `backend/` exists. |
