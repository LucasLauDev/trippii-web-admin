import { NextResponse } from "next/server";
import { verifyAdminRequest, handleApiError } from "@/lib/auth/server";
import { deleteFromAppwriteByUrl, uploadToAppwriteStorage } from "@/lib/appwrite/storage";

const ALLOWED_FOLDERS = new Set([
  "places",
  "places/illustrations",
  "stamps",
  "profiles",
  "itineraries",
]);

export async function POST(request: Request) {
  try {
    await verifyAdminRequest(request);
    const formData = await request.formData();
    const file = formData.get("file");
    const folder = String(formData.get("folder") ?? "places").replace(/^\/+|\/+$/g, "");
    const previousUrl = formData.get("previousUrl")
      ? String(formData.get("previousUrl"))
      : null;

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "No image file provided." }, { status: 400 });
    }
    if (!ALLOWED_FOLDERS.has(folder)) {
      return NextResponse.json({ error: `Unsupported upload folder: ${folder}` }, { status: 400 });
    }
    if (!file.type.startsWith("image/")) {
      return NextResponse.json({ error: "Only image files are supported." }, { status: 400 });
    }
    if (file.size > 10 * 1024 * 1024) {
      return NextResponse.json({ error: "Image must be 10 MB or smaller." }, { status: 400 });
    }

    const uploaded = await uploadToAppwriteStorage({ file, folder });

    if (previousUrl && previousUrl !== uploaded.url) {
      await deleteFromAppwriteByUrl(previousUrl).catch(() => false);
    }

    return NextResponse.json({
      url: uploaded.url,
      fileId: uploaded.fileId,
      name: uploaded.name,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
