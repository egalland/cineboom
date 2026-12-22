const symbols = {
  screen:'<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M12 17v3m-4 0h8"/>',
  globe:'<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/>',
  copy:'<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M15 5V4Q15 3 14 3H4Q3 3 3 4v10q0 1 1 1h1"/>',
  menu:'<path d="M4 6h16M4 12h16M4 18h16"/>',
  book: '<path d="M12 6C9 4 5 4 2 5v14c3-1 7-1 10 1 3-2 7-2 10-1V5c-3-1-7-1-10 1v14M6 9h2m8 0h2"/>',
  check:'<path d="m5 12 4.5 4.5L19 7" stroke-width="3.3"/>',
  volume:'<path d="M3 9h4l5-4v14l-5-4H3zM16 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/>',
  muted:'<path d="M3 9h4l5-4v14l-5-4H3zM16 10l5 5m0-5-5 5"/>',
  expand:'<path d="M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5"/>',
  shrink:'<path d="M4 9h5V4m11 5h-5V4M9 20v-5H4m11 5v-5h5"/>',
  home:'<path d="m3 10 9-7 9 7v9a2 2 0 0 1-2 2h-4v-7H9v7H5a2 2 0 0 1-2-2z"/>',
  gear:'<path d="M10 3c.4-1.6 3.6-1.6 4 0l.4 1.4 2 .9 1.3-.7c1.6-.8 3.7 1.8 3 3.1L20 9l.7 1.4 1.2.3c1.5.5 1.5 3.8 0 4.2l-1.6.4-.7 1.6.6 1.3c.7 1.4-1.6 3.6-3 2.8l-1.4-.8-1.5.6-.4 1.3c-.5 1.4-3.5 1.4-4 0l-.4-1.3-1.6-.7-1.4.7c-1.4.7-3.6-1.5-2.9-3l.7-1.3-.7-1.6-1.4-.4c-1.5-.4-1.5-3.8 0-4.1l1.5-.5.6-1.5-.7-1.3c-.7-1.4 1.6-3.8 3-3l1.4.7 1.6-.6z" transform="translate(.8 .3) scale(.93)"/><circle cx="12" cy="12" r="3.6"/>',
  pencil:'<path fill="currentColor" stroke="none" d="m4 15 11-11 5 5-11 11-6 1zm13-13 1-1q1.2-1 2.3.1l2.5 2.5q1 1.2 0 2.4l-1 1z"/>',
  play:'<path fill="currentColor" stroke="none" d="M4 4.2c0-2 1.8-3.1 3.6-2l13 7.8c1.5.9 1.5 3.1 0 4l-13 7.8C5.8 23 4 21.8 4 19.8Z"/>',
  plus:'<path d="M12 4v16M4 12h16" stroke-width="2.7"/>',
  close:'<path d="m5 5 14 14m0-14L5 19"/>',
  heart:'<path d="M12 21S2 15 2 8.7C2 3.4 9 .6 12 6c3-5.4 10-2.6 10 2.7C22 15 12 21 12 21z" fill="currentColor" stroke="none"/>',
  bolt:'<path fill="currentColor" stroke="none" d="M10 1h10l-6 8h6L6 24l3-11H4z"/>',
  pause:'<rect x="5" y="3" width="5" height="18" rx="1.5" stroke="none" fill="currentColor"/><rect x="14" y="3" width="5" height="18" rx="1.5" stroke="none" fill="currentColor"/>',
  refresh:'<path d="M4 11a8 8 0 0 1 13.6-4.7L21 10m0-6v6h-6m5 3a8 8 0 0 1-13.6 4.7L3 14m0 6v-6h6"/>',
  undo:'<path d="m9 14-6-5 6-5M3 9h12a6 6 0 0 1 0 12h-2"/>',
  bin:'<path d="M3 6h18M10 3h4M6 6l1 14h10l1-14m-8 4v6m4-6v6"/>',
  crown:'<path fill="currentColor" d="M5 18 2 6l6 5 4-8 4 8 6-5-3 12zM6 21h12"/>',
  sliders:'<path d="M3 7h3m5 0h10M3 17h10m5 0h3"/><circle cx="8.5" cy="7" r="2.5"/><circle cx="15.5" cy="17" r="2.5"/>',
  ticket:'<path d="M3 5h18v4a3 3 0 0 0 0 6v4H3v-4a3 3 0 0 0 0-6zM14 5v2m0 4v2m0 4v2"/>',
  sound:'<path d="M3 10v4m4-8v12m5-15v18m5-15v12m4-8v4"/>'
}

export function icon(name) {
  return `<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.15" stroke-linecap="round" stroke-linejoin="round">${symbols[name]}</svg>`
}
export function picture(key, cls='asset') {
  return `<img src="./assets/${key}.webp" class="${cls}" draggable="false" alt="">`
}
