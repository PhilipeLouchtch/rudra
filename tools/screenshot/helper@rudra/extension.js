// Drives Rudra inside the headless shell started by tools/screenshot/run.sh:
// opens the launcher, types a query, saves a full-screen screenshot and the
// launcher's position, then writes a "done" marker.
import GLib from 'gi://GLib';
import Gio from 'gi://Gio';
import Shell from 'gi://Shell';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import { Extension } from 'resource:///org/gnome/shell/extensions/extension.js';

const OUT = GLib.getenv('RUDRA_SHOT_OUT') ?? '/out';
const QUERY = GLib.getenv('RUDRA_SHOT_QUERY') ?? 'te';

const sleep = ms => new Promise(resolve =>
    GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => { resolve(); return GLib.SOURCE_REMOVE; }));

function write(name, text) {
    GLib.file_set_contents(`${OUT}/${name}`, text);
}

export default class ScreenshotHelper extends Extension {
    enable() {
        this._run().catch(e => write('error.txt', `${e}\n${e.stack}`))
            .finally(() => write('done', ''));
    }

    disable() {}

    async _run() {
        // Let the session settle and leave the overview it starts in.
        await sleep(3000);
        Main.overview.hide();
        await sleep(1500);

        const rudra = Main.extensionManager.lookup('rudra@narkagni');
        const ui = rudra?.stateObj?._ui;
        if (!ui)
            throw new Error(`Rudra is not running (state ${rudra?.state}, error ${rudra?.error})`);

        ui.open();
        await sleep(500);
        ui._entry.set_text(QUERY);
        await sleep(800);

        const [x, y] = ui._box.get_transformed_position();
        const [width, height] = ui._box.get_transformed_size();
        write('box.json', JSON.stringify({ x, y, width, height }));

        const file = Gio.File.new_for_path(`${OUT}/full.png`);
        const stream = file.replace(null, false, Gio.FileCreateFlags.NONE, null);
        await new Shell.Screenshot().screenshot(false, stream);
        stream.close(null);
    }
}
