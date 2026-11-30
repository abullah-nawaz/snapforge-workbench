import { NextRequest, NextResponse } from "next/server";
import { readValidOutput } from "@/lib/storageEngine";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ jobId: string }> }
) {
  const { jobId } = await context.params;
  const item = readValidOutput(jobId);

  if (!item) {
    return NextResponse.json(
      { error: "File expired after 1 hour or does not exist." },
      { status: 404 }
    );
  }

  return new NextResponse(new Uint8Array(item.buffer), {
    status: 200,
    headers: {
      "Content-Type": item.meta.mimeType,
      "Content-Disposition": `attachment; filename="${item.meta.fileName}"`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-store",
    },
  });
}
