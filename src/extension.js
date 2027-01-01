// SPDX-FileCopyrightText: 2026 ...
// SPDX-License-Identifier: GPL-2.0-or-later

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Clutter from 'gi://Clutter';
import St from 'gi://St';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';
import { Extension, gettext as _ } from 'resource:///org/gnome/shell/extensions/extension.js';

const POLL_SECONDS = 5;
const MAX_RECENT = 10;
const STATE_FILE = GLib.build_filenamev([
    GLib.get_user_data_dir(),
    'gnome-tails',
    'seen.json'
]);


export default class NetWatchExtension extends Extension {
    enable() {
        this._enabled = true;
        this._seen = this._loadSeen();
        this._recent = [];
        this._recentItems = [];
        this._iconCache = new Map();

        this._indicator = new PanelMenu.Button(0.0, _('NetWatch'));
        const icon = new St.Icon({
            icon_name: 'network-transmit-receive-symbolic',
            style_class: 'system-status-icon',
            icon_size: 16,
        });
        this._indicator.add_child(icon);

        const clearItem = new PopupMenu.PopupImageMenuItem(_('Clear History'), 'user-trash-symbolic', {
            reactive: true,
        });
        clearItem.connect('activate', () => this._clearHistory());
        clearItem._icon.style_class = 'system-status-icon';
        clearItem._icon.icon_size = 14;

        this._indicator.menu.addMenuItem(clearItem);
        this._indicator.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());

        this._indicator.menu.connect('open-state-changed', (_, isOpen) => {
            if (isOpen) this._buildRecent();
        });

        Main.panel.addToStatusArea(this.uuid, this._indicator);

