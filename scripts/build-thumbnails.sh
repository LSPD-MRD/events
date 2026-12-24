#!/usr/bin/env bash
# Generate lightweight previews in the published site; original files stay untouched.
set -euo pipefail
site=${1:-_site}
source_dir="$site/public/uploads"
output_dir="$site/public/thumbnails"
mkdir -p "$output_dir"
[[ -d "$source_dir" ]] || exit 0
if command -v magick >/dev/null; then
  converter=magick
else
  converter=convert
fi
shopt -s nullglob
for image in "$source_dir"/*; do
  [[ -f "$image" ]] || continue
  name=${image##*/}
  case "${name,,}" in
    *.png|*.jpg|*.jpeg|*.webp|*.gif) ;;
    *) continue ;;
  esac
  for width in 480 960; do
    height=$((width * 9 / 16))
    output="$output_dir/$name-$width.webp"
    # First frame for GIFs: a static preview saves bandwidth. Never change the original.
    if ! "$converter" -limit memory 256MiB -limit map 512MiB "${image}[0]" \
      -auto-orient -resize "${width}x${height}^" -gravity center \
      -extent "${width}x${height}" -strip -quality 83 "$output"; then
      rm -f "$output"
      echo "::warning::Could not create thumbnail for $name; the original remains available."
    fi
  done
done
