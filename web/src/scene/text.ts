const de = {
  'Loading…': 'Wird geladen …',
  '3D scene': '3D-Szene',
  'Parts of this scene could not be loaded.': 'Teile dieser Szene konnten nicht geladen werden.',
  'This browser cannot draw the scene because WebGL is switched off.': 'Dieser Browser kann die Szene nicht zeichnen, weil WebGL abgeschaltet ist.',
  'Use Ctrl + scroll to zoom': 'Mit Strg + Scrollen zoomst du',
  'Use ⌘ + scroll to zoom': 'Mit ⌘ + Scrollen zoomst du',
  'Close': 'Schließen',
  'Steps': 'Schritte',
  'Step {n} of {all}': 'Schritt {n} von {all}',
  'Summary': 'Zusammenfassung',
  'Your configuration': 'Deine Konfiguration',
  'Choose several': 'Mehrere möglich',
  'Optional': 'Optional',
  'No selection': 'Keine Auswahl',
  'Please choose an option.': 'Bitte wähle eine Option.',
  'Back': 'Zurück',
  'Next': 'Weiter',
  'Finish': 'Fertig',
  'Change': 'Ändern',
  'Base price': 'Grundpreis',
  'Total': 'Gesamt',
  'included': 'inklusive',
  'Add to cart': 'In den Warenkorb',
  'This product is not available at the moment.': 'Dieses Produkt ist zurzeit nicht verfügbar.',
  'Continue with this configuration': 'Mit dieser Konfiguration weiter',
} as const;

export type Translate = (text: keyof typeof de, values?: Record<string, string | number>) => string;

/** English and German; other languages get English. */
export const translator = (lang: string): Translate => (text, values = {}) =>
  (lang === 'de' ? de[text] : text).replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ''));
