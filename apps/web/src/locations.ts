import type { BodyId } from '@solnet/core';

export interface LocationInfo {
  /** Accent colour for the location. */
  color: string;
  /** One-line description for the setup screen and room header. */
  blurb: string;
}

export const LOCATIONS: Partial<Record<BodyId, LocationInfo>> = {
  earth: { color: '#5b9dff', blurb: 'Mission control and the Deep Space Network, across three time zones.' },
  moon: { color: '#c3c7d2', blurb: 'Shackleton mining base and the far-side radio observatory.' },
  mars: { color: '#ec6a3c', blurb: 'The Jezero crater settlement: greenhouses, habitats and geology.' },
  europa: { color: '#7fd6ec', blurb: 'An ice-drilling camp above a hidden ocean, under Jupiter.' },
  titan: { color: '#f0aa3e', blurb: "A settlement on the shore of a methane sea, under Saturn's haze." },
  voyager1: { color: '#e4cf86', blurb: "Humanity's most distant spacecraft, about a light-day from home." },
};

export function locationColor(id: BodyId): string {
  return LOCATIONS[id]?.color ?? '#9aa3b5';
}
