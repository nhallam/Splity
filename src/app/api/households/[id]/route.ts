import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { updateHouseholdSchema } from "@/lib/validators";
import { handleZod, jsonError } from "@/lib/api-helpers";

type Ctx = { params: Promise<{ id: string }> };

/** Renames a household. The name is what Home shows as its title. */
export async function PATCH(req: Request, { params }: Ctx) {
  try {
    const { id } = await params;
    const input = updateHouseholdSchema.parse(await req.json());
    const household = await prisma.household.update({
      where: { id },
      data: { name: input.name },
      select: { id: true, name: true },
    });
    return NextResponse.json(household);
  } catch (e) {
    if (e instanceof ZodError) return handleZod(e);
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2025") {
      return jsonError("No such household.", 404);
    }
    return jsonError("Failed to rename household.", 500);
  }
}
