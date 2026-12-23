import { Router } from "express";
import { prisma } from "../../lib/prisma";
import { asyncHandler } from "../../utils/asyncHandler";
import { requireAuth, requireRole } from "../../middlewares/auth";
import { PLATFORM_COMMISSION_RATE } from "../../utils/revenue";
import { getSalesSummary } from "./sales";

export const developerRouter = Router();

developerRouter.use(requireAuth, requireRole(["DEVELOPER"]));

developerRouter.get(
  "/overview",
  asyncHandler(async (req, res) => {
    const developer = await prisma.developer.findUnique({
      where: { userId: req.user!.id },
      select: { games: { select: { id: true } } },
    });

    if (!developer) {
      return res.status(403).json({ message: "Developer profile not found." });
    }

    const sales = await getSalesSummary(developer.games.map((game) => game.id));
    res.json({
      overview: {
        gamesCount: developer.games.length,
        ...sales,
        commissionRate: PLATFORM_COMMISSION_RATE,
      },
    });
  })
);
