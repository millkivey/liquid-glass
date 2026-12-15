/** The look of a piece of glass. Every number can also be set in CSS as --glass-<name>. */
export interface GlassOptions {
  /** Width of the curved edge, px. Default 18. */
  bezel?: number;
  /** Thickness of the glass, px. Default 26. */
  depth?: number;
  /** Distance between the glass and the page, px. Default 14. */
  gap?: number;
  /** Refractive index: 1 air, 1.33 water, 1.5 glass, 2.4 diamond. Default 1.5. */
  ior?: number;
  /** Shape of the edge. Default 'soft'. */
  profile?: 'round' | 'soft' | 'drop';
  /** Frost, px. Default 2. */
  blur?: number;
  /** 1 leaves colours as they are. Default 1.4. */
  saturate?: number;
  /** How far the colours part, 0..0.5. Default 0. */
  dispersion?: number;
  /** Above 1 the whole pane magnifies. Default 1. */
  zoom?: number;
  /** Where the lamp is, degrees clockwise from the top. Default 340. */
  light?: number;
  /** Brightness of the rim, 0..1.5. Default 0.9. */
  shine?: number;
  /** Thickness of the bright line, px. Default 1. */
  rim?: number;
  /** Darkness of the inner edge, 0..1. Default 0.22. */
  shade?: number;
  /** Corner radius, px. By default the element's own border-radius. */
  radius?: number | null;
  /** Any CSS colour. By default the element's own background, thinned. */
  tint?: string | null;
  /** What to bend in Safari and Firefox: an element or a selector. */
  source?: Element | string | null;
  /** 0..1, fades the whole effect. Cheap to animate. */
  amount?: number;
}

/** The moving lens inside tabs, switches and sliders. */
export interface DropOptions extends Omit<GlassOptions, 'radius' | 'tint' | 'source' | 'amount'> {
  /** px it gains on every side when it lifts. */
  grow?: number;
  /** How quickly it travels: 12 slow, 30 snappy. */
  speed?: number;
}

export interface TextOptions extends GlassOptions {
  /** How far corners are rounded off, px. */
  round?: number;
}

export interface TabsOptions extends GlassOptions {
  drop?: DropOptions;
  /** false: only the drop, no glass behind the bar. */
  bar?: boolean;
}

export interface ControlOptions {
  drop?: DropOptions;
  source?: Element | string | null;
}

export interface Glass<O = GlassOptions> {
  readonly el: HTMLElement;
  /** Changes options; only what they touch is drawn again. */
  set(options: O): this;
  /** Reads size, colours and state again. Rarely needed: it watches the page itself. */
  refresh(): this;
  /** Takes the glass off and leaves the element as it was. */
  destroy(): void;
}

export interface GlassTabs extends Glass<TabsOptions> {
  /** Index of the selected item. */
  readonly on: number;
  /** Clicks an item, exactly as a user would. */
  select(index: number): this;
}

type Target = string | Element | Iterable<Element>;

export interface GlassFunction {
  (target: Target, options: TabsOptions & { type: 'tabs' }): GlassTabs;
  (target: Target, options: TextOptions & { type: 'text' }): Glass<TextOptions>;
  (target: Target, options: ControlOptions & { type: 'switch' | 'slider' }): Glass<ControlOptions>;
  (target: Target, options?: GlassOptions & { type?: 'panel' | 'button' }): Glass;
  /** The controller of an element, if it has one. */
  get(el: Element): Glass<any> | null;
  remove(el: Element): void;
}

export const glass: GlassFunction;

/** Turns every [data-glass] into glass, now and whenever one is added. Returns a function that stops watching. */
export function auto(root?: Document | Element): () => void;

export const config: {
  /** 'live' bends the page itself (Chromium), 'copy' bends a copy of it (Safari, Firefox). */
  engine: 'live' | 'copy' | 'none';
  /** The default for `source`. */
  source: Element | string | null;
  /** 1 is normal, 0.1 is slow motion: handy while you tune. */
  speed: number;
};

export const defaults: Required<GlassOptions>;

declare global {
  interface HTMLElementEventMap {
    'glass:change': CustomEvent<{ index: number; item: HTMLElement }>;
  }
}
