import { prisma } from "../../lib/prisma";

type GameSales = {
  unitsSold: number;
  grossRevenue: number;
  developerRevenue: number;
};

export async function getSalesSummary(gameIds: number[]) {
  const salesByGame: Record<number, GameSales> = {};
  for (const id of gameIds) {
    salesByGame[id] = { unitsSold: 0, grossRevenue: 0, developerRevenue: 0 };
  }

  const orders = await prisma.order.findMany({
    where: { status: "COMPLETED", items: { some: { gameId: { in: gameIds } } } },
    select: {
      totalAmount: true,
      developerRevenue: true,
      items: {
        orderBy: { id: "asc" },
        select: { gameId: true, finalUnitPrice: true, quantity: true },
      },
    },
  });

  let totalSalesCount = 0;
  let grossCents = 0;
  let earningsCents = 0;
  for (const order of orders) {
    const total = Math.round(order.totalAmount * 100);
    const payout = Math.round(order.developerRevenue * 100);
    let subtotal = 0;
    let allocated = 0;
    for (const item of order.items) {
      // Allocate the recorded payout across the whole cart, including other developers.
      // Rounding cumulative shares keeps the last cent in the order.
      const amount = Math.round(item.finalUnitPrice * 100) * item.quantity;
      subtotal += amount;
      const share = total ? Math.round((subtotal * payout) / total) : 0;
      const earnings = share - allocated;
      allocated = share;

      const game = salesByGame[item.gameId];
      if (!game) continue;
      game.unitsSold += item.quantity;
      game.grossRevenue += amount;
      game.developerRevenue += earnings;
      totalSalesCount += item.quantity;
      grossCents += amount;
      earningsCents += earnings;
    }
  }

  for (const game of Object.values(salesByGame)) {
    game.grossRevenue /= 100;
    game.developerRevenue /= 100;
  }
  return {
    salesByGame,
    totalSalesCount,
    grossRevenue: grossCents / 100,
    developerRevenue: earningsCents / 100,
    platformRevenue: (grossCents - earningsCents) / 100,
  };
}
