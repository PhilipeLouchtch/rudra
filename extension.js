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

import Meta from 'gi://Meta';
import Shell from 'gi://Shell';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import { Extension } from 'resource:///org/gnome/shell/extensions/extension.js';

import { LauncherUI } from './src/ui/LauncherUI.js';
import { cleanupAppSearch } from './src/search/AppSearch.js';


export default class RudraExtension extends Extension {
    enable() {
        this._settings = this.getSettings();
        this._ui = new LauncherUI(this._settings);

        // Main.wm.addKeybinding() reads the accelerator from the settings key
        // and follows changes to it on its own.
        Main.wm.addKeybinding(
            'toggle-launcher',
            this._settings,
            Meta.KeyBindingFlags.IGNORE_AUTOREPEAT,
            Shell.ActionMode.NORMAL | Shell.ActionMode.POPUP,
            () => this._ui?.toggle());
    }

    // Must stay synchronous: GNOME Shell 51 throws if disable() is async.
    disable() {
        Main.wm.removeKeybinding('toggle-launcher');

        this._ui?.destroy();
        this._ui = null;

        cleanupAppSearch();
        this._settings = null;
    }
}
