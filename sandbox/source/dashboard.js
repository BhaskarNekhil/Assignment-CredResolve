export function getCollectionTotal(cache, records) {
  if (cache.collectionTotal !== undefined) return cache.collectionTotal;
  return records.filter((record) => record.status === "completed").reduce((total, record) => total + record.amount, 0);
}

