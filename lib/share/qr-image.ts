const QR_IMAGE_SIZE = 400;

/** Renders an SVG element to a PNG on a white background. */
export function svgToPng(svg: SVGSVGElement): Promise<Blob | null> {
  const markup = new XMLSerializer().serializeToString(svg);
  const source = URL.createObjectURL(
    new Blob([markup], { type: "image/svg+xml;charset=utf-8" }),
  );

  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = QR_IMAGE_SIZE;
      canvas.height = QR_IMAGE_SIZE;
      const context = canvas.getContext("2d")!;
      context.fillStyle = "white";
      context.fillRect(0, 0, QR_IMAGE_SIZE, QR_IMAGE_SIZE);
      context.drawImage(image, 0, 0, QR_IMAGE_SIZE, QR_IMAGE_SIZE);
      URL.revokeObjectURL(source);
      canvas.toBlob(resolve, "image/png");
    };
    image.src = source;
  });
}
