import { createUserRequestCache } from "./user-request-cache";

describe("current agency lookup cache", () => {
  it("shares one in-flight lookup and caches a successful missing result", async () => {
    const mine = jest.fn().mockResolvedValue(null);
    const cache = createUserRequestCache(mine);
    const first = cache.get(104);
    const second = cache.get(104);

    expect(second).toBe(first);
    await expect(first).resolves.toBeNull();
    await expect(cache.get(104)).resolves.toBeNull();
    expect(mine).toHaveBeenCalledTimes(1);
  });

  it("does not cache an in-flight response after invalidation", async () => {
    let resolveOld: (value: null) => void = () => undefined;
    const mine = jest.fn();
    mine
      .mockImplementationOnce(() => new Promise((resolve) => { resolveOld = resolve; }))
      .mockResolvedValueOnce(null);

    const cache = createUserRequestCache(mine);
    const oldLookup = cache.get(105);
    cache.invalidate(105);
    resolveOld(null);
    await oldLookup;

    await expect(cache.get(105)).resolves.toBeNull();
    expect(mine).toHaveBeenCalledTimes(2);
  });
});
