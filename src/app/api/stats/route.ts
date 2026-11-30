import { NextResponse } from "next/server";
import { readStats, recordVisit } from "@/lib/statsStore";

export async function GET() {
  return NextResponse.json(readStats(), {
    status: 200,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function POST() {
  return NextResponse.json(recordVisit(), {
    status: 200,
    headers: { "Cache-Control": "no-store" },
  });
}
