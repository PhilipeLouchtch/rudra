#!/bin/bash
# Runs inside the container as the unprivileged user: installs Rudra and the
# helper extension, starts a headless GNOME Shell and waits for the helper.
set -euo pipefail

export XDG_RUNTIME_DIR=/tmp/xdg-runtime
mkdir -p "$XDG_RUNTIME_DIR" && chmod 700 "$XDG_RUNTIME_DIR"

ext_dir=~/.local/share/gnome-shell/extensions
mkdir -p "$ext_dir"
rm -rf "$ext_dir/rudra@narkagni" "$ext_dir/helper@rudra"
mkdir "$ext_dir/rudra@narkagni"
cp -r /src/extension.js /src/prefs.js /src/stylesheet.css /src/metadata.json \
      /src/icons /src/schemas /src/src "$ext_dir/rudra@narkagni/"
glib-compile-schemas "$ext_dir/rudra@narkagni/schemas"
cp -r /tools/helper@rudra "$ext_dir/"

dbus-run-session -- bash -c '
    gsettings set org.gnome.shell disable-user-extensions false
    # The helper must come first so that it is not restarted by Rudra.
    gsettings set org.gnome.shell enabled-extensions "[\"helper@rudra\", \"rudra@narkagni\"]"
    gsettings set org.gnome.shell welcome-dialog-last-shown-version "999"
    gsettings set org.gnome.desktop.interface color-scheme "prefer-light"
    # No session-related notification banners in the picture.
    gsettings set org.gnome.desktop.notifications show-banners false
    gsettings set org.gnome.desktop.screensaver lock-enabled false
    wallpaper=$(ls /usr/share/backgrounds/gnome/adwaita-l.* 2>/dev/null | head -n 1)
    if [ -n "$wallpaper" ]; then
        gsettings set org.gnome.desktop.background picture-uri "file://$wallpaper"
    fi

    gnome-shell --headless --virtual-monitor "$RUDRA_SHOT_MONITOR" > /out/shell.log 2>&1 &
    shell=$!
    for _ in $(seq 1 90); do
        [ -e /out/done ] && break
        sleep 1
    done
    kill $shell || true
'
