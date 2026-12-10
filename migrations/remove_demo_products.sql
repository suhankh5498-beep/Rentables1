-- Remove all seeded demo products from public.products
DELETE FROM public.products
WHERE id IN (
  'fdbce881-6fdc-443e-883c-f0861fb58e0e',
  'b0109db7-8a46-4497-9a5f-b256108144a7',
  'ad14510e-4c7f-4345-bca3-0b49cff4fcee',
  '1b92a8e9-3d97-43a4-b723-0ea67dd072f1',
  '9efbe31e-1b86-47e8-8661-c3a0978de264',
  '59254d1f-a881-4fe9-a9c5-68e900e535f4',
  'a631870c-4ee2-4a8c-a122-4ff36c6cdf46',
  '87eaffca-1717-4ad9-be9a-283ab0b462bc',
  'da015c92-aaec-4eff-9204-0dda59986a21'
);
