# GNOME NetWatch

A lightweight GNOME Shell extension that polls for new outbound network connections and shows a desktop notification for each one — a dead-simple Little Snitch style monitor, right from the top bar.

Tested and built for **GNOME Shell 47–49** on **Debian 13 (Trixie)**.

---

## Features

- **Top Bar Indicator:** `network-transmit-receive` icon in the status area.
- **Connection Monitoring:** Polls `ss -tunap` every 5s for new `ESTAB` connections.
- **Desktop Notifications:** One notification per new connection (`NetWatch: <process>`).
- **Live log dropdown:** Open the indicator to see a timestamped list of the last 10 connections, Little Snitch style. Each row starts with a directional icon:
  - `➔  12:15:00  Firefox  →  1.1.1.1:443` — outbound (you connected to them).
  - `➚  12:18:43  Mail  ←  203.0.113.7:51234` — inbound (they connected to you).
- **Clear History:** Menu item to reset the seen set and history.
- **Non-blocking Execution:** Uses asynchronous subprocesses (`Gio.Subprocess`) to keep the shell fluid.
- **State persistence:** Seen connections are saved to `~/.local/share/gnome-netwatch/seen.json`.

---

## Prerequisites

None — `ss` and `notify-send` are expected to be on `PATH`. No root, no operators, no auth flows.

---

## Installation & Setup

### Development Setup (Symlink)

Symlink the local `src/` directory to GNOME Shell's extension folder:

```bash
make dev
```

> **Important (First run on Wayland):** GNOME Shell only indexes new extension directories on startup. You must **log out and log back in** after running `make dev` for the first time.

After logging back in, enable the extension:

```bash
make enable
```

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
gnome-netwatch/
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
journalctl -f -o cat /usr/bin/gnome-shell | grep -i "netwatch"
```

Seen-connection state lives at `~/.local/share/gnome-netwatch/seen.json`.
