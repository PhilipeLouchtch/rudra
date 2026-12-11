/*
 * Rudra GNOME Extension
 * Copyright (C) 2026 NarkAgni
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with this program. If not, see <https://www.gnu.org/licenses/>.
 */

import St from 'gi://St';
import GLib from 'gi://GLib';
import Mtk from 'gi://Mtk';
import Pango from 'gi://Pango';
import Shell from 'gi://Shell';
import Clutter from 'gi://Clutter';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import { ensureActorVisibleInScrollView } from 'resource:///org/gnome/shell/misc/animationUtils.js';

import { searchApps, getAppById } from '../search/AppSearch.js';
import { HistoryManager } from '../services/HistoryManager.js';

const ICON_SIZE = 32;
const SEARCH_DELAY_MS = 60;
// Accent colour of the light palette (matches stylesheet.css).
const HIGHLIGHT_COLOR = '#1c71d8';

const MOD_MASK = Clutter.ModifierType.SHIFT_MASK |
    Clutter.ModifierType.CONTROL_MASK |
    Clutter.ModifierType.MOD1_MASK |
    Clutter.ModifierType.SUPER_MASK |
    Clutter.ModifierType.HYPER_MASK |
    Clutter.ModifierType.META_MASK;

const ACCEL_MODS = {
    shift: Clutter.ModifierType.SHIFT_MASK,
    control: Clutter.ModifierType.CONTROL_MASK,
    ctrl: Clutter.ModifierType.CONTROL_MASK,
    primary: Clutter.ModifierType.CONTROL_MASK,
    alt: Clutter.ModifierType.MOD1_MASK,
    mod1: Clutter.ModifierType.MOD1_MASK,
    super: Clutter.ModifierType.SUPER_MASK,
    hyper: Clutter.ModifierType.HYPER_MASK,
    meta: Clutter.ModifierType.META_MASK,
};

function escapeMarkup(str) {
    return GLib.markup_escape_text(str ?? '', -1);
}

/* Returns the indices of the characters in `text` that match `query`. */
function matchedIndices(text, query) {
    if (!query) return [];
    const t = text.toLowerCase();
    const q = query.toLowerCase();

    const pos = t.indexOf(q);
    if (pos !== -1)
        return Array.from({ length: q.length }, (_, i) => pos + i);

    // Fuzzy: highlight characters in order.
    const out = [];
    let ti = 0;
    for (const ch of q) {
        ti = t.indexOf(ch, ti);
        if (ti === -1) return [];
        out.push(ti++);
    }
    return out;
}

function highlightMarkup(text, query) {
    const idx = new Set(matchedIndices(text, query));
    if (idx.size === 0) return escapeMarkup(text);
    let out = '';
    let open = false;
    for (let i = 0; i < text.length; i++) {
        const hit = idx.has(i);
        if (hit && !open) { out += `<span foreground="${HIGHLIGHT_COLOR}" weight="bold">`; open = true; }
        if (!hit && open) { out += '</span>'; open = false; }
        out += escapeMarkup(text[i]);
    }
    if (open) out += '</span>';
    // Clutter lets the label colour override a colour span that starts at
    // index 0, so lead with a zero-width space.
    return `\u200b${out}`;
}

export class LauncherUI {
    constructor(settings) {
        this._settings = settings;
        HistoryManager.init(settings);

        this._isOpen = false;
        this._grab = null;
        this._results = [];
        this._rows = [];
        this._selected = -1;
        this._query = '';
        this._completion = '';
        this._updatingEntry = false;
        this._searchId = 0;
        this._focusId = 0;

        this._buildUI();
        this._applyStyle();
        this._parseToggleAccel();

        this._settingsId = this._settings.connect('changed', (_s, key) => {
            if (key === 'toggle-launcher')
                this._parseToggleAccel();
            else if (key !== 'search-history')
                this._applyStyle();
        });

        this._overviewId = Main.overview.connect('showing', () => this.close());
    }

    /* ---------------------------------------------------------------- UI */

