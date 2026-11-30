import { NextResponse } from "next/server";
import { purgeExpiredFiles } from "@/lib/storageEngine";

export async function POST() {
  const deleted = purgeExpiredFiles();
  return NextResponse.json({ deleted }, { status: 200 });
}
