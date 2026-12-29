/** CPF (000.000.000-00) ou CNPJ (00.000.000/0000-00) a partir dos dígitos. */
export function formatDocument(document: string) {
  if (/^\d{11}$/.test(document)) return document.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4");
  if (/^\d{14}$/.test(document)) return document.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5");
  return document;
}
