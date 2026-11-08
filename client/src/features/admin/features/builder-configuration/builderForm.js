export const numberFields = [
  "minimumWidth",
  "maximumWidth",
  "widthStep",
  "minimumHeight",
  "maximumHeight",
  "heightStep",
  "minimumQuantity",
  "maximumQuantity",
  "quantityStep",
  "pricePerSquareUnit",
  "minimumLinePrice",
];

export function initialBuilderDraft(data) {
  if (data?.draft) return structuredClone(data.draft);
  if (data?.published) return { ...structuredClone(data.published), id: null, rowVersion: null, status: 'Draft', versionNumber: null };
  return {
    ...Object.fromEntries(numberFields.map(field => [field, ''])),
    id: null, versionNumber: null, measurementUnit: 'cm', currency: data?.currency || '',
    artworkRequired: false, proofRequired: true, internalNotes: '', options: [],
  };
}
