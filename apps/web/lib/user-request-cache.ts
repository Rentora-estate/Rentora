type MissingResultHandler<T> = (error: unknown) => T | undefined;

export function createUserRequestCache<T>(
  load: (userId: number) => Promise<T>,
  handleMissing?: MissingResultHandler<T>,
) {
  const pending = new Map<number, Promise<T>>();
  const values = new Map<number, T>();
  const versions = new Map<number, number>();
  let sessionVersion = 0;

  const get = (userId: number): Promise<T> => {
    if (values.has(userId)) return Promise.resolve(values.get(userId) as T);
    const inFlight = pending.get(userId);
    if (inFlight) return inFlight;

    const requestSession = sessionVersion;
    const requestVersion = versions.get(userId) ?? 0;
    const request = load(userId)
      .catch((error: unknown) => {
        const missing = handleMissing?.(error);
        if (missing === undefined) throw error;
        return missing;
      })
      .then((value) => {
        if (
          requestSession === sessionVersion &&
          requestVersion === (versions.get(userId) ?? 0)
        ) values.set(userId, value);
        return value;
      })
      .finally(() => {
        if (pending.get(userId) === request) pending.delete(userId);
      });
    pending.set(userId, request);
    return request;
  };

  const invalidate = (userId?: number) => {
    if (userId == null) {
      sessionVersion += 1;
      pending.clear();
      values.clear();
      versions.clear();
      return;
    }
    versions.set(userId, (versions.get(userId) ?? 0) + 1);
    pending.delete(userId);
    values.delete(userId);
  };

  return { get, invalidate };
}
