#!/bin/sh
# Builds him. "sh build.sh" for this PC, "sh build.sh setup" to also make the two files a release needs.
cd "$(dirname "$0")/src-tauri" || exit 1
# Leaves this PC's user name out of the finished program.
home=$(cygpath -w "$HOME" 2>/dev/null || echo "$HOME")
export RUSTFLAGS="--remap-path-prefix=$home=~"
# A lower priority, so the PC stays usable meanwhile.
nice -n 8 cargo build --release -j 2 || exit 1
[ "$1" = setup ] || exit 0
out=$(cargo metadata --no-deps --format-version 1 | sed 's/.*"target_directory":"\([^"]*\)".*/\1/;s/\\\\/\//g')
file=../dist/LwkBuddy-Setup.exe
mkdir -p ../dist && cp "$out/release/lwkbuddy.exe" $file || exit 1
# The ones out there read this to find out about a newer one. The lines come from docs/new.txt.
version=$(sed -n 's/^version = "\(.*\)"/\1/p' Cargo.toml | head -1)
notes=$(tr -d '\r' < ../docs/new.txt | sed '/^ *$/d;s/\\/\\\\/g;s/"/\\"/g;s/.*/"&"/' | paste -sd, -)
printf '{"version":"%s","size":%s,"sha256":"%s","notes":[%s]}\n' "$version" "$(wc -c < $file | tr -d ' ')" "$(sha256sum $file | cut -c1-64)" "$notes" > ../dist/update.json
echo "made dist/LwkBuddy-Setup.exe and dist/update.json. Attach both to the release."
