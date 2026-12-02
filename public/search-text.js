export const match = (text) => String(text ?? '').toLocaleLowerCase('cs').normalize('NFD').replace(/\p{Diacritic}/gu, '');
