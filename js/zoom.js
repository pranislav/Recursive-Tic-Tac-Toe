/**
 * Zoom and pan for the full board: the wheel zooms around the pointer,
 * dragging pans, and two fingers pinch. A drag never counts as a click on
 * a cell.
 *
 * Zooming enlarges the content's layout rather than scaling it, so cells
 * grow while grid lines keep their width; the content is moved with a
 * translate inside a square viewport that clips it. Layout changes are
 * applied at most once per animation frame.
 */

/** Zooming stops when a cell is this large on screen. */
const MAX_CELL_PX = 56;
/** How strongly one pixel of wheel movement zooms. */
const WHEEL_SENSITIVITY = 0.0015;
/** Pointer movement beyond this many pixels is a drag, not a click. */
const DRAG_THRESHOLD_PX = 5;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export class Zoom {
  /**
   * @param {HTMLElement} viewport square element that clips the content
   * @param {HTMLElement} content element scaled inside it, filling it at scale 1
   */
  constructor(viewport, content) {
    this.viewport = viewport;
    this.content = content;
    this.enabled = false;
    this.cellsPerSide = 1;
    this.scale = 1;
    this.x = 0;
    this.y = 0;
    this.pointers = new Map();
    this.dragging = false;
    this.dragged = false;
    this.frame = 0;
    this.shown = { x: 0, y: 0 };

    viewport.addEventListener('wheel', (event) => this.onWheel(event), { passive: false });
    viewport.addEventListener('pointerdown', (event) => this.onPointerDown(event));
    viewport.addEventListener('pointermove', (event) => this.onPointerMove(event));
    for (const type of ['pointerup', 'pointercancel']) {
      viewport.addEventListener(type, (event) => this.onPointerUp(event));
    }
    // A cell focused from the keyboard is panned into view. When the browser
    // scrolls the clipping viewport to it instead (on Tab), that scroll is
    // turned into the same pan, since the transform expects no scrolling.
    viewport.addEventListener('focusin', (event) => this.reveal(event.target));
    viewport.addEventListener('scroll', () => {
      const { scrollLeft, scrollTop } = viewport;
      if (!scrollLeft && !scrollTop) return;
      viewport.scrollLeft = 0;
      viewport.scrollTop = 0;
      this.panBy(-scrollLeft, -scrollTop);
    });
    // Swallow the click that ends a drag before it reaches a cell.
    viewport.addEventListener('click', (event) => {
      if (!this.dragged) return;
      event.stopPropagation();
      event.preventDefault();
      this.dragged = false;
    }, true);
  }

  /** Turns zooming on or off for a board `cellsPerSide` cells wide, and resets it. */
  setEnabled(enabled, cellsPerSide) {
    this.enabled = enabled;
    this.cellsPerSide = cellsPerSide;
    this.viewport.classList.toggle('zoomable', enabled);
    this.reset();
  }

  reset() {
    this.scale = 1;
    this.x = 0;
    this.y = 0;
    this.apply();
  }

  get maxScale() {
    return Math.max(1, (MAX_CELL_PX * this.cellsPerSide) / this.viewport.clientWidth);
  }

  /** Scales by `factor` keeping the viewport point (px, py) in place. */
  zoomAt(px, py, factor) {
    const scale = clamp(this.scale * factor, 1, this.maxScale);
    const ratio = scale / this.scale;
    this.x = px - (px - this.x) * ratio;
    this.y = py - (py - this.y) * ratio;
    this.scale = scale;
    this.apply();
  }

  panBy(dx, dy) {
    this.x += dx;
    this.y += dy;
    this.apply();
  }

  /** Pans so that `element`, inside the content, is fully visible with a margin. */
  reveal(element, margin = 24) {
    if (!this.enabled || this.scale === 1) return;
    const view = this.viewport.getBoundingClientRect();
    const box = element.getBoundingClientRect();
    // The layout may still lag behind a pan waiting for the next frame.
    const lagX = this.x - this.shown.x;
    const lagY = this.y - this.shown.y;
    const shift = (start, end, low, high) => {
      if (start < low + margin) return low + margin - start;
      if (end > high - margin) return high - margin - end;
      return 0;
    };
    const dx = shift(box.left + lagX, box.right + lagX, view.left, view.right);
    const dy = shift(box.top + lagY, box.bottom + lagY, view.top, view.bottom);
    if (dx || dy) this.panBy(dx, dy);
  }

  /** Keeps the board covering the viewport, then lays it out on the next frame. */
  apply() {
    const size = this.viewport.clientWidth;
    const min = size - size * this.scale;
    this.x = clamp(this.x, min, 0);
    this.y = clamp(this.y, min, 0);
    if (!this.frame) this.frame = requestAnimationFrame(() => this.render());
  }

  render() {
    this.frame = 0;
    const zoomed = this.scale > 1;
    const size = `${this.scale * 100}%`;
    this.content.style.width = zoomed ? size : '';
    this.content.style.height = zoomed ? size : '';
    this.content.style.transform = zoomed ? `translate(${this.x}px, ${this.y}px)` : '';
    this.shown = { x: this.x, y: this.y };
    this.viewport.classList.toggle('is-zoomed', zoomed);
  }

  /** Viewport coordinates of a pointer event. */
  local(event) {
    const box = this.viewport.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  }

  onWheel(event) {
    if (!this.enabled) return;
    event.preventDefault();
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? this.viewport.clientHeight : 1;
    const { x, y } = this.local(event);
    this.zoomAt(x, y, Math.exp(-event.deltaY * unit * WHEEL_SENSITIVITY));
  }

  onPointerDown(event) {
    if (!this.enabled) return;
    this.pointers.set(event.pointerId, this.local(event));
    if (this.pointers.size === 1) {
      this.start = this.local(event);
      this.dragging = false;
      this.dragged = false;
    }
  }

  onPointerMove(event) {
    const previous = this.pointers.get(event.pointerId);
    if (!this.enabled || !previous) return;
    const point = this.local(event);

    if (this.pointers.size === 2) {
      // Pinch: zoom by the change in finger distance around their midpoint, and pan with it.
      const [other] = [...this.pointers].filter(([id]) => id !== event.pointerId).map(([, p]) => p);
      const before = Math.hypot(previous.x - other.x, previous.y - other.y);
      const after = Math.hypot(point.x - other.x, point.y - other.y);
      const mid = { x: (point.x + other.x) / 2, y: (point.y + other.y) / 2 };
      this.panBy((point.x - previous.x) / 2, (point.y - previous.y) / 2);
      if (before > 0) this.zoomAt(mid.x, mid.y, after / before);
      this.dragged = true;
    } else if (this.pointers.size === 1) {
      if (!this.dragging && Math.hypot(point.x - this.start.x, point.y - this.start.y) > DRAG_THRESHOLD_PX) {
        this.dragging = true;
        this.dragged = true;
        this.viewport.setPointerCapture(event.pointerId);
      }
      if (this.dragging) this.panBy(point.x - previous.x, point.y - previous.y);
    }
    this.pointers.set(event.pointerId, point);
  }

  onPointerUp(event) {
    this.pointers.delete(event.pointerId);
    if (this.pointers.size === 0) this.dragging = false;
  }
}
