#!/bin/sh
# PrivMeet installer for Linux: installs Docker when it is missing, then the PrivMeet desktop app.
#
#   curl -fsSL https://privmeet.olittechnologies.co.in/install.sh | sh
#
# Options:
#   --version vX.Y.Z   install that release instead of the newest one
#   --docker-only      only install and start Docker (the desktop app runs this, as root)
#   --user NAME        the user to add to the docker group (default: the one who ran sudo)
#
# Debian / Ubuntu get the .deb, Arch-based systems the pacman package, everything else the
# AppImage in ~/.local/bin. Docker comes from the distribution's own packages; only a
# distribution this script does not know falls back to Docker's get.docker.com script.
# Everything is inside main(), so a download cut short runs nothing.

set -eu

REPO="kashish1809/PrivMeet"
FALLBACK_TAG="v0.1.3"

say() { printf '\033[1;35m==>\033[0m %s\n' "$*"; }
warn() { printf '\033[1;33mwarning:\033[0m %s\n' "$*" >&2; }
die() { printf '\033[1;31merror:\033[0m %s\n' "$*" >&2; exit 1; }
have() { command -v "$1" >/dev/null 2>&1; }

# Run as root: directly when we are root, else through sudo.
as_root() {
  if [ "$(id -u)" -eq 0 ]; then
    "$@"
  elif have sudo; then
    sudo "$@"
  else
    die "This step needs root and sudo is not installed: $*"
  fi
}

fetch() { # fetch URL FILE
  if have curl; then
    curl -fsSL --retry 3 -o "$2" "$1"
  elif have wget; then
    wget -q -O "$2" "$1"
  else
    die "Neither curl nor wget is installed."
  fi
}

fetch_text() { # fetch_text URL
  if have curl; then curl -fsSL --retry 3 "$1"; else wget -q -O - "$1"; fi
}

# ID and ID_LIKE from /etc/os-release, lower case, space separated.
distro() {
  [ -r /etc/os-release ] || { echo unknown; return; }
  # shellcheck disable=SC1091
  . /etc/os-release
  echo "${ID:-} ${ID_LIKE:-}" | tr '[:upper:]' '[:lower:]'
}

family() {
  d=$(distro)
  case " $d " in
    *" arch "*|*" cachyos "*|*" manjaro "*|*" endeavouros "*) echo arch ;;
    *" debian "*|*" ubuntu "*) echo debian ;;
    *" fedora "*|*" rhel "*|*" centos "*) echo fedora ;;
    *" opensuse"*|*" suse "*|*" sles "*) echo suse ;;
    *) echo other ;;
  esac
}

target_user() {
  if [ -n "${USER_ARG:-}" ]; then echo "$USER_ARG"
  elif [ -n "${SUDO_USER:-}" ]; then echo "$SUDO_USER"
  elif [ -n "${PKEXEC_UID:-}" ]; then getent passwd "$PKEXEC_UID" | cut -d: -f1
  else id -un
  fi
}

# --- Docker -----------------------------------------------------------------------------

apt_has() { apt-cache show "$1" >/dev/null 2>&1; }

install_docker() {
  fam=$(family)
  say "Installing Docker for $fam"
  case "$fam" in
    arch)
      as_root pacman -S --needed --noconfirm docker docker-compose ;;
    debian)
      as_root apt-get update -qq
      compose=""
      for pkg in docker-compose-v2 docker-compose-plugin docker-compose; do
        if apt_has "$pkg"; then compose=$pkg; break; fi
      done
      # shellcheck disable=SC2086
      as_root env DEBIAN_FRONTEND=noninteractive apt-get install -y docker.io $compose ;;
    fedora)
      as_root dnf install -y moby-engine docker-compose ;;
    suse)
      as_root zypper --non-interactive install docker docker-compose ;;
    *)
      warn "Unknown distribution; using Docker's install script from get.docker.com"
      tmp=$(mktemp)
      fetch https://get.docker.com "$tmp"
      as_root sh "$tmp"
      rm -f "$tmp" ;;
  esac
}

start_docker() {
  user=$(target_user)
  if have systemctl; then
    as_root systemctl enable --now docker.service || as_root systemctl start docker || true
  fi
  if [ -n "$user" ] && [ "$user" != root ]; then
    as_root groupadd -f docker
    as_root usermod -aG docker "$user"
    # Group membership starts at the next login; until then give this user the socket, so
    # PrivMeet can start right away. The grant ends when Docker restarts.
    if have setfacl && [ -S /var/run/docker.sock ]; then
      as_root setfacl -m "u:$user:rw" /var/run/docker.sock || true
    fi
  fi
}

