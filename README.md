# gnome-tails

A lightweight GNOME Shell extension that polls for new outbound network connections and shows a desktop notification for each one — a dead-simple Little Snitch style monitor, right from the top bar.

Tested and built for **GNOME Shell 47–49** on **Debian 13 (Trixie)**.

![gnome-tails top bar indicator and live log dropdown](docs/images/screenshot.png)

---

## Features

- **Top Bar Indicator:** `network-transmit-receive` icon in the status area.
- **Connection Monitoring:** Polls `ss -tunap` every 5s for new `ESTAB` connections.
- **Per-Process Icons:** Each dropdown row shows the process icon (resolved via `Gio.AppInfo` from your system icon theme) on the left before the connection text.
- **Desktop Notifications:** One notification per new connection (`gnome-tails: <process>`).
- **Live log dropdown:** Open the indicator to see a timestamped list of the last 10 connections, Little Snitch style. Each row starts with the process icon:
  - `🌐  14:30:05  Firefox  →  1.1.1.1:443` — outbound (you connected to them).
  - `🌐  14:32:10  Mail  ←  203.0.113.7:51234` — inbound (they connected to you).
- **Clear History:** Menu item to reset the seen set and history.
- **Non-blocking Execution:** Uses asynchronous subprocesses (`Gio.Subprocess`) to keep the shell fluid.
- **State persistence:** Seen connections are saved to `~/.local/share/gnome-tails/seen.json`.
- **UTC Military Time:** All timestamps are in UTC `HH:mm:ss` format.

---

## Prerequisites

None — `ss` and `notify-send` are expected to be on `PATH`. Clipboard copy uses the shell's built-in `St.Clipboard` API, no external tools needed. No root, no operators, no auth flows.

---

## Installation & Setup

### Development Setup (Symlink)

Symlink the local `src/` directory to GNOME Shell's extension folder:

```bash
make dev
```

> **Important:** GNOME Shell only indexes new extension directories on startup. You must **log out and log back in** (or press **Alt+F2**, type `r`, Enter on X11) after running `make dev` for the first time.

After logging back in, enable the extension:

```bash
make enable
```

> **Note:** If `disable-user-extensions` is set to `true` in dconf, user extensions are blocked globally. Disable it first:
> ```bash
> gsettings set org.gnome.shell disable-user-extensions false
> ```

### Packaged Install

To build a standalone zip archive and install it directly via the shell manager:

```bash
make install
```

---

## Makefile Targets

| Target | Description |
|---|---|
| `make dev` | Symlinks `src/` to `~/.local/share/gnome-shell/extensions/` |
| `make pack` | Bundles the source into a `.shell-extension.zip` |
| `make install` | Packs and installs the archive via `gnome-extensions` |
| `make enable` | Enables the extension |
| `make disable` | Disables the extension |
| `make clean` | Removes packaged archives and cleans symlinks |

---

## Project Structure

```text
gnome-tails/
├── Makefile
├── README.md
├── .gitignore
└── src/
    ├── extension.js
    └── metadata.json
```

---

## Debugging

To monitor real-time extension output and catch errors:

```bash
journalctl -f -o cat /usr/bin/gnome-shell | grep -i "gnome-tails"
```

Seen-connection state lives at `~/.local/share/gnome-tails/seen.json`.
