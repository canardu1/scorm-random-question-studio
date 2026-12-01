(function initThemePresets(root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SCORM_THEME_PRESETS = factory();
})(typeof self !== 'undefined' ? self : globalThis, function () {
  const FONT_STACKS = {
    avenir: { label: 'Avenir / Segoe UI', stack: '"Avenir Next", "Segoe UI", sans-serif' },
    georgia: { label: 'Georgia Editoriale', stack: 'Georgia, "Times New Roman", serif' },
    verdana: { label: 'Verdana Leggibile', stack: 'Verdana, Geneva, sans-serif' },
    trebuchet: { label: 'Trebuchet Moderna', stack: '"Trebuchet MS", "Segoe UI", sans-serif' },
    mono: { label: 'Mono Tecnica', stack: '"Courier New", Courier, monospace' }
  };

  const RADIUS_VALUES = {
    sharp: { label: 'Netti', value: 6 },
    rounded: { label: 'Arrotondati', value: 16 },
    soft: { label: 'Morbidi', value: 24 },
    pill: { label: 'Pill', value: 999 }
  };

  const THEME_PRESETS = {
    'control-dark': {
      label: 'Dark',
      font: 'avenir',
      radius: 'rounded',
      layout: 'sidebar-left',
      colors: {
        primary: '#ffb320',
        accent: '#59d4c8',
        background: '#101217',
        surface: '#191d24',
        text: '#f7f2e9'
      }
    },
    corporate: {
      label: 'Corporate Blue',
      font: 'avenir',
      radius: 'rounded',
      layout: 'sidebar-left',
      colors: {
        primary: '#2457d6',
        accent: '#0f9f8f',
        background: '#eef3fa',
        surface: '#ffffff',
        text: '#172033'
      }
    },
    academy: {
      label: 'Academy Warm',
      font: 'georgia',
      radius: 'soft',
      layout: 'sidebar-left',
      colors: {
        primary: '#8d2f3f',
        accent: '#c8871e',
        background: '#f7efe2',
        surface: '#fffaf0',
        text: '#2a2119'
      }
    },
    minimal: {
      label: 'Minimal Light',
      font: 'verdana',
      radius: 'sharp',
      layout: 'sidebar-left',
      colors: {
        primary: '#171717',
        accent: '#6f6f6f',
        background: '#ffffff',
        surface: '#f4f4f0',
        text: '#171717'
      }
    }
  };

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function isHexColor(value) {
    return typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value);
  }

  function normalizeHex(value, fallback) {
    return isHexColor(value) ? value.toLowerCase() : fallback;
  }

  function normalizeTheme(input) {
    const requestedPreset = input?.preset;
    const presetId = requestedPreset === 'custom' ? 'control-dark' : (THEME_PRESETS[requestedPreset] ? requestedPreset : 'control-dark');
    const base = clone(THEME_PRESETS[presetId]);
    const colors = {};
    for (const key of ['primary', 'accent', 'background', 'surface', 'text']) {
      colors[key] = normalizeHex(input?.colors?.[key], base.colors[key]);
    }
    return {
      preset: requestedPreset === 'custom' ? 'custom' : presetId,
      logoPath: String(input?.logoPath || ''),
      layout: ['sidebar-left', 'sidebar-right'].includes(input?.layout) ? input.layout : base.layout,
      font: FONT_STACKS[input?.font] ? input.font : base.font,
      radius: RADIUS_VALUES[input?.radius] ? input.radius : base.radius,
      colors
    };
  }

  return { FONT_STACKS, RADIUS_VALUES, THEME_PRESETS, normalizeTheme, isHexColor };
});
