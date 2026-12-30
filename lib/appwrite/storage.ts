import crypto from "node:crypto";

export interface AppwriteUploadResult {
  fileId: string;
  url: string;
  name: string;
  mimeType: string;
  size: number;
}

function getAppwriteConfig() {
  const endpoint = (process.env.APPWRITE_ENDPOINT ?? "").replace(/\/+$/, "");
  const projectId = process.env.APPWRITE_PROJECT_ID ?? "";
  const bucketId = process.env.APPWRITE_BUCKET_ID ?? "";
  const apiKey = process.env.APPWRITE_API_KEY ?? "";

  if (!endpoint || !projectId || !bucketId) {
    throw new Error("Missing Appwrite configuration (APPWRITE_ENDPOINT, APPWRITE_PROJECT_ID, APPWRITE_BUCKET_ID).");
  }
  if (!apiKey) {
    throw new Error("Missing APPWRITE_API_KEY environment variable for server-side media operations.");
  }

  return { endpoint, projectId, bucketId, apiKey };
}

export function buildAppwriteViewUrl(fileId: string): string {
  const endpoint = (process.env.APPWRITE_ENDPOINT ?? "").replace(/\/+$/, "");
  const projectId = process.env.APPWRITE_PROJECT_ID ?? "";
  const bucketId = process.env.APPWRITE_BUCKET_ID ?? "";
  return `${endpoint}/storage/buckets/${bucketId}/files/${fileId}/view?project=${projectId}`;
}

export function extractAppwriteFileId(url?: string | null): string | null {
  if (!url) return null;
  const match = url.match(/\/storage\/buckets\/[^/]+\/files\/([^/?#]+)\//);
  return match ? decodeURIComponent(match[1]) : null;
}

export async function uploadToAppwriteStorage(params: {
  file: File;
  folder: string;
}): Promise<AppwriteUploadResult> {
  const { endpoint, projectId, bucketId, apiKey } = getAppwriteConfig();

  const ext = params.file.name.includes(".")
    ? params.file.name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") || "bin"
    : "bin";

  const cleanFolder = params.folder.replace(/^\/+|\/+$/g, "");
  const safeName = `${cleanFolder}/${Date.now()}-${crypto.randomBytes(6).toString("hex")}.${ext}`;

  const formData = new FormData();
  formData.append("fileId", "unique()");
  formData.append("file", params.file, safeName);

  const res = await fetch(`${endpoint}/storage/buckets/${bucketId}/files`, {
    method: "POST",
    headers: {
      "X-Appwrite-Project": projectId,
      "X-Appwrite-Key": apiKey,
    },
    body: formData,
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Appwrite upload failed (${res.status}): ${text || res.statusText}`);
  }

  const data = (await res.json()) as {
    $id: string;
    name: string;
    mimeType: string;
    sizeOriginal: number;
  };

  return {
    fileId: data.$id,
    url: buildAppwriteViewUrl(data.$id),
    name: data.name,
    mimeType: data.mimeType,
    size: data.sizeOriginal,
  };
}

export async function deleteFromAppwriteByUrl(url?: string | null): Promise<boolean> {
  const fileId = extractAppwriteFileId(url);
  if (!fileId) return false;

  const { endpoint, projectId, bucketId, apiKey } = getAppwriteConfig();
  const res = await fetch(`${endpoint}/storage/buckets/${bucketId}/files/${encodeURIComponent(fileId)}`, {
    method: "DELETE",
    headers: {
      "X-Appwrite-Project": projectId,
      "X-Appwrite-Key": apiKey,
    },
  });

  if (res.status === 404) return false;
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    console.error(`Appwrite delete failed (${res.status}): ${text}`);
    return false;
  }
  return true;
}
