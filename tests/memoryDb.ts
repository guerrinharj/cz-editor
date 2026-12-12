// Small transaction double for the offline runner. Vitest also exercises fake-indexeddb.
export function memoryDb() {
  let stored: unknown;
  return {
    open() {
      const db = {
        close() {},
        transaction() {
          const tx = {
            oncomplete: () => {},
            objectStore: () => ({
              put(data: unknown) {
                stored = structuredClone(data);
                return { result: "tones" };
              },
              get() {
                return { result: structuredClone(stored) };
              },
            }),
          };
          queueMicrotask(() => tx.oncomplete());
          return tx;
        },
      };
      const request = { result: db, onsuccess: () => {} };
      queueMicrotask(() => request.onsuccess());
      return request;
    },
  };
}
