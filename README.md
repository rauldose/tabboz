<div align="center">
  <a href="https://andreax79.github.io/tabboz/" target="_blank"><img alt="Tabboz Simulator" src="https://github.com/andreax79/tabboz/assets/1288154/64269165-8958-4f3a-945a-82c3ffffd4de"/></a>
</div>
<br/>

Simply tap the icon to launch the Tabboz Simulator directly in your browser.

## 🖥️ Web development

<div align="center">
  <a href="https://andreax79.github.io/tabboz/" target="_blank"><img alt="Tabboz Simulator Screenshot" src="https://github.com/andreax79/tabboz/assets/1288154/0999ef77-3e7a-45a0-9a0b-1206a6f5bddd"/></a>
</div>
<br/>

### 📖 Prerequisites

In order to compile the project we need the following software installed on our development machine:
- Python >= 3.8
- [Emscripten](https://emscripten.org/)

### 📦 Builds

Build the project.

```shell
make build
```

We also have a script for updating dialogs used in the project, you only need to run this if you modify the `.rc` files:

```shell
make rc
```

### 🎨 Code linting

To fix the linting errors, use the following command:

```shell
make format
```

### 🚀 Links

- [Novantotto, A tool for porting Windows programs to WebAssembly](https://github.com/andreax79/novantotto)
- [Emscripten, A complete compiler toolchain to WebAssembly](https://emscripten.org/)
- [98.css, A design system for building faithful recreations of old UIs](https://github.com/jdan/98.css)

## ⚖️ LICENSE

[![GPL 3](https://www.gnu.org/graphics/gplv3-or-later.png)](https://www.gnu.org/licenses/gpl-3.0.en.html)

## 🕶️ Tabboz Simulator 3D (web3d/)

An experimental 3D version: walk around a low-poly Milan suburb and walk into Casa, Scuola, Bar Sport, the discos, the job office, the shops, the gym, the phone shop and the scooter dealer. No build step: it's plain ES modules on top of a vendored [three.js](https://threejs.org/).

```shell
python3 -m http.server   # from the repository root
# open http://localhost:8000/web3d/
```

- `web3d/js/rules.js`: the game rules, ported from the C sources (prices, formulas, events, texts from `resources/strings/strings.json`). No DOM and no three.js.
- `web3d/js/world.js`: the procedural 3D town, characters, scooter and NPCs.
- `web3d/js/ui.js` / `main.js`: the Win95-style HUD and panels, input, camera and the day/night cycle.
- `web3d/js/race.js`: the scooter race mini-game (track, physics, AI opponent).
- `web3d/js/audio.js`: plays the original WAV files from `resources/wavs/`, triggered by the same actions as `TabbozPlaySound()` in the C code. Press M to mute.
- `web3d/data/lavoro.json`: job quizzes and ads extracted from `resources/dialogs/dialogs.rc`.

Differences from the original: time is a real clock (activities cost hours, and daily events run at midnight), and a few original bugs are fixed (see the header of `rules.js`).

Scooter races: at the Bar Sport, "Gareggia con lo scooter" now starts a real two-lap race on the ring road against the challenger. W to accelerate, S to brake/reverse, A/D to steer, Esc to give up. Top speeds come from the same values the original dice roll used (your scooter's speed and condition, the opponent's model, the difficulty).

On GitHub Pages (Settings → Pages → Deploy from a branch → root) the 3D version is served at `https://<user>.github.io/<repo>/web3d/`.

Controls: WASD/arrows to move, Shift to run, E to enter, F for the scooter, T for your partner, I for your ID card, M to mute, drag to rotate the camera. On phones and tablets there's a virtual joystick, one-finger drag orbits the camera, pinch zooms, and the game goes fullscreen; rendering drops to a lighter setup (smaller shadows, fewer NPCs, adaptive resolution) to keep the frame rate up.

"Esci con…" from your partner's window (T) is now a date in a 3D pizzeria: answer five questions against the clock (the right answer to the taste questions changes every time, naturally), deal with an interruption, then decide who pays. It ends with a kiss, a peck, polite boredom or a slap.

Entering a disco starts a rhythm game: arrows fall down four lanes over a 3D club (light-up floor, mirror ball, lasers, a crowd that dances harder the better you do) to "Tunz Tunz (Extended Mix)" by DJ Zarro, synthesized live because the original had no music. Arrow keys or D F J K, or tap the lanes. Your grade (S to F) scales the fama and reputation the night gives you, and an S while single may get you a phone number.

Random street brawls (the original's "rissa" event) now play as a short cutscene. You can mash SPACE (or tap) to defend yourself. It doesn't help, exactly as in 1998.

The look is no longer Windows 98: a modern glass UI sits over a physically based world. There's a Preetham sky that also lights the scene through an environment map, stars at night, procedural PBR textures (plaster, brick, asphalt, concrete, grass, roof tiles, wood) with normal maps projected in world space, glass that reflects the sky, ACES tone mapping and bloom on desktop. The town also has moving traffic that brakes and honks at you, a park with a working fountain, pigeons that scatter when you walk up, a newsstand, a phone booth, graffiti and posters, and the Alps on the horizon (visible about twice a year, as in real Milan). three.js add-ons (Sky, post-processing, RoomEnvironment) are vendored under web3d/vendor/addons.
