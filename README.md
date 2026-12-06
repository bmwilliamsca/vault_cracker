<!-- Made by BUSY Bar Emulator from catalog.json. Edit it freely: once you change it, it is yours and is not made again. -->

# Vault Cracker

Spin the wheel to crack the vault! Zero in on hidden pins by color glow and beat the alarm timer.

<img src="screenshots/front-1@8x.png" width="576" alt="Vault Cracker, the front display">
<img src="screenshots/front-2@8x.png" width="576" alt="Vault Cracker, the front display">
<img src="screenshots/front-3@8x.png" width="576" alt="Vault Cracker, the front display">
<img src="screenshots/back-1@8x.png" width="480" alt="Vault Cracker, the back display">
<img src="screenshots/back-2@8x.png" width="480" alt="Vault Cracker, the back display">
<img src="screenshots/back-3@8x.png" width="480" alt="Vault Cracker, the back display">

## How to use

- **Wheel turn**: Sweep the tumbler cursor left and right across the dial
- **Wheel press**: Start the game, lock in the current pin, or play again
- **Back**: Exit to the Apps menu

## Settings

Change them in the BUSY Bar's local web interface.

- **Difficulty**: Default: Normal (4 pins, 40s).
- **Invert wheel**: Default: off.
- **Sound effects**: Default: on.

## Build and install

```sh
npm ci
npm run build         # dist/app.bmwilliamsca.vault_cracker.tgz
npm run app:install   # on a BUSY Bar connected over USB
```

Or open the folder in BUSY Bar Emulator and press Refresh.

## License

MIT: see [LICENSE](LICENSE).

Made for [BUSY Bar](https://busy.app).
