import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { prisma } from "@/lib/prisma";
import { splitDefaultSchema } from "@/lib/validators";
import { handleZod, jsonError, resolveHouseholdId } from "@/lib/api-helpers";

const KEY = "expense.defaultShares";

export async function GET(req: Request) {
  try {
    const householdId = await resolveHouseholdId(req);
    if (!householdId) return NextResponse.json({ weights: {} });
    const row = await prisma.householdSetting.findUnique({
      where: { householdId_key: { householdId, key: KEY } },
    });
    let weights: Record<string, number> = {};
    if (row) {
      try {
        weights = JSON.parse(row.value) as Record<string, number>;
      } catch {
        weights = {};
      }
    }
    return NextResponse.json({ weights });
  } catch {
    return jsonError("Failed to load split default.", 500);
  }
}

export async function PUT(req: Request) {
  try {
    const body = await req.json();
    const input = splitDefaultSchema.parse(body);
    const householdId = await resolveHouseholdId(req);
    if (!householdId) {
      return jsonError("No household yet — create one first.", 400);
    }
    await prisma.householdSetting.upsert({
      where: { householdId_key: { householdId, key: KEY } },
      create: { householdId, key: KEY, value: JSON.stringify(input.weights) },
      update: { value: JSON.stringify(input.weights) },
    });
    return NextResponse.json(input);
  } catch (e) {
    if (e instanceof ZodError) return handleZod(e);
    return jsonError("Failed to save split default.", 500);
  }
}
