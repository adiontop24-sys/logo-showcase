/** One inline viewer for stored files: an image renders as an <img>, anything else in a PDF iframe. */
export function FilePreview({ src, title, isImage }: { src: string; title: string; isImage: boolean }) {
  if (isImage) {
    return (
      <img
        src={src}
        alt={title}
        className="max-h-[70vh] w-auto mx-auto rounded-lg object-contain border border-white/10"
      />
    );
  }
  return <iframe src={src} title={title} className="w-full h-[65vh] rounded-lg border border-white/10 bg-white" />;
}