ensure_docker() {
  if have docker && docker compose version >/dev/null 2>&1; then
    say "Docker is already installed: $(docker --version)"
  else
    install_docker
  fi
  start_docker
  have docker || die "Docker did not install. See https://docs.docker.com/engine/install/"
}

# --- PrivMeet -----------------------------------------------------------------------------

latest_tag() {
  # The newest stable release. /releases/latest skips pre-releases, so a test build such as
  # 0.1.1-rc1 is never installed over 0.1.0. It answers 404 while no stable release exists;
  # only then take the newest pre-release.
  tag=$(fetch_text "https://api.github.com/repos/$REPO/releases/latest" 2>/dev/null \
    | sed -n 's/.*"tag_name": *"\([^"]*\)".*/\1/p' | head -n 1) || true
  if [ -z "${tag:-}" ]; then
    tag=$(fetch_text "https://api.github.com/repos/$REPO/releases?per_page=1" 2>/dev/null \
      | sed -n 's/.*"tag_name": *"\([^"]*\)".*/\1/p' | head -n 1) || true
  fi
  echo "${tag:-$FALLBACK_TAG}"
}

# The download URL of the first asset of release $1 whose name matches the grep pattern $2.
asset_url() {
  fetch_text "https://api.github.com/repos/$REPO/releases/tags/$1" \
    | sed -n 's/.*"browser_download_url": *"\([^"]*\)".*/\1/p' \
    | grep -E "$2" | head -n 1
}

install_app() {
  tag=${TAG:-$(latest_tag)}
  fam=$(family)
  arch=$(uname -m)
  [ "$arch" = x86_64 ] || die "PrivMeet builds are for x86_64; this machine is $arch."
  tmp=$(mktemp -d)
  trap 'rm -rf "$tmp"' EXIT
  say "Installing PrivMeet $tag"
  case "$fam" in
    debian)
      url=$(asset_url "$tag" '_amd64\.deb$') || true
      [ -n "${url:-}" ] || die "No .deb in release $tag."
      fetch "$url" "$tmp/privmeet.deb"
      as_root env DEBIAN_FRONTEND=noninteractive apt-get install -y "$tmp/privmeet.deb" ;;
    arch)
      url=$(asset_url "$tag" 'privmeet-bin-.*\.pkg\.tar\.zst$') || true
      [ -n "${url:-}" ] || die "No Arch package in release $tag."
      fetch "$url" "$tmp/privmeet-bin.pkg.tar.zst"
      as_root pacman -U --needed --noconfirm "$tmp/privmeet-bin.pkg.tar.zst" ;;
    *)
      url=$(asset_url "$tag" '_amd64\.AppImage$') || true
      [ -n "${url:-}" ] || die "No AppImage in release $tag."
      mkdir -p "$HOME/.local/bin" "$HOME/.local/share/applications"
      fetch "$url" "$HOME/.local/bin/PrivMeet.AppImage"
      chmod +x "$HOME/.local/bin/PrivMeet.AppImage"
      cat > "$HOME/.local/share/applications/privmeet.desktop" <<EOF
[Desktop Entry]
Type=Application
Name=PrivMeet
Comment=Self-hosted AI meeting notes
Exec=$HOME/.local/bin/PrivMeet.AppImage
Categories=AudioVideo;Office;
Terminal=false
EOF
      say "Installed to ~/.local/bin/PrivMeet.AppImage" ;;
  esac
}

main() {
  DOCKER_ONLY=0
  while [ $# -gt 0 ]; do
    case "$1" in
      --docker-only) DOCKER_ONLY=1 ;;
      --version) shift; TAG=${1:-} ;;
      --user) shift; USER_ARG=${1:-} ;;
      -h|--help) sed -n '2,13p' "$0"; exit 0 ;;
      *) die "Unknown option: $1" ;;
    esac
    shift
  done
  [ "$(uname -s)" = Linux ] || die "This installer is for Linux. Windows: download the installer from https://github.com/$REPO/releases"

  ensure_docker
  if [ "$DOCKER_ONLY" -eq 1 ]; then
    say "Docker is ready."
    exit 0
  fi
  install_app
  say "Done. Open PrivMeet from your app menu."
  say "If Docker says 'permission denied' later, log out and back in once (docker group)."
}

main "$@"
