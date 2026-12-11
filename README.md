<div align="center">

<img src="icons/logo.svg" alt="Rudra Logo" width="100" height="100">

# Rudra

**Fast, keyboard-driven app launcher for GNOME Shell**

Find and launch any installed app from a single keystroke.

[![GNOME Shell](https://img.shields.io/badge/GNOME_Shell-48_|_49_|_50_|_51-4A86CF?style=flat-square&logo=gnome&logoColor=white)](https://extensions.gnome.org/extension/9342/rudra/)
[![License](https://img.shields.io/badge/License-GPL_3.0-green?style=flat-square)](LICENSE)
[![GitHub Sponsors](https://img.shields.io/badge/Sponsor-❤️-EA4AAA?style=flat-square)](https://github.com/sponsors/NarkAgni)

<br>

[Installation](#installation) · [Features](#features) · [Usage](#usage) · [Support](#support)

</div>

---

## Features

- **Instant app search** - matches app names, desktop IDs and keywords, with optional fuzzy matching for typos
- **Inline completion** - the rest of the top match is shown in grey; press `Tab` or `→` to accept it
- **Recent apps** - recently launched apps are listed when the search is empty, and frequently used apps rank higher
- **Light theme** - a clean, light look that does not depend on the shell's colour scheme
- **Customizable** - shortcut, font, width, corner radius, row spacing and number of results in the preferences window

---

## Usage

| Action | Shortcut |
|--------|----------|
| Toggle Launcher | `Ctrl + Shift + Space` *(customizable)* |
| Navigate results | `↑ / ↓`, `Page Up / Page Down` |
| Launch | `Enter` or click |
| Autocomplete | `Tab` or `→` |
| Close | `Esc`, the toggle shortcut, or click outside |

---

## Installation

### From GNOME Extensions *(recommended)*

<div align="center">

[![Get it on GNOME Extensions](https://img.shields.io/badge/GNOME_Extensions-Install_Rudra-4A86CF?style=for-the-badge&logo=gnome&logoColor=white)](https://extensions.gnome.org/extension/9342/rudra/)

</div>

### From Source

**Requirements:** GNOME Shell 48–51 · `libglib2.0-bin`

```bash
# 1. Clone the repository
git clone https://github.com/NarkAgni/rudra.git
cd rudra

# 2. Install
make install

# 3. Restart GNOME Shell
#    Log out and back in

# 4. Enable the extension
gnome-extensions enable rudra@narkagni
```

```bash
# To uninstall
make uninstall
```

---

## Support

Rudra is free and open-source. If it boosts your productivity, consider supporting development:

<div align="center">

[![Sponsor on GitHub](https://img.shields.io/badge/❤️_Sponsor-NarkAgni-EA4AAA?style=for-the-badge&logo=github&logoColor=white)](https://github.com/sponsors/NarkAgni)
&nbsp;
[![Buy Me a Coffee](https://img.shields.io/badge/Buy_Me_a_Coffee-FFDD00?style=for-the-badge&logo=buy-me-a-coffee&logoColor=black)](https://buymeacoffee.com/narkagni)

</div>

<details>
<summary><b>Crypto donations</b></summary>

<br>

| Network | Address |
|---------|---------|
| Bitcoin (BTC) | `1GSHkxfhYjk1Qe4AQSHg3aRN2jg2GQWAcV` |
| Ethereum (ETH) | `0xf43c3f83e53495ea06676c0d9d4fc87ce627ffa3` |
| Tether USDT (TRC20) | `THnqG9nchLgaf1LzGK3CqdmNpRxw59hs82` |

</details>

---

<div align="center">

Made with ❤️ by **[NarkAgni](https://github.com/NarkAgni)** · GPL-3.0

</div>