    _buildUI() {
        // Full-screen, invisible overlay that catches clicks outside the box.
        this._overlay = new St.Widget({
            style_class: 'rudra-overlay',
            visible: false,
            reactive: true,
            layout_manager: new Clutter.FixedLayout(),
        });
        this._overlay.add_constraint(new Clutter.BindConstraint({
            source: global.stage,
            coordinate: Clutter.BindCoordinate.ALL,
        }));
        this._overlay.connect('button-press-event', (_a, event) => {
            if (!this._settings.get_boolean('close-on-outside-click'))
                return Clutter.EVENT_PROPAGATE;
            const [x, y] = event.get_coords();
            const [bx, by] = this._box.get_transformed_position();
            const [bw, bh] = this._box.get_transformed_size();
            if (x < bx || x > bx + bw || y < by || y > by + bh) {
                this.close();
                return Clutter.EVENT_STOP;
            }
            return Clutter.EVENT_PROPAGATE;
        });

        this._box = new St.BoxLayout({
            style_class: 'rudra-box',
            orientation: Clutter.Orientation.VERTICAL,
            reactive: true,
        });

        // Entry with a "ghost" completion label stacked underneath it.
        const entryStack = new St.Widget({
            style_class: 'rudra-entry-stack',
            layout_manager: new Clutter.BinLayout(),
            x_expand: true,
            clip_to_allocation: true,
        });

        this._ghost = new St.Label({
            style_class: 'rudra-ghost',
            x_expand: true,
            y_align: Clutter.ActorAlign.CENTER,
            visible: false,
        });
        this._ghost.clutter_text.ellipsize = Pango.EllipsizeMode.END;

        this._entry = new St.Entry({
            style_class: 'rudra-entry',
            hint_text: 'Search apps…',
            can_focus: true,
            x_expand: true,
            y_align: Clutter.ActorAlign.CENTER,
        });
        entryStack.add_child(this._ghost);
        entryStack.add_child(this._entry);

        const header = new St.BoxLayout({
            style_class: 'rudra-header',
            orientation: Clutter.Orientation.HORIZONTAL,
            x_expand: true,
        });
        this._searchIcon = new St.Icon({
            style_class: 'rudra-search-icon',
            icon_name: 'system-search-symbolic',
            y_align: Clutter.ActorAlign.CENTER,
        });
        header.add_child(this._searchIcon);
        header.add_child(entryStack);

        this._separator = new St.Widget({ style_class: 'rudra-separator', visible: false });

        this._list = new St.BoxLayout({
            style_class: 'rudra-list',
            orientation: Clutter.Orientation.VERTICAL,
            x_expand: true,
        });
        this._scroll = new St.ScrollView({
            style_class: 'rudra-scroll',
            hscrollbar_policy: St.PolicyType.NEVER,
            vscrollbar_policy: St.PolicyType.AUTOMATIC,
            overlay_scrollbars: true,
            x_expand: true,
            visible: false,
        });
        this._scroll.set_child(this._list);

        this._emptyLabel = new St.Label({
            style_class: 'rudra-empty',
            text: 'No matching apps',
            visible: false,
        });

        this._box.add_child(header);
        this._box.add_child(this._separator);
        this._box.add_child(this._scroll);
        this._box.add_child(this._emptyLabel);
        this._overlay.add_child(this._box);

        Main.layoutManager.uiGroup.add_child(this._overlay);

        const text = this._entry.clutter_text;
        text.connect('text-changed', () => this._onTextChanged());
        text.connect('key-press-event', (_a, event) => this._onKeyPress(event));
        text.connect('activate', () => this._activateSelected());
    }

