// Optional title-screen shortcut. Send ordinary PS2 controller samples to
// the game, counted in input polls so a slow frame cannot drop a button.
const shoulders = 0x0c00;
const code = [0x4000,0x1000,0x20,0x2000,0x8000,0x40,0x1000,0x8000,0x80,0x2000,0x4000,0x10];
const sample = mask => [255^(mask&255),255^(mask>>8),128,128,128,128];

export class TitleShortcut {
  #age = 0;
  #started = false;
  #released = false;
  #ready = false;
  #sequence = [];
  arm() {
    if (this.#started) return;
    this.#started = true;
    this.#age = 1;
  }
  activate() {
    if (!this.#ready) return;
    this.#ready = false;
    this.#age = 0;
    const hold = (mask,n) => {
      for (let i=0;i<n;i++) this.#sequence.push(sample(mask));
    };
    hold(0,3);
    hold(shoulders,9);
    for (const button of code) {
      hold(shoulders|button,5);
      hold(shoulders,5);
    }
    hold(0,8);
    postMessage({shortcut:'busy'});
  }
  poll(pad) {
    if (this.#sequence.length) {
      const value = this.#sequence.shift();
      if (!this.#sequence.length) postMessage({shortcut:'done'});
      return value;
    }
    if (this.#age) {
      this.#age++;
      const start = !(pad[0]&8) || !(pad[1]&0x40);
      if (!start) this.#released = true;
      if ((start && this.#released) || this.#age>980) {
        this.#age = 0;
        if (this.#ready) postMessage({shortcut:'hide'});
        this.#ready = false;
      } else if (this.#age===58) {
        this.#ready = true;
        postMessage({shortcut:'available'});
      }
    }
    return pad;
  }
}
