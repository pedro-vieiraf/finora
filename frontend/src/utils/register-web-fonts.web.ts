import { Asset } from 'expo-asset';

import { InstrumentSans_400Regular } from '@expo-google-fonts/instrument-sans/400Regular';
import { InstrumentSans_500Medium } from '@expo-google-fonts/instrument-sans/500Medium';
import { InstrumentSans_600SemiBold } from '@expo-google-fonts/instrument-sans/600SemiBold';
import { InstrumentSans_700Bold } from '@expo-google-fonts/instrument-sans/700Bold';

/**
 * Registra a Instrument Sans como uma família com quatro pesos, para que as
 * telas que usam `fontWeight` com `Fonts.sans` (`--font-display`) também usem
 * a fonte do design system no navegador.
 */
export function registerWebFonts() {
  if (typeof document === 'undefined' || document.getElementById('finora-font-faces')) return;

  const faces = [
    [InstrumentSans_400Regular, 400],
    [InstrumentSans_500Medium, 500],
    [InstrumentSans_600SemiBold, 600],
    [InstrumentSans_700Bold, 700],
  ] as const;

  const style = document.createElement('style');
  style.id = 'finora-font-faces';
  style.textContent = faces
    .map(
      ([font, weight]) =>
        `@font-face{font-family:'Instrument Sans';font-style:normal;font-weight:${weight};font-display:swap;src:url('${Asset.fromModule(font).uri}') format('truetype');}`,
    )
    .join('\n');
  document.head.appendChild(style);
}
