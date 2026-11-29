import { buildFillPlan, remainingNeed } from "@/lib/wishlist/overflow";

const desk = {
  id: "item-9",
  name: "Study desk",
  price: 80000,
  contributed: 52400,
};
const generator = {
  id: "item-2",
  name: "Generator",
  price: 2400,
  contributed: 0,
};
const chairs = { id: "item-3", name: "Chairs", price: 5000, contributed: 3000 };

describe("buildFillPlan (overflow gifting planner)", () => {
  it("serves the chosen item first and reports no residue on an exact fit", () => {
    const plan = buildFillPlan(desk, 27600, [generator, chairs]);

    expect(plan.parts).toEqual([
      { itemId: "item-9", itemName: "Study desk", amount: 27600 },
    ]);
    expect(plan.residue).toBe(0);
  });

  it("spills the excess to the items nearest fully funded first", () => {
    // Chairs need ₦2,000, Generator needs ₦2,400: Chairs closes first.
    const plan = buildFillPlan(desk, 30000, [generator, chairs]);

    expect(plan.parts).toEqual([
      { itemId: "item-9", itemName: "Study desk", amount: 27600 },
      { itemId: "item-3", itemName: "Chairs", amount: 2000 },
      { itemId: "item-2", itemName: "Generator", amount: 400 },
    ]);
    expect(plan.residue).toBe(0);
  });

  it("reports the residue no open item can absorb", () => {
    const plan = buildFillPlan(desk, 40000, [generator, chairs]);

    // 27,600 + 2,000 + 2,400 = 32,000 absorbable; ₦8,000 left over.
    expect(plan.parts).toHaveLength(3);
    expect(plan.residue).toBe(8000);
  });

  it("never splits one candidate into several parts", () => {
    const plan = buildFillPlan(desk, 40000, [generator, chairs]);
    const generatorParts = plan.parts.filter(
      (part) => part.itemId === "item-2",
    );
    expect(generatorParts).toHaveLength(1);
  });

  it("routes a fully funded item's whole gift elsewhere", () => {
    const funded = { ...desk, contributed: 80000 };
    const plan = buildFillPlan(funded, 4400, [generator, chairs]);

    expect(plan.parts).toEqual([
      { itemId: "item-3", itemName: "Chairs", amount: 2000 },
      { itemId: "item-2", itemName: "Generator", amount: 2400 },
    ]);
    expect(plan.residue).toBe(0);
  });

  it("ignores the chosen item's duplicates and already-funded candidates", () => {
    const funded = { ...desk, contributed: 80000 };
    const plan = buildFillPlan(funded, 4400, [
      generator,
      { ...generator, contributed: 2400 },
      { ...chairs, contributed: 5000 },
      funded,
    ]);

    expect(plan.parts).toEqual([
      { itemId: "item-2", itemName: "Generator", amount: 2400 },
    ]);
    expect(plan.residue).toBe(2000);
  });

  it("computes the wishlist's total remaining room", () => {
    const plan = buildFillPlan(desk, 30000, [generator, chairs]);
    expect(plan.capacity).toBe(27600 + 2400 + 2000);
  });

  it("treats the remaining need as never negative", () => {
    expect(remainingNeed({ price: 5000, contributed: 8000 })).toBe(0);
  });
});
