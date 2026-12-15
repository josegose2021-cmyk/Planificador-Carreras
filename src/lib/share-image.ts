import html2canvas from "html2canvas-pro";

export async function downloadNodeAsPng(element: HTMLElement, filename: string): Promise<void> {
  if (typeof document !== "undefined" && "fonts" in document && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // ignore font loading wait errors
    }
  }

  const canvas = await html2canvas(element, {
    backgroundColor: "#0e1015",
    scale: 3,
    useCORS: true,
    logging: false,
  });

  const triggerDownload = (href: string, revoke?: () => void) => {
    const link = document.createElement("a");
    link.href = href;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    if (revoke) {
      window.setTimeout(revoke, 1000);
    }
  };

  if (typeof canvas.toBlob === "function") {
    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((b) => resolve(b), "image/png");
    });
    if (blob) {
      const url = URL.createObjectURL(blob);
      triggerDownload(url, () => URL.revokeObjectURL(url));
      return;
    }
  }

  const dataUrl = canvas.toDataURL("image/png");
  triggerDownload(dataUrl);
}
