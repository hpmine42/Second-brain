export interface StorageDetails { usage?: number | undefined; quota?: number | undefined; persistent: boolean | null; }
export async function storageDetails(): Promise<StorageDetails> {
  if (!navigator.storage) return { persistent: null };
  const [estimate, persistent] = await Promise.all([
    navigator.storage.estimate?.() ?? Promise.resolve({}),
    navigator.storage.persisted?.() ?? Promise.resolve(null),
  ]);
  return { ...estimate, persistent };
}
export async function requestPersistence(): Promise<boolean | null> {
  return navigator.storage?.persist ? navigator.storage.persist() : null;
}
