// Keyboard and mouse input. Keys are tracked as held state; pass/shoot are
// edge-triggered (pressed once per keydown) and consumed by the match tick.

export class Input {
  constructor() {
    this.up = false; this.down = false; this.left = false; this.right = false;
    this.sprint = false;
    this.passPressed = false;
    this.shootPressed = false;
    this.keys = new Set();
    this.onKeyDown = null; // (code) => void, for menu shortcuts
    this.onClick = null; // (x, y) => void, canvas coordinates
    this._keydown = (e) => this.handleKeyDown(e);
    this._keyup = (e) => this.handleKeyUp(e);
    this._click = (e) => {
      if (!this.onClick) return;
      const rect = e.target.getBoundingClientRect();
      const sx = e.target.width / rect.width;
      const sy = e.target.height / rect.height;
      this.onClick((e.clientX - rect.left) * sx, (e.clientY - rect.top) * sy);
    };
  }

  attach(canvas) {
    window.addEventListener('keydown', this._keydown);
    window.addEventListener('keyup', this._keyup);
    canvas.addEventListener('click', this._click);
  }

  detach(canvas) {
    window.removeEventListener('keydown', this._keydown);
    window.removeEventListener('keyup', this._keyup);
    canvas.removeEventListener('click', this._click);
  }

  handleKeyDown(e) {
    const c = e.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(c)) e.preventDefault();
    if (e.repeat) return;
    this.keys.add(c);
    switch (c) {
      case 'KeyW': case 'ArrowUp': this.up = true; break;
      case 'KeyS': case 'ArrowDown': this.down = true; break;
      case 'KeyA': case 'ArrowLeft': this.left = true; break;
      case 'KeyD': case 'ArrowRight': this.right = true; break;
      case 'ShiftLeft': case 'ShiftRight': this.sprint = true; break;
      case 'KeyJ': this.passPressed = true; break;
      case 'KeyK': this.shootPressed = true; break;
      default: break;
    }
    if (this.onKeyDown) this.onKeyDown(c);
  }

  handleKeyUp(e) {
    const c = e.code;
    this.keys.delete(c);
    switch (c) {
      case 'KeyW': case 'ArrowUp': this.up = false; break;
      case 'KeyS': case 'ArrowDown': this.down = false; break;
      case 'KeyA': case 'ArrowLeft': this.left = false; break;
      case 'KeyD': case 'ArrowRight': this.right = false; break;
      case 'ShiftLeft': case 'ShiftRight': this.sprint = false; break;
      default: break;
    }
  }
}
