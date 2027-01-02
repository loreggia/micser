#!/bin/bash
# Runs a command that installs packages with apt-get, but makes apt only download them. For CI on Linux.
#
#   apt-download.sh <folder for the .deb files> <command> [arguments]
#
# The cloud provider's mirror is sometimes very slow, and apt only switches mirrors on errors
# (actions/runner-images#14823). So the first attempts are cut off, which is safe while nothing is installed, and the next
# ones use archive.ubuntu.com and keep the finished files.
set -euo pipefail

archives=$1
shift

config=$(mktemp)
chmod 644 "$config"
cat > "$config" <<CONF
Dir::Cache::archives "$archives";
APT::Get::Download-Only "true";
APT::Keep-Downloaded-Packages "true";
CONF

# the command runs as root because "timeout" couldn't stop a sudo it starts
for attempt in 1 2; do
  if sudo env APT_CONFIG="$config" timeout --kill-after=10 120 "$@"; then exit 0; fi
  echo "::warning::Attempt $attempt to download the packages failed or took longer than 2 minutes"
  sudo sed -i -E '/(azure|ec2)\.archive\.ubuntu\.com/d' /etc/apt/apt-mirrors.txt
done

sudo env APT_CONFIG="$config" "$@"
