import {
  applySearchState,
  blankSearchState,
  hasValidAreaRange,
  searchRequestFromState,
  searchStateFromParams,
  serializeSearchRequest,
} from "./property-search";

describe("property search URL filters", () => {
  it("round-trips area bounds and all selected features", () => {
    const state = {
      ...blankSearchState,
      minArea: "45",
      maxArea: "120",
      features: ["BALCONY", "INTERNET"],
    };
    const params = applySearchState(new URLSearchParams(), state);

    expect(params.get("minArea")).toBe("45");
    expect(params.get("maxArea")).toBe("120");
    expect(params.getAll("features")).toEqual(["BALCONY", "INTERNET"]);
    expect(searchStateFromParams(params)).toMatchObject(state);
    expect(searchRequestFromState(state)).toMatchObject({ minArea: 45, maxArea: 120, features: ["BALCONY", "INTERNET"] });
  });

  it("serializes repeated feature params for the backend array DTO", () => {
    const query = serializeSearchRequest({
      minArea: 45,
      maxArea: 120,
      features: ["BALCONY", "INTERNET"],
    });

    expect(new URLSearchParams(query).getAll("features")).toEqual([
      "BALCONY",
      "INTERNET",
    ]);
    expect(new URLSearchParams(query).get("minArea")).toBe("45");
    expect(new URLSearchParams(query).get("maxArea")).toBe("120");
  });

  it("rejects a minimum area greater than the maximum", () => {
    expect(hasValidAreaRange({ minArea: "120", maxArea: "45" })).toBe(false);
    expect(hasValidAreaRange({ minArea: "45", maxArea: "120" })).toBe(true);
    expect(hasValidAreaRange({ minArea: "45", maxArea: "" })).toBe(true);
  });
});