        this._poll();
        this._seedRecent();
        this._pollId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, POLL_SECONDS, () => {
            if (!this._enabled) return GLib.SOURCE_REMOVE;
            this._poll();
            return GLib.SOURCE_CONTINUE;
        });
    }

    _seedRecent() {
        if (!this._enabled || this._seen.size === 0) return;

        try {
            const [ok, stdout] = GLib.spawn_command_line_sync('ss -tunap --no-header');
            if (!ok || !stdout) return;

            const text = new TextDecoder().decode(stdout);
            for (const line of text.trim().split('\n')) {
                const conn = this._parseLine(line);
                if (!conn || conn.state !== 'ESTAB') continue;
                if (this._isLoopback(conn.peer)) continue;

                const key = `${conn.process}:${conn.peer}`;
                if (this._seen.has(key)) {
                    this._recent.unshift(conn);
                    if (this._recent.length > MAX_RECENT) this._recent.length = MAX_RECENT;
                }
            }
        } catch (e) {}
    }


    _loadSeen() {
        try {
            const [ok, contents] = GLib.file_get_contents(STATE_FILE);
            if (ok) {
                const text = new TextDecoder().decode(contents);
                return new Set(JSON.parse(text));
            }
        } catch (e) {}
        return new Set();
    }

    _saveSeen() {
        try {
            GLib.file_set_contents(STATE_FILE, JSON.stringify([...this._seen]));
        } catch (e) {}
    }

    _poll() {
        if (!this._enabled) return;
        this._runCommand(['ss', '-tunap', '--no-header'], (stdout) => {
            if (!this._enabled) return;
            if (!stdout) return;
            for (const line of stdout.trim().split('\n')) {
                const conn = this._parseLine(line);
                if (!conn || conn.state !== 'ESTAB') continue;
                if (this._isLoopback(conn.peer)) continue;

                const key = `${conn.process}:${conn.peer}`;
                if (this._seen.has(key)) continue;

                this._seen.add(key);
                this._saveSeen();
                this._recent.unshift(conn);
                if (this._recent.length > MAX_RECENT) this._recent.length = MAX_RECENT;
                this._notify(conn);
            }
        });
    }

    _parseLine(line) {
        const m = line.match(/^(\S+)\s+(\S+)\s+\S+\s+\S+\s+(\S+)\s+(\S+).*users:\(\(\"([^\"]+)\",pid=/);
        if (!m) return null;

        const localPort = Number(m[3].split(':').pop());
        const peerPort = Number(m[4].split(':').pop());
        const outbound = localPort > peerPort;

        return {
            proto: m[1],
            state: m[2],
            local: m[3],
            peer: m[4],
            process: m[5] || '?',
            outbound,
            time: new Date().toISOString().substr(11, 8), // UTC military time HH:mm:ss
        };
    }

    _isLoopback(addr) {
        return addr.startsWith('127.') || addr.startsWith('[::1]') || addr === '::1';
    }

    _getAppIcon(processName) {
        if (!processName || processName === '?') return 'application-x-executable';

        if (this._iconCache.has(processName)) {
            return this._iconCache.get(processName);
        }

        let icon = null;
        const apps = Gio.AppInfo.get_all();
        for (const app of apps) {
            const appId = app.get_id() || '';
            const name = app.get_name() || '';
            const executable = app.get_executable() || '';

            // Match by executable basename (e.g. "chrome" from "/usr/bin/chrome")
            const exeBase = executable.split('/').pop();
            if (exeBase.toLowerCase() === processName.toLowerCase()) {
                icon = app.get_icon();
                break;
            }
            // Match by app ID prefix (e.g. "google-chrome.desktop" contains "chrome")
            if (appId.toLowerCase().includes(processName.toLowerCase())) {
                icon = app.get_icon();
                break;
            }
            // Match by app name (e.g. "Google Chrome" contains "chrome")
            if (name.toLowerCase().includes(processName.toLowerCase())) {
                icon = app.get_icon();
                break;
            }
        }

        if (!icon) icon = 'application-x-executable';
        this._iconCache.set(processName, icon);
        return icon;
    }

    _notify(conn) {
        if (!this._enabled) return;
        const title = `gnome-tails: ${conn.process}`;
        const body = `${conn.time} ${conn.process} ${conn.outbound ? '→' : '←'} ${conn.peer}`;
        try {
            if (Main.notify) Main.notify(title, body);
        } catch (e) {}
    }

    _connLabel(conn) {
        const arrow = conn.outbound ? '→' : '←';
        const foreground = conn.outbound ? '#8ab78a' : '#b78a8a'; // outbound soft green, inbound soft red
        return {
            text: `${conn.time}  ${conn.process}  ${arrow}  ${conn.peer}`,
            markup: `${conn.time}  ${conn.process}  <span foreground="${foreground}">${arrow}</span>  ${conn.peer}`
        };
    }

    _buildRecent() {
        if (!this._enabled || !this._indicator) return;

        this._recentItems.forEach(i => i.destroy());
        this._recentItems = [];

        const header = new PopupMenu.PopupMenuItem(
            _(`Connections: ${this._seen.size}`),
            { reactive: false }
        );
        this._indicator.menu.addMenuItem(header);
        this._recentItems.push(header);

        if (this._recent.length === 0) {
            const item = new PopupMenu.PopupMenuItem(_('No recent connections'), { reactive: false });
            this._indicator.menu.addMenuItem(item);
            this._recentItems.push(item);
            return;
        }

        for (const conn of this._recent) {
            const icon = this._getAppIcon(conn.process);
            const label = this._connLabel(conn);

            const item = new PopupMenu.PopupImageMenuItem(
                label.text,
                icon,
                { reactive: true }
            );
            try {
                item.label.clutter_text.set_markup(label.markup);
            } catch (e) {
                item.label.text = label.text;
            }
            item._icon.style_class = 'system-status-icon';
            item._icon.icon_size = 14;

            // Click to copy the peer address (ip:port) to the clipboard via St.Clipboard (no external tools)
            item.connect('activate', () => {
                try {
                    St.Clipboard.get_default().set_text(St.ClipboardType.CLIPBOARD, conn.peer, -1);
                    this._notify({ process: 'gnome-tails', time: '', outbound: false, peer: `Copied: ${conn.peer}` });
                } catch (e) {
                    this._notify({ process: 'gnome-tails', time: '', outbound: false, peer: `Error: ${e.message}` });
                }
            });

            this._indicator.menu.addMenuItem(item);
            this._recentItems.push(item);
        }
    }

    _clearHistory() {
        if (!this._enabled) return;
        this._recent = [];
        this._seen.clear();
        this._saveSeen();
        this._buildRecent();
    }

    _runCommand(argv, callback) {
        const bin = GLib.find_program_in_path(argv[0]) || `/usr/bin/${argv[0]}`;
        const cmd = [bin, ...argv.slice(1)];
        try {
            const proc = new Gio.Subprocess({
                argv: cmd,
                flags: Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_PIPE,
            });
            proc.init(null);
            proc.communicate_utf8_async(null, null, (proc, res) => {
                try {
                    const [, stdout] = proc.communicate_utf8_finish(res);
                    if (callback) callback(stdout);
                } catch (e) {}
            });
        } catch (e) {}
    }

    disable() {
        this._enabled = false;
        if (this._pollId) {
            GLib.source_remove(this._pollId);
            this._pollId = null;
        }
        this._recentItems.forEach(i => i.destroy());
        this._recentItems = [];
        if (this._indicator) {
            this._indicator.destroy();
            this._indicator = null;
        }
    }
}
