"use client";

/**
 * Memicu unduhan berkas Blob dengan jeda pencabutan URL agar browser sempat memulai transfer.
 */
export function triggerBlobDownload(
  bytes: Uint8Array | ArrayBuffer,
  mimeType: string,
  filename: string
) {
  const payload =
    bytes instanceof ArrayBuffer ? bytes : (new Uint8Array(bytes).buffer as ArrayBuffer);
  const blob = new Blob([payload], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 5000);
}

/**
 * Mengunduh berkas Excel langsung dari endpoint API GET agar tidak terhambat batas payload Server Action.
 */
export async function downloadExcelFromEndpoint(
  endpointUrl: string,
  fallbackFilename: string
): Promise<{ success: boolean; message?: string }> {
  const response = await fetch(endpointUrl, {
    method: "GET",
    credentials: "same-origin",
  });

  if (!response.ok) {
    let errorMessage = `Gagal mengunduh file Excel (HTTP ${response.status}).`;
    try {
      const contentType = response.headers.get("content-type") || "";
      if (contentType.includes("application/json")) {
        const json = (await response.json()) as { error?: string; message?: string };
        errorMessage = json.error || json.message || errorMessage;
      } else {
        const text = await response.text();
        if (text && text.length < 300) errorMessage = text;
      }
    } catch {
      // Abaikan kegagalan parsing pesan error
    }
    return { success: false, message: errorMessage };
  }

  const disposition = response.headers.get("content-disposition") || "";
  let resolvedFilename = fallbackFilename;
  const utfMatch = disposition.match(/filename\*=UTF-8''([^;\n]+)/i);
  const plainMatch = disposition.match(/filename="?([^";\n]+)"?/i);
  if (utfMatch?.[1]) {
    resolvedFilename = decodeURIComponent(utfMatch[1]);
  } else if (plainMatch?.[1]) {
    resolvedFilename = plainMatch[1];
  }

  const arrayBuffer = await response.arrayBuffer();
  triggerBlobDownload(
    arrayBuffer,
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    resolvedFilename
  );

  return { success: true };
}
