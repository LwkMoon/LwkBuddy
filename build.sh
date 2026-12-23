#!/bin/sh
# Builds him. "sh build.sh" for this PC, "sh build.sh setup" to also make the file you give to friends.
cd "$(dirname "$0")/src-tauri" || exit 1
# Leaves this PC's user name out of the finished program.
home=$(cygpath -w "$HOME" 2>/dev/null || echo "$HOME")
export RUSTFLAGS="--remap-path-prefix=$home=~"
# A lower priority, so the PC stays usable meanwhile.
nice -n 8 cargo build --release -j 2 || exit 1
[ "$1" = setup ] || exit 0
out=$(cargo metadata --no-deps --format-version 1 | sed 's/.*"target_directory":"\([^"]*\)".*/\1/;s/\\\\/\//g')
mkdir -p ../dist && cp "$out/release/lwkbuddy.exe" ../dist/LwkBuddy-Setup.exe && echo "made dist/LwkBuddy-Setup.exe"
