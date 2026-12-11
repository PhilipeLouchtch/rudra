UUID         = rudra@narkagni
INSTALL_PATH = $(HOME)/.local/share/gnome-shell/extensions/$(UUID)
SCHEMAS_DIR  = schemas
FILES        = extension.js prefs.js stylesheet.css metadata.json icons schemas src

all: install

build-schemas:
	glib-compile-schemas $(SCHEMAS_DIR)

install: build-schemas
	rm -rf $(INSTALL_PATH)
	mkdir -p $(INSTALL_PATH)
	cp -r $(FILES) $(INSTALL_PATH)/
	@echo "Rudra installed. Log out and back in to load it (Wayland)."

pack: build-schemas
	rm -f $(UUID).zip
	zip -r $(UUID).zip $(FILES) LICENSE

uninstall:
	rm -rf $(INSTALL_PATH)
	@echo "Rudra uninstalled."

clean:
	rm -f $(SCHEMAS_DIR)/gschemas.compiled
	rm -f *.zip
