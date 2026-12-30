import { useEffect, useState } from "react";

// The shared fetch wrapper attaches the session only to same-origin API requests.
// Never render legacy upload URLs, external URLs or storage paths directly.
export default function EventPhoto({ src, alt }) {
  const [image, setImage] = useState(null);
  useEffect(() => {
    if (!/^\/api\/events\/[a-f\d]{24}\/photos\/[\w-]+\.(jpg|png|gif|webp)$/i.test(src)) return;
    const controller = new AbortController();
    let url;
    fetch(src, { signal: controller.signal, cache: "no-store", redirect: "error" })
      .then(response => {
        if (!response.ok || !response.headers.get("content-type")?.startsWith("image/")) {
          throw new Error("Photo unavailable");
        }
        return response.blob();
      })
      .then(blob => {
        if (controller.signal.aborted) return;
        url = URL.createObjectURL(blob);
        setImage({ src, url });
      })
      .catch(() => {
        if (!controller.signal.aborted) setImage({ src, url: null });
      });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [src]);

  if (!image || image.src !== src) return <span>Loading photo...</span>;
  return image.url ? <img src={image.url} alt={alt} /> : <span>Photo unavailable</span>;
}
