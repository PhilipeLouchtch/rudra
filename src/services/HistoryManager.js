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

const HISTORY_KEY = 'search-history';
const MAX_ENTRIES = 50;

let _settings = null;

/*
 * Stores recently launched apps as "app:<desktop-id>:<timestamp>", most
 * recent first. Used to show recent apps on an empty query and to boost
 * frequently used apps in search ranking.
 */
export class HistoryManager {
    static init(settings) {
        _settings = settings;
    }

    static destroy() {
        _settings = null;
    }

    static _entries() {
        if (!_settings) return [];
        return _settings.get_strv(HISTORY_KEY)
            .filter(e => e.startsWith('app:'))
            .map(e => {
                const rest = e.slice(4);
                const sep = rest.lastIndexOf(':');
                return sep > 0 ? rest.slice(0, sep) : rest;
            });
    }

    static record(appId) {
        if (!_settings || !appId) return;
        let history = _settings.get_strv(HISTORY_KEY)
            .filter(e => e.startsWith('app:'));
        // Keep earlier launches (they count towards the usage score) but
        // move this one to the front.
        history.unshift(`app:${appId}:${Date.now()}`);
        if (history.length > MAX_ENTRIES) history = history.slice(0, MAX_ENTRIES);
        _settings.set_strv(HISTORY_KEY, history);
    }

    /* Distinct app ids, most recently launched first. */
    static getRecentIds(max = 5) {
        return [...new Set(this._entries())].slice(0, max);
    }

    /* How often the app appears in the recent launch history. */
    static getScore(appId) {
        return this._entries().filter(id => id === appId).length;
    }
}
