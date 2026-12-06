#!/usr/bin/env bash
# Open local SSH port forwards for remote AnnounceIt development.
# Run this on your local machine, not on the remote dev host.

set -euo pipefail

usage() {
  cat <<'EOF'
Usage: dev-tunnel.sh [--with-supabase] [--shell] <ssh-destination>

Starts an SSH connection that forwards AnnounceIt's development ports from the
remote host to localhost. Unless --shell is given, the connection is tunnel-only
(-N); keep it running while you develop and press Ctrl+C to close it.

Options:
  --with-supabase  Also forward local Supabase service ports 54321-54324.
  --shell          Open an interactive remote shell in addition to forwarding.
  -h, --help       Show this help.

Examples:
  ./scripts/dev-tunnel.sh adam@devbox
  ./scripts/dev-tunnel.sh --with-supabase announceit-dev
  ./scripts/dev-tunnel.sh --shell adam@100.x.y.z

For custom SSH users, keys, ports, or hostnames, define an alias in your local
~/.ssh/config and pass that alias as <ssh-destination>.

Forwarded services:
  Dashboard       http://localhost:5173
  Admin           http://localhost:5174
  API worker      http://localhost:8787
  Widget runtime  http://localhost:8788
  UI mockups      http://localhost:8471

With --with-supabase:
  Supabase API    http://localhost:54321
  Postgres        localhost:54322
  Studio          http://localhost:54323
  Inbucket email  http://localhost:54324
EOF
}

with_supabase=false
interactive_shell=false

while (($# > 0)); do
  case "$1" in
    --with-supabase)
      with_supabase=true
      shift
      ;;
    --shell)
      interactive_shell=true
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    --)
      shift
      break
      ;;
    -*)
      echo "Unknown option: $1" >&2
      usage >&2
      exit 2
      ;;
    *)
      break
      ;;
  esac
done

if [[ $# -ne 1 ]]; then
  usage >&2
  exit 2
fi

destination=$1

labels=("Dashboard" "Admin" "API worker" "Widget runtime" "UI mockups")
ports=(5173 5174 8787 8788 8471)

if [[ "$with_supabase" == true ]]; then
  labels+=("Supabase API" "Supabase Postgres" "Supabase Studio" "Supabase Inbucket")
  ports+=(54321 54322 54323 54324)
fi

ssh_args=(
  -o ExitOnForwardFailure=yes
  -o ServerAliveInterval=30
  -o ServerAliveCountMax=3
)

if [[ "$interactive_shell" == false ]]; then
  # No remote command or terminal is needed for a dedicated tunnel connection.
  ssh_args+=(-N -T)
fi

for i in "${!ports[@]}"; do
  port=${ports[$i]}
  # The mockup server binds IPv4 loopback only; forward to 127.0.0.1 explicitly
  # so ssh does not try ::1 first and get refused. Other services dual-bind.
  if ((port == 8471)); then
    ssh_args+=(-L "${port}:127.0.0.1:${port}")
  else
    ssh_args+=(-L "${port}:localhost:${port}")
  fi
done

echo "Forwarding AnnounceIt development ports through ${destination}:"
for i in "${!ports[@]}"; do
  if ((ports[i] == 54322)); then
    printf '  %-18s localhost:%s\n' "${labels[$i]}" "${ports[$i]}"
  else
    printf '  %-18s http://localhost:%s\n' "${labels[$i]}" "${ports[$i]}"
  fi
done

if [[ "$interactive_shell" == true ]]; then
  echo "The tunnel remains available until the remote shell exits."
else
  echo "Tunnel-only mode. Keep this process running; press Ctrl+C to stop."
fi

exec ssh "${ssh_args[@]}" "$destination"
