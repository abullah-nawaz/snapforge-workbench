import { NextRequest, NextResponse } from "next/server";
import {
  OutputFormat,
  PresetMode,
  processUploadedFiles,
  ToolMode,
} from "@/lib/storageEngine";
import { recordCompletedWork } from "@/lib/statsStore";

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const files = formData
      .getAll("files")
      .filter((entry): entry is File => entry instanceof File);
    const mode = (formData.get("mode") as ToolMode) || "convert";
    const outputFormat = (formData.get("outputFormat") as OutputFormat) || "npg";
    const preset = (formData.get("preset") as PresetMode) || "balanced";

    const result = await processUploadedFiles({
      files,
      mode,
      outputFormat,
      preset,
    });

    const stats = recordCompletedWork();

    return NextResponse.json({ ...result, stats }, { status: 200 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Could not process the uploaded file.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