    _fontInfo() {
        let family = 'Sans';
        let size = 12;
        try {
            const fd = Pango.FontDescription.from_string(this._settings.get_string('font-name'));
            if (fd.get_family()) family = fd.get_family();
            const s = fd.get_size() / (fd.get_size_is_absolute() ? 1 : Pango.SCALE);
            if (s > 0) size = s;
        } catch { }
        return { family: family.replace(/"/g, ''), size };
    }

    _applyStyle() {
        const { family, size } = this._fontInfo();
        const radius = this._settings.get_int('corner-radius');
        const width = this._settings.get_int('launcher-width');

        this._spacing = this._settings.get_int('result-spacing');
        this._font = `font-family: "${family}"; font-size: ${size}pt;`;
        this._entryFont = `font-family: "${family}"; font-size: ${size + 5}pt;`;

        this._box.set_width(width);
        this._box.set_style(`border-radius: ${radius}px;`);
        this._entry.set_style(this._entryFont);
        this._ghost.set_style(this._entryFont);
        this._searchIcon.set_icon_size(Math.round((size + 5) * 1.6));
        this._emptyLabel.set_style(this._font);

        const innerRadius = Math.max(0, Math.min(radius - 8, 12));
        this._rowRadius = `border-radius: ${innerRadius}px;`;

        if (this._isOpen) {
            this._position();
            this._renderResults();
        }
    }

    _position() {
        const [px, py] = global.get_pointer();
        const rect = new Mtk.Rectangle({ x: px, y: py, width: 1, height: 1 });
        let monitor = global.display.get_monitor_index_for_rect(rect);
        if (monitor < 0) monitor = global.display.get_primary_monitor();
        const geo = global.display.get_monitor_geometry(monitor);
        const width = Math.min(this._settings.get_int('launcher-width'), geo.width - 40);
        this._box.set_width(width);
        this._box.set_position(
            Math.floor(geo.x + (geo.width - width) / 2),
            Math.floor(geo.y + geo.height * 0.22));
    }

    /* ----------------------------------------------------------- shortcut */

    _parseToggleAccel() {
        this._toggleKey = null;
        this._toggleMods = 0;
        const accel = this._settings.get_strv('toggle-launcher')[0];
        if (!accel) return;

        let mods = 0;
        const key = accel.replace(/<([^>]+)>/g, (_m, name) => {
            mods |= ACCEL_MODS[name.toLowerCase()] ?? 0;
            return '';
        });
        const keyvals = [key, key.toLowerCase(), key.toUpperCase()]
            .map(k => Clutter[`KEY_${k}`])
            .filter(k => k !== undefined && k !== Clutter.KEY_VoidSymbol);
        if (keyvals.length === 0) return;
        this._toggleKey = new Set(keyvals);
        this._toggleMods = mods;
    }

    _isToggleShortcut(event) {
        if (!this._toggleKey) return false;
        const mods = event.get_state() & MOD_MASK;
        return this._toggleKey.has(event.get_key_symbol()) && mods === this._toggleMods;
    }

    /* ------------------------------------------------------------ search */

    _onTextChanged() {
        if (this._updatingEntry) return;
        this._query = this._entry.get_text();
        this._ghost.hide();

        if (this._searchId) GLib.source_remove(this._searchId);
        this._searchId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, SEARCH_DELAY_MS, () => {
            this._searchId = 0;
            this._search();
            return GLib.SOURCE_REMOVE;
        });
    }

    _search() {
        const query = this._query.trim();
        const max = this._settings.get_int('max-results');

        if (query === '') {
            this._results = this._settings.get_boolean('show-recent-apps')
                ? HistoryManager.getRecentIds(max).map(getAppById).filter(Boolean)
                : [];
        } else {
            this._results = searchApps(query, max,
                this._settings.get_boolean('enable-fuzzy-search'));
        }
        this._renderResults();
    }

    _renderResults() {
        this._list.destroy_all_children();
        this._rows = [];

        const query = this._query.trim();
        const hasResults = this._results.length > 0;

        this._scroll.visible = hasResults;
        this._separator.visible = hasResults || query !== '';
        this._emptyLabel.visible = !hasResults && query !== '';

        this._results.forEach((app, i) => {
            const row = this._createRow(app, i, query);
            this._list.add_child(row);
            this._rows.push(row);
        });

        this._selected = -1;
        if (hasResults) this._select(0);
        this._updateScrollHeight();
        this._updateCompletion();
    }

    _createRow(app, index, query) {
        const row = new St.Button({
            style_class: 'rudra-row',
            style: `${this._rowRadius} margin: ${this._spacing}px 0;`,
            x_expand: true,
            can_focus: false,
            reactive: true,
            track_hover: true,
        });

        const content = new St.BoxLayout({
            style_class: 'rudra-row-content',
            orientation: Clutter.Orientation.HORIZONTAL,
            x_expand: true,
        });

        const icon = new St.Icon({
            style_class: 'rudra-row-icon',
            icon_size: ICON_SIZE,
            y_align: Clutter.ActorAlign.CENTER,
        });
        if (app.icon) icon.gicon = app.icon;
        else icon.icon_name = 'application-x-executable';
        content.add_child(icon);

        const textCol = new St.BoxLayout({
            style_class: 'rudra-row-text',
            orientation: Clutter.Orientation.VERTICAL,
            x_expand: true,
            y_align: Clutter.ActorAlign.CENTER,
        });

        const name = new St.Label({ style_class: 'rudra-row-name', style: this._font });
        name.clutter_text.ellipsize = Pango.EllipsizeMode.END;
        name.clutter_text.set_markup(highlightMarkup(app.name, query));
        textCol.add_child(name);

        let desc = app.description || '';
        if (app.isSetting) desc = desc ? `Settings · ${desc}` : 'Settings';
        if (desc) {
            const { family, size } = this._fontInfo();
            const descLabel = new St.Label({
                style_class: 'rudra-row-desc',
                style: `font-family: "${family}"; font-size: ${Math.max(7, size * 0.82).toFixed(1)}pt;`,
                text: desc.replace(/\s+/g, ' '),
            });
            descLabel.clutter_text.ellipsize = Pango.EllipsizeMode.END;
            textCol.add_child(descLabel);
        }
        content.add_child(textCol);
        row.set_child(content);

        row.connect('clicked', () => {
            this._select(index);
            this._activateSelected();
        });
        return row;
    }

    _updateScrollHeight() {
        if (this._rows.length === 0) return;
        const visible = Math.min(this._settings.get_int('visible-results'), this._rows.length);
        const width = this._box.width || this._settings.get_int('launcher-width');
        const [, rowH] = this._rows[0].get_preferred_height(width);
        const listPadding = this._list.get_theme_node().get_vertical_padding();
        const height = Math.ceil(visible * (rowH + 2 * this._spacing) + listPadding);
        this._scroll.set_height(height);
    }

    _select(index) {
        if (this._rows.length === 0) return;
        index = Math.max(0, Math.min(index, this._rows.length - 1));
        if (this._selected >= 0 && this._rows[this._selected])
            this._rows[this._selected].remove_style_pseudo_class('selected');
        this._selected = index;
        const row = this._rows[index];
        row.add_style_pseudo_class('selected');
        ensureActorVisibleInScrollView(this._scroll, row);
        this._updateCompletion();
    }

    /* Inline completion: show the rest of the selected app's name greyed out. */
    _updateCompletion() {
        this._completion = '';
        this._ghost.hide();

        const typed = this._entry.get_text();
        const app = this._results[this._selected];
        if (!typed || !app) return;
        if (!app.name.toLowerCase().startsWith(typed.toLowerCase()) || app.name.length === typed.length)
            return;

        this._completion = app.name;

        // Draw only the untyped remainder, starting exactly where the entry's
        // text ends.
        const text = this._entry.clutter_text;
        const [ok, endX] = text.position_to_coords(-1);
        if (!ok) return;
        const [textX] = text.get_transformed_position();
        const [stackX] = this._ghost.get_parent().get_transformed_position();
        this._ghost.set_text(app.name.slice(typed.length));
        this._ghost.translation_x = Math.round(textX - stackX + endX);
        this._ghost.show();
    }

    _acceptCompletion() {
        if (!this._completion) return false;
        const text = this._entry.clutter_text;
        if (text.get_cursor_position() !== -1 && text.get_cursor_position() < text.get_text().length)
            return false;
        this._updatingEntry = true;
        this._entry.set_text(this._completion);
        text.set_cursor_position(-1);
        this._updatingEntry = false;
        this._query = this._completion;
        this._completion = '';
        this._ghost.hide();
        return true;
    }

    _onKeyPress(event) {
        const sym = event.get_key_symbol();

        if (sym === Clutter.KEY_Escape || this._isToggleShortcut(event)) {
            this.close();
            return Clutter.EVENT_STOP;
        }

        switch (sym) {
        case Clutter.KEY_Down:
        case Clutter.KEY_KP_Down:
            this._select(this._selected + 1);
            return Clutter.EVENT_STOP;
        case Clutter.KEY_Up:
        case Clutter.KEY_KP_Up:
            this._select(this._selected - 1);
            return Clutter.EVENT_STOP;
        case Clutter.KEY_Page_Down:
            this._select(this._selected + this._settings.get_int('visible-results'));
            return Clutter.EVENT_STOP;
        case Clutter.KEY_Page_Up:
            this._select(this._selected - this._settings.get_int('visible-results'));
            return Clutter.EVENT_STOP;
        case Clutter.KEY_Tab:
        case Clutter.KEY_Right:
            if (this._acceptCompletion()) return Clutter.EVENT_STOP;
            if (sym === Clutter.KEY_Tab) {
                this._select(this._selected + 1);
                return Clutter.EVENT_STOP;
            }
            return Clutter.EVENT_PROPAGATE;
        case Clutter.KEY_ISO_Left_Tab:
            this._select(this._selected - 1);
            return Clutter.EVENT_STOP;
        case Clutter.KEY_Return:
        case Clutter.KEY_KP_Enter:
        case Clutter.KEY_ISO_Enter:
            this._activateSelected();
            return Clutter.EVENT_STOP;
        }
        return Clutter.EVENT_PROPAGATE;
    }

    _activateSelected() {
        // Flush a pending search so Enter right after typing launches the
        // right app.
        if (this._searchId) {
            GLib.source_remove(this._searchId);
            this._searchId = 0;
            this._search();
        }
        const app = this._results[this._selected];
        if (!app) return;

        HistoryManager.record(app.id);
        this.close();

        try {
            const shellApp = Shell.AppSystem.get_default().lookup_app(app.id);
            if (shellApp) {
                shellApp.activate();
            } else {
                const ctx = global.create_app_launch_context(0, -1);
                app.appInfo.launch([], ctx);
            }
        } catch (e) {
            console.error(`Rudra: failed to launch ${app.id}:`, e);
            Main.notifyError('Rudra', `Could not launch ${app.name}: ${e.message}`);
        }
    }

    /* ------------------------------------------------------- open/close */

    toggle() {
        if (this._isOpen) this.close();
        else this.open();
    }

    open() {
        if (this._isOpen || Main.overview.visible) return;

        this._grab = Main.pushModal(this._overlay, { actionMode: Shell.ActionMode.POPUP });
        this._isOpen = true;

        this._updatingEntry = true;
        this._entry.set_text('');
        this._updatingEntry = false;
        this._query = '';

        this._position();
        this._overlay.show();
        Main.layoutManager.uiGroup.set_child_above_sibling(this._overlay, null);
        this._search();

        this._focusId = GLib.idle_add(GLib.PRIORITY_DEFAULT, () => {
            this._focusId = 0;
            if (this._isOpen) this._entry.grab_key_focus();
            return GLib.SOURCE_REMOVE;
        });
    }

    close() {
        if (!this._isOpen) return;
        this._isOpen = false;

        if (this._searchId) { GLib.source_remove(this._searchId); this._searchId = 0; }
        if (this._focusId) { GLib.source_remove(this._focusId); this._focusId = 0; }

        if (this._grab) {
            Main.popModal(this._grab);
            this._grab = null;
        }

        this._overlay.hide();
        this._ghost.hide();
        this._completion = '';
        this._results = [];
        this._list.destroy_all_children();
        this._rows = [];
        this._selected = -1;
    }

    destroy() {
        this.close();
        if (this._settingsId) { this._settings.disconnect(this._settingsId); this._settingsId = 0; }
        if (this._overviewId) { Main.overview.disconnect(this._overviewId); this._overviewId = 0; }
        this._overlay.destroy();
        this._overlay = null;
        HistoryManager.destroy();
        this._settings = null;
    }
}
