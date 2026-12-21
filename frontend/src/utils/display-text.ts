const LOWERCASE_WORDS = new Set(['a', 'as', 'o', 'os', 'e', 'de', 'da', 'das', 'do', 'dos', 'em', 'na', 'no', 'para', 'com', 'por']);
const UPPERCASE_WORDS = new Set(['CPF', 'CNPJ', 'IOF', 'TED', 'DOC', 'CDB', 'LCI', 'LCA', 'FGTS', 'INSS', 'IPVA', 'IPTU', 'BR', 'SA', 'S.A.', 'RS', 'SP', 'RJ']);

function capitalize(word: string) {
  return word.charAt(0).toLocaleUpperCase('pt-BR') + word.slice(1).toLocaleLowerCase('pt-BR');
}

/**
 * Descrição para exibição. Bancos costumam enviar o texto em caixa alta
 * ("SUPERMERCADO ZAFFARI"); aqui ele vira "Supermercado Zaffari". Textos que
 * já têm minúsculas ficam como estão. O dado original não é alterado.
 */
export function formatDescriptionForDisplay(value: string | null | undefined): string {
  const text = value?.trim().replace(/\s+/g, ' ') ?? '';
  if (!text || text !== text.toLocaleUpperCase('pt-BR') || !/[A-ZÀ-Ý]/.test(text)) {
    return text;
  }

  return text
    .split(' ')
    .map((word, index) => {
      if (UPPERCASE_WORDS.has(word)) return word;
      const lower = word.toLocaleLowerCase('pt-BR');
      if (index > 0 && LOWERCASE_WORDS.has(lower)) return lower;
      return word.split(/([*/.-])/).map((part) => (/^[*/.-]$/.test(part) ? part : capitalize(part))).join('');
    })
    .join(' ');
}
